import { Router, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { db } from './db.ts';
import { type AuthedRequest, rateLimit, recordAudit, requireStaff } from './auth.ts';
import {
  assertNoResetOrDestructiveOperation,
  isPasswordOrSecretRequest,
  listAiChangeHistory,
  rollbackHistoryEntry,
  undoLastAiChange,
} from './aiSafety.ts';
import { AiConfigurationError, generateAiStructuredReply, runStoreDiagnostics } from './aiClient.ts';
import {
  ALLOWED_AI_ACTIONS,
  executePreparedAction,
  validateAndPrepareActionProposal,
  type PreparedActionCard,
} from './aiActions.ts';
import {
  executeDesignProposal,
  generateValidatedDesignProposal,
  rollbackDesignHistoryEntry,
  type PreparedDesignProposal,
} from './aiDesignMode.ts';
import {
  detectQuickClarificationNeeded,
  detectUserLanguage,
  getAppliedSuccessMessage,
  getApplyFailedRollbackMessage,
  getBudgetExceededMessage,
  getCancelledMessage,
  getPasswordRefusalMessage,
  getResetBlockedMessage,
  getRollbackSuccessMessage,
  type SupportedAiLanguage,
} from './aiLanguage.ts';

export const aiRouter = Router();

const ALLOWED_AI_ROLES = new Set(['owner', 'manager']);

/**
 * Defense-in-depth server-side admin verification on EVERY AI route.
 * Even though adminRouter already runs requireStaff(), aiRouter enforces its own
 * independent session + active staff_users + role verification and disables HTTP caching.
 */
function requireAiAdminAccess(req: AuthedRequest, res: Response, next: NextFunction) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  requireStaff(['owner', 'manager'])(req, res, () => {
    if (!req.staff || !ALLOWED_AI_ROLES.has(req.staff.role)) {
      return res.status(403).json({
        error: 'Only store Owner or Manager admins are permitted to access the AI Website Editor.',
      });
    }
    next();
  });
}

aiRouter.use(requireAiAdminAccess);

function currentMonthKey(): string {
  return new Date().toISOString().slice(0, 7);
}

function getEffectiveMonthlyBudget(): number {
  const row = db.prepare('SELECT monthly_budget_usd FROM ai_settings WHERE id = 1').get() as
    | { monthly_budget_usd: number }
    | undefined;
  if (row && Number.isFinite(Number(row.monthly_budget_usd)) && Number(row.monthly_budget_usd) > 0) {
    return Number(row.monthly_budget_usd);
  }
  const envBudget = Number(process.env.AI_MONTHLY_BUDGET_USD);
  if (Number.isFinite(envBudget) && envBudget > 0) return envBudget;
  return 5.0;
}

// 1. Admin verification & AI readiness status
aiRouter.get('/status', (req: AuthedRequest, res) => {
  res.json({
    ok: true,
    admin: {
      id: req.staff!.id,
      name: req.staff!.name,
      email: req.staff!.email,
      role: req.staff!.role,
    },
    aiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0),
    passwordSettingsPath: '/admin (Settings -> Admin Account & Login Credentials)',
  });
});

// 2. Load recent AI chat messages (admin-only)
aiRouter.get('/messages', (_req: AuthedRequest, res) => {
  const messages = db
    .prepare(
      `SELECT id, staff_email, role, language, mode, content, proposed_action_json, history_id, created_at
       FROM ai_chat_messages
       ORDER BY id DESC
       LIMIT 60`
    )
    .all()
    .reverse();
  res.json({ messages });
});

// 3. Load AI change history (admin-only)
aiRouter.get('/history', (_req: AuthedRequest, res) => {
  const history = listAiChangeHistory(60);
  res.json({ history });
});

// 4. Load monthly AI usage & budget cap (admin-only)
aiRouter.get('/usage', (_req: AuthedRequest, res) => {
  const month = currentMonthKey();
  const agg = db
    .prepare(
      `SELECT COUNT(*) as requests_count,
              COALESCE(SUM(input_tokens), 0) as input_tokens,
              COALESCE(SUM(output_tokens), 0) as output_tokens,
              COALESCE(SUM(estimated_cost_usd), 0) as spent_usd
       FROM ai_usage_logs
       WHERE month_key = ?`
    )
    .get(month) as {
      requests_count: number;
      input_tokens: number;
      output_tokens: number;
      spent_usd: number;
    };

  res.json({
    month,
    requestsCount: Number(agg?.requests_count || 0),
    inputTokens: Number(agg?.input_tokens || 0),
    outputTokens: Number(agg?.output_tokens || 0),
    spentUsd: Number((agg?.spent_usd || 0).toFixed(4)),
    monthlyBudgetUsd: getEffectiveMonthlyBudget(),
  });
});

// 4c. Phase 12: Update monthly AI budget limit (Owner/Manager only)
aiRouter.put('/usage/budget', rateLimit('ai_budget', 10, 60_000), (req: AuthedRequest, res) => {
  const parsed = z
    .object({
      monthlyBudgetUsd: z.number().min(0.5, 'Minimum monthly limit is $0.50.').max(500, 'Maximum monthly limit is $500.00.'),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid monthly budget value.' });
  }

  const nextBudget = Number(parsed.data.monthlyBudgetUsd.toFixed(2));
  const staff = req.staff!;
  db.prepare(
    "INSERT INTO ai_settings (id, monthly_budget_usd, updated_at) VALUES (1, ?, datetime('now')) ON CONFLICT(id) DO UPDATE SET monthly_budget_usd = excluded.monthly_budget_usd, updated_at = datetime('now')"
  ).run(nextBudget);

  recordAudit(staff, 'AI_BUDGET_UPDATED', 'ai_settings', 1, `Updated monthly AI limit to $${nextBudget.toFixed(2)}`);
  return res.json({ ok: true, monthlyBudgetUsd: nextBudget });
});

// 4b. Phase 10: Read-only store diagnostic scan for Q&A and problem solving
aiRouter.get('/diagnostics', (_req: AuthedRequest, res) => {
  const report = runStoreDiagnostics();
  res.json({ ok: true, ...report });
});

// 5. Protected AI chat endpoint (server-side Gemini call, rate-limited, strict guards, language mirroring)
aiRouter.post('/chat', rateLimit('ai_chat', 20, 60_000), async (req: AuthedRequest, res) => {
  const parsed = z
    .object({
      message: z
        .string()
        .trim()
        .min(1, 'Please enter a command or question.')
        .max(1500, 'Message is too long (max 1500 characters).'),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid chat request.' });
  }

  const userText = parsed.data.message;
  const userLang = detectUserLanguage(userText);
  const staff = req.staff!;

  // 1) Enforce no-reset & destructive SQL/command guard
  try {
    assertNoResetOrDestructiveOperation(userText);
  } catch {
    recordAudit(staff, 'AI_CHAT_BLOCKED_RESET', 'ai_chat', null, userText.slice(0, 120));
    return res.status(400).json({ error: getResetBlockedMessage(userLang) });
  }

  // 2) Enforce password/secret ban BEFORE calling AI or persisting sensitive text
  if (isPasswordOrSecretRequest(userText)) {
    recordAudit(staff, 'AI_CHAT_BLOCKED_PASSWORD', 'ai_chat', null);
    return res.json({
      ok: true,
      mode: 'refusal',
      language: userLang,
      reply: getPasswordRefusalMessage(userLang),
      redirectTab: 'settings',
    });
  }

  // 3) Check if command is obviously ambiguous/incomplete -> ask 1 short clarifying question in user's language
  const quickClarify = detectQuickClarificationNeeded(userText, userLang);
  if (quickClarify) {
    let clarifyMsgId = 0;
    db.transaction(() => {
      db.prepare(
        'INSERT INTO ai_chat_messages (staff_id, staff_email, role, language, mode, content) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(staff.id ?? null, staff.email, 'user', userLang, 'qa', userText);
      const resMsg = db.prepare(
        'INSERT INTO ai_chat_messages (staff_id, staff_email, role, language, mode, content) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(staff.id ?? null, staff.email, 'assistant', userLang, 'qa', quickClarify);
      clarifyMsgId = Number(resMsg.lastInsertRowid);
    })();
    return res.json({
      ok: true,
      messageId: clarifyMsgId,
      mode: 'clarify',
      language: userLang,
      reply: quickClarify,
      proposedAction: null,
    });
  }

  // 4) Check monthly budget limit
  const month = currentMonthKey();
  const budgetUsd = getEffectiveMonthlyBudget();
  const spentRow = db
    .prepare('SELECT COALESCE(SUM(estimated_cost_usd), 0) as spent FROM ai_usage_logs WHERE month_key = ?')
    .get(month) as { spent: number } | undefined;
  const spentUsd = Number(spentRow?.spent || 0);
  if (budgetUsd > 0 && spentUsd >= budgetUsd) {
    return res.status(429).json({
      error: getBudgetExceededMessage(userLang, budgetUsd, month),
    });
  }

  // 5) Load short recent context from ai_chat_messages (keep prompts small)
  const recentRows = db
    .prepare("SELECT role, content FROM ai_chat_messages WHERE role IN ('user', 'assistant') ORDER BY id DESC LIMIT 4")
    .all() as Array<{ role: 'user' | 'assistant'; content: string }>;

  // 6) Call Gemini on the server with strict system instruction, detected language, & structured JSON output
  let aiResult;
  try {
    aiResult = await generateAiStructuredReply({
      userMessage: userText,
      detectedLanguage: userLang,
      recentTurns: recentRows.reverse(),
    });
  } catch (err: any) {
    if (err instanceof AiConfigurationError) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    return res.status(502).json({ error: err?.message || 'Unable to reach AI service.' });
  }

  const { structured, model, inputTokens, outputTokens, estimatedCostUsd } = aiResult;
  let finalMode = structured.mode;
  let finalReply = structured.suggestion
    ? `${structured.reply}\n\n${structured.language === 'ur' ? 'تجویز' : 'Suggestion'}: ${structured.suggestion}`
    : structured.reply;

  let proposedCardPayload: PreparedActionCard | PreparedDesignProposal | null = null;

  if (finalMode === 'data') {
    if (!structured.action) {
      finalMode = 'clarify';
    } else {
      const prepared = validateAndPrepareActionProposal(structured.action, structured.language);
      if (!prepared.ok) {
        finalMode = 'clarify';
        finalReply = prepared.reason;
        proposedCardPayload = null;
      } else {
        proposedCardPayload = prepared.proposal;
        if (!finalReply.includes('?') && !finalReply.includes('؟')) {
          finalReply = `${finalReply}\n\n${prepared.confirmQuestion}`;
        }
      }
    }
  } else if (finalMode === 'design') {
    try {
      const designRes = await generateValidatedDesignProposal({
        userMessage: userText,
        lang: structured.language,
      });
      if (!designRes.ok) {
        finalMode = 'clarify';
        finalReply = designRes.reply;
        proposedCardPayload = null;
      } else {
        proposedCardPayload = designRes.proposal;
        finalReply = designRes.suggestion
          ? `${designRes.reply}\n\n${structured.language === 'ur' ? 'تجویز' : 'Suggestion'}: ${designRes.suggestion}`
          : designRes.reply;
      }
    } catch (err: any) {
      if (err instanceof AiConfigurationError) {
        return res.status(err.statusCode).json({ error: err.message });
      }
      finalMode = 'clarify';
      finalReply = err?.message || 'Unable to generate minimal-diff Design Mode preview.';
      proposedCardPayload = null;
    }
  }

  const dbMode: 'data' | 'design' | 'qa' | 'refusal' =
    finalMode === 'clarify' ? 'qa' : finalMode;

  // 7) Persist messages & AI usage cost atomically
  let assistantMessageId = 0;
  db.transaction(() => {
    db.prepare(
      'INSERT INTO ai_chat_messages (staff_id, staff_email, role, language, mode, content) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(staff.id ?? null, staff.email, 'user', structured.language, dbMode, userText);

    const insAssistant = db.prepare(
      'INSERT INTO ai_chat_messages (staff_id, staff_email, role, language, mode, content, proposed_action_json) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(
      staff.id ?? null,
      staff.email,
      'assistant',
      structured.language,
      dbMode,
      finalReply,
      proposedCardPayload ? JSON.stringify(proposedCardPayload) : null
    );
    assistantMessageId = Number(insAssistant.lastInsertRowid);

    db.prepare(
      'INSERT INTO ai_usage_logs (staff_id, staff_email, month_key, model, input_tokens, output_tokens, estimated_cost_usd, endpoint) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(staff.id ?? null, staff.email, month, model, inputTokens, outputTokens, estimatedCostUsd, 'chat');
  })();

  return res.json({
    ok: true,
    messageId: assistantMessageId,
    mode: finalMode,
    language: structured.language,
    reply: finalReply,
    proposedAction: proposedCardPayload,
    usage: {
      inputTokens,
      outputTokens,
      estimatedCostUsd: Number(estimatedCostUsd.toFixed(6)),
    },
  });
});

// 6. Phase 8 + 11: Confirm & apply a pending AI Data or Design proposed change card (never auto-applies)
aiRouter.post('/confirm', rateLimit('ai_confirm', 30, 60_000), async (req: AuthedRequest, res) => {
  const parsed = z
    .object({
      messageId: z.number().int().positive(),
      confirmDangerous: z.boolean().optional(),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({ error: 'Valid numeric messageId is required.' });
  }

  const staff = req.staff!;
  const msgRow = db
    .prepare('SELECT id, role, language, mode, content, proposed_action_json, history_id FROM ai_chat_messages WHERE id = ?')
    .get(parsed.data.messageId) as
    | {
        id: number;
        role: string;
        language: string;
        mode: string;
        content: string;
        proposed_action_json: string | null;
        history_id: number | null;
      }
    | undefined;

  if (!msgRow || msgRow.role !== 'assistant' || !msgRow.proposed_action_json) {
    return res.status(404).json({ error: 'Pending proposed change card not found.' });
  }

  let proposal: PreparedActionCard | PreparedDesignProposal;
  try {
    proposal = JSON.parse(msgRow.proposed_action_json) as PreparedActionCard | PreparedDesignProposal;
  } catch {
    return res.status(400).json({ error: 'Stored proposal JSON is invalid.' });
  }

  if (proposal.action_status !== 'pending') {
    return res.status(409).json({
      error: `This change has already been ${proposal.action_status}.`,
    });
  }

  if (proposal.mode === 'data') {
    if (!ALLOWED_AI_ACTIONS.has(proposal.action)) {
      return res.status(403).json({ error: `Action "${proposal.action}" is not allow-listed.` });
    }
    if (proposal.is_dangerous && !parsed.data.confirmDangerous) {
      return res.status(400).json({
        error: 'Please check the safety confirmation box before applying this destructive action.',
      });
    }
  }

  const lang: SupportedAiLanguage =
    msgRow.language === 'ur' || msgRow.language === 'roman_urdu' ? msgRow.language : 'en';

  const prevUserMsg = db
    .prepare("SELECT content FROM ai_chat_messages WHERE role = 'user' AND id < ? ORDER BY id DESC LIMIT 1")
    .get(msgRow.id) as { content: string } | undefined;
  const commandText = prevUserMsg?.content || proposal.summary;

  try {
    const applied =
      proposal.mode === 'design'
        ? await executeDesignProposal({ proposal, commandText, staff })
        : executePreparedAction({ proposal, commandText, staff });

    const updatedProposal: PreparedActionCard | PreparedDesignProposal = {
      ...proposal,
      action_status: 'applied',
    };
    const confirmText = getAppliedSuccessMessage(lang, proposal.summary, applied.historyId);
    const appliedDbMode = proposal.mode === 'design' ? 'design' : 'data';
    let confirmMsgId = 0;

    db.transaction(() => {
      db.prepare('UPDATE ai_chat_messages SET proposed_action_json = ?, history_id = ? WHERE id = ?').run(
        JSON.stringify(updatedProposal),
        applied.historyId,
        msgRow.id
      );
      const ins = db
        .prepare(
          'INSERT INTO ai_chat_messages (staff_id, staff_email, role, language, mode, content, history_id) VALUES (?, ?, ?, ?, ?, ?, ?)'
        )
        .run(staff.id ?? null, staff.email, 'assistant', lang, appliedDbMode, confirmText, applied.historyId);
      confirmMsgId = Number(ins.lastInsertRowid);
    })();

    return res.json({
      ok: true,
      messageId: msgRow.id,
      status: 'applied',
      historyId: applied.historyId,
      updatedProposal,
      confirmationMessage: {
        id: confirmMsgId,
        role: 'assistant' as const,
        language: lang,
        mode: appliedDbMode,
        content: confirmText,
        history_id: applied.historyId,
        created_at: new Date().toISOString(),
      },
    });
  } catch (err: any) {
    const rawReason = err?.message || 'Verification failed.';
    const failedProposal: PreparedActionCard | PreparedDesignProposal = {
      ...proposal,
      action_status: 'failed',
    };
    const failText = getApplyFailedRollbackMessage(lang, rawReason);
    const failedDbMode = proposal.mode === 'design' ? 'design' : 'data';
    let failMsgId = 0;

    db.transaction(() => {
      db.prepare('UPDATE ai_chat_messages SET proposed_action_json = ? WHERE id = ?').run(
        JSON.stringify(failedProposal),
        msgRow.id
      );
      const ins = db
        .prepare(
          'INSERT INTO ai_chat_messages (staff_id, staff_email, role, language, mode, content) VALUES (?, ?, ?, ?, ?, ?)'
        )
        .run(staff.id ?? null, staff.email, 'assistant', lang, failedDbMode, failText);
      failMsgId = Number(ins.lastInsertRowid);
    })();

    return res.status(409).json({
      error: failText,
      updatedProposal: failedProposal,
      failureMessage: {
        id: failMsgId,
        role: 'assistant' as const,
        language: lang,
        mode: failedDbMode,
        content: failText,
        created_at: new Date().toISOString(),
      },
    });
  }
});

// 7. Phase 8: Cancel a pending AI proposed change card without touching store data
aiRouter.post('/cancel', rateLimit('ai_cancel', 30, 60_000), (req: AuthedRequest, res) => {
  const parsed = z
    .object({
      messageId: z.number().int().positive(),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({ error: 'Valid numeric messageId is required.' });
  }

  const staff = req.staff!;
  const msgRow = db
    .prepare('SELECT id, role, language, proposed_action_json FROM ai_chat_messages WHERE id = ?')
    .get(parsed.data.messageId) as
    | { id: number; role: string; language: string; proposed_action_json: string | null }
    | undefined;

  if (!msgRow || msgRow.role !== 'assistant' || !msgRow.proposed_action_json) {
    return res.status(404).json({ error: 'Pending proposed change card not found.' });
  }

  let proposal: PreparedActionCard | PreparedDesignProposal;
  try {
    proposal = JSON.parse(msgRow.proposed_action_json) as PreparedActionCard | PreparedDesignProposal;
  } catch {
    return res.status(400).json({ error: 'Stored proposal JSON is invalid.' });
  }

  if (proposal.action_status !== 'pending') {
    return res.status(409).json({
      error: `This change has already been ${proposal.action_status}.`,
    });
  }

  const lang: SupportedAiLanguage =
    msgRow.language === 'ur' || msgRow.language === 'roman_urdu' ? msgRow.language : 'en';

  const cancelledProposal: PreparedActionCard | PreparedDesignProposal = {
    ...proposal,
    action_status: 'cancelled',
  };
  const cancelText = getCancelledMessage(lang, proposal.summary);
  const cancelDbMode = proposal.mode === 'design' ? 'design' : 'data';
  let cancelMsgId = 0;

  db.transaction(() => {
    db.prepare('UPDATE ai_chat_messages SET proposed_action_json = ? WHERE id = ?').run(
      JSON.stringify(cancelledProposal),
      msgRow.id
    );
    const ins = db
      .prepare(
        'INSERT INTO ai_chat_messages (staff_id, staff_email, role, language, mode, content) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .run(staff.id ?? null, staff.email, 'assistant', lang, cancelDbMode, cancelText);
    cancelMsgId = Number(ins.lastInsertRowid);
  })();

  if (proposal.mode === 'design') {
    recordAudit(staff, 'AI_ACTION_CANCELLED', 'design_file', proposal.filePath, proposal.summary);
  } else {
    recordAudit(staff, 'AI_ACTION_CANCELLED', proposal.targetTable, proposal.targetId, proposal.summary);
  }

  return res.json({
    ok: true,
    messageId: msgRow.id,
    status: 'cancelled',
    updatedProposal: cancelledProposal,
    cancelMessage: {
      id: cancelMsgId,
      role: 'assistant' as const,
      language: lang,
      mode: cancelDbMode,
      content: cancelText,
      created_at: new Date().toISOString(),
    },
  });
});

// 8. Phase 9 + 11: Undo the most recent applied AI change (Data or Design mode)
aiRouter.post('/undo', rateLimit('ai_undo', 20, 60_000), async (req: AuthedRequest, res) => {
  const staff = req.staff!;
  try {
    const latest = db
      .prepare("SELECT id, mode FROM ai_change_history WHERE status = 'applied' ORDER BY id DESC LIMIT 1")
      .get() as { id: number; mode: 'data' | 'design' } | undefined;
    if (!latest) {
      return res.status(400).json({ error: 'There is no applied AI change available to undo.' });
    }

    const undone =
      latest.mode === 'design'
        ? await rollbackDesignHistoryEntry(latest.id, staff)
        : undoLastAiChange(staff);

    const lastMsg = db
      .prepare("SELECT language FROM ai_chat_messages WHERE role = 'user' ORDER BY id DESC LIMIT 1")
      .get() as { language?: string } | undefined;
    const lang: SupportedAiLanguage =
      lastMsg?.language === 'ur' || lastMsg?.language === 'roman_urdu' ? lastMsg.language : 'en';
    const undoText = getRollbackSuccessMessage(lang, undone.summary, undone.historyId);

    const ins = db
      .prepare(
        'INSERT INTO ai_chat_messages (staff_id, staff_email, role, language, mode, content, history_id) VALUES (?, ?, ?, ?, ?, ?, ?)'
      )
      .run(staff.id ?? null, staff.email, 'assistant', lang, latest.mode, undoText, undone.historyId);

    recordAudit(staff, 'AI_UNDO_LAST', 'ai_change_history', undone.historyId, undone.summary);

    return res.json({
      ok: true,
      historyId: undone.historyId,
      summary: undone.summary,
      rollbackMessage: {
        id: Number(ins.lastInsertRowid),
        role: 'assistant' as const,
        language: lang,
        mode: latest.mode,
        content: undoText,
        history_id: undone.historyId,
        created_at: new Date().toISOString(),
      },
    });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || 'Unable to undo last change.' });
  }
});

// 9. Phase 9 + 11: Rollback any single applied history entry (Data or Design mode)
aiRouter.post('/rollback/:historyId', rateLimit('ai_rollback', 20, 60_000), async (req: AuthedRequest, res) => {
  const historyId = Number(req.params.historyId);
  if (!Number.isInteger(historyId) || historyId <= 0) {
    return res.status(400).json({ error: 'Valid numeric historyId parameter is required.' });
  }

  const staff = req.staff!;
  try {
    const rowMeta = db
      .prepare('SELECT id, mode FROM ai_change_history WHERE id = ?')
      .get(historyId) as { id: number; mode: 'data' | 'design' } | undefined;
    if (!rowMeta) {
      return res.status(404).json({ error: 'History entry not found.' });
    }

    const restored =
      rowMeta.mode === 'design'
        ? await rollbackDesignHistoryEntry(historyId, staff)
        : rollbackHistoryEntry(historyId, staff);

    const lastMsg = db
      .prepare("SELECT language FROM ai_chat_messages WHERE role = 'user' ORDER BY id DESC LIMIT 1")
      .get() as { language?: string } | undefined;
    const lang: SupportedAiLanguage =
      lastMsg?.language === 'ur' || lastMsg?.language === 'roman_urdu' ? lastMsg.language : 'en';
    const rbText = getRollbackSuccessMessage(lang, restored.summary, restored.historyId);

    const ins = db
      .prepare(
        'INSERT INTO ai_chat_messages (staff_id, staff_email, role, language, mode, content, history_id) VALUES (?, ?, ?, ?, ?, ?, ?)'
      )
      .run(staff.id ?? null, staff.email, 'assistant', lang, rowMeta.mode, rbText, restored.historyId);

    recordAudit(staff, 'AI_ROLLBACK_ENTRY', 'ai_change_history', restored.historyId, restored.summary);

    return res.json({
      ok: true,
      historyId: restored.historyId,
      summary: restored.summary,
      rollbackMessage: {
        id: Number(ins.lastInsertRowid),
        role: 'assistant' as const,
        language: lang,
        mode: rowMeta.mode,
        content: rbText,
        history_id: restored.historyId,
        created_at: new Date().toISOString(),
      },
    });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || 'Unable to roll back history entry.' });
  }
});
