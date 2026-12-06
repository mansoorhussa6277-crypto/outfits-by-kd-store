import { Router, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { db } from './db.ts';
import {
  type AuthedRequest,
  rateLimit,
  recordAudit,
  requireStaff,
  signSignedData,
  verifySignedData,
} from './auth.ts';
import {
  assertNoResetOrDestructiveOperation,
  isPasswordOrSecretRequest,
  nextSessionHistoryId,
  rollbackSessionEntry,
  type SessionDataRollbackPayload,
} from './aiSafety.ts';
import {
  AiConfigurationError,
  generateAiStructuredReply,
  resolveServerGeminiApiKey,
  runStoreDiagnostics,
} from './aiClient.ts';
import {
  ALLOWED_AI_ACTIONS,
  executePreparedAction,
  validateAndPrepareActionProposal,
  type PreparedActionCard,
} from './aiActions.ts';
import {
  executeDesignProposal,
  generateValidatedDesignProposal,
  rollbackSessionDesignEntry,
  type PreparedDesignProposal,
  type SessionDesignRollbackPayload,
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

function normalizeLang(raw?: unknown): SupportedAiLanguage {
  return raw === 'ur' || raw === 'roman_urdu' ? raw : 'en';
}

type SignedProposal = (PreparedActionCard | PreparedDesignProposal) & {
  _proposalToken?: string;
};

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
    aiConfigured: Boolean(resolveServerGeminiApiKey()),
    passwordSettingsPath: '/admin (Settings -> Admin Account & Login Credentials)',
  });
});

// 2. Chat messages are session-only (never stored in DB)
aiRouter.get('/messages', (_req: AuthedRequest, res) => {
  res.json({ messages: [] });
});

// 3. Rollback history is session-only (never stored in DB)
aiRouter.get('/history', (_req: AuthedRequest, res) => {
  res.json({ history: [] });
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

// 4c. Update monthly AI budget limit (Owner/Manager only)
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

// 4b. Read-only store diagnostic scan for Q&A and problem solving
aiRouter.get('/diagnostics', (_req: AuthedRequest, res) => {
  const report = runStoreDiagnostics();
  res.json({ ok: true, ...report });
});

// 5. Protected AI chat endpoint (server-side Gemini call, rate-limited, session-only history)
aiRouter.post('/chat', rateLimit('ai_chat', 20, 60_000), async (req: AuthedRequest, res) => {
  const parsed = z
    .object({
      message: z
        .string()
        .trim()
        .min(1, 'Please enter a command or question.')
        .max(1500, 'Message is too long (max 1500 characters).'),
      recentTurns: z
        .array(
          z.object({
            role: z.enum(['user', 'assistant']),
            content: z.string().max(1500),
          })
        )
        .max(6)
        .optional(),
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

  // 2) Enforce password/secret ban BEFORE calling AI
  if (isPasswordOrSecretRequest(userText)) {
    recordAudit(staff, 'AI_CHAT_BLOCKED_PASSWORD', 'ai_chat', null);
    return res.json({
      ok: true,
      messageId: nextSessionHistoryId(),
      mode: 'refusal',
      language: userLang,
      reply: getPasswordRefusalMessage(userLang),
      redirectTab: 'settings',
      proposedAction: null,
    });
  }

  // 3) Check if command is obviously ambiguous/incomplete
  const quickClarify = detectQuickClarificationNeeded(userText, userLang);
  if (quickClarify) {
    return res.json({
      ok: true,
      messageId: nextSessionHistoryId(),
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

  const recentTurns = (parsed.data.recentTurns || []).slice(-4);

  // 5) Call Gemini on the server
  let aiResult;
  try {
    aiResult = await generateAiStructuredReply({
      userMessage: userText,
      detectedLanguage: userLang,
      recentTurns,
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

  let proposedCardPayload: SignedProposal | null = null;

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
        proposedCardPayload = {
          ...prepared.proposal,
          _proposalToken: signSignedData(prepared.proposal),
        };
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
        proposedCardPayload = {
          ...designRes.proposal,
          _proposalToken: signSignedData(designRes.proposal),
        };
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

  // 6) Log token usage only (chat messages remain session-only)
  db.prepare(
    'INSERT INTO ai_usage_logs (staff_id, staff_email, month_key, model, input_tokens, output_tokens, estimated_cost_usd, endpoint) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(staff.id ?? null, staff.email, month, model, inputTokens, outputTokens, estimatedCostUsd, 'chat');

  return res.json({
    ok: true,
    messageId: nextSessionHistoryId(),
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

// 6. Confirm & permanently apply a pending AI Data or Design change card
aiRouter.post('/confirm', rateLimit('ai_confirm', 30, 60_000), async (req: AuthedRequest, res) => {
  const parsed = z
    .object({
      proposalToken: z.string().min(10, 'Valid signed proposal token is required.'),
      commandText: z.string().max(1500).optional(),
      language: z.enum(['en', 'ur', 'roman_urdu']).optional(),
      confirmDangerous: z.boolean().optional(),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid confirm request.' });
  }

  const staff = req.staff!;
  const proposal = verifySignedData<PreparedActionCard | PreparedDesignProposal>(parsed.data.proposalToken);
  if (!proposal || !proposal.mode || !proposal.action) {
    return res.status(400).json({ error: 'Invalid or tampered proposal signature.' });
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

  const lang = normalizeLang(parsed.data.language);
  const commandText = (parsed.data.commandText || proposal.summary).trim();

  try {
    if (proposal.mode === 'design') {
      const applied = await executeDesignProposal({ proposal, commandText, staff });
      const rollbackPayload: SessionDesignRollbackPayload = {
        historyId: applied.historyId,
        mode: 'design',
        filePath: proposal.filePath,
        contentBeforeGzip: applied.contentBeforeGzip,
        summary: proposal.summary,
      };
      const rollbackToken = signSignedData(rollbackPayload);
      const updatedProposal: SignedProposal = { ...proposal, action_status: 'applied' };
      const confirmText = getAppliedSuccessMessage(lang, proposal.summary, applied.historyId);

      return res.json({
        ok: true,
        status: 'applied',
        historyId: applied.historyId,
        updatedProposal,
        historyEntry: {
          id: applied.historyId,
          staff_email: staff.email,
          staff_name: staff.name || '',
          mode: 'design' as const,
          command_text: commandText,
          action_name: 'design_minimal_diff',
          target_table: 'design_file',
          target_id: proposal.filePath,
          summary: proposal.summary,
          old_value: JSON.stringify(applied.oldRecord, null, 2),
          new_value: JSON.stringify(applied.newRecord, null, 2),
          status: 'applied' as const,
          created_at: new Date().toISOString(),
          rollbackToken,
        },
        confirmationMessage: {
          id: nextSessionHistoryId(),
          role: 'assistant' as const,
          language: lang,
          mode: 'design' as const,
          content: confirmText,
          history_id: applied.historyId,
          created_at: new Date().toISOString(),
        },
      });
    }

    const applied = executePreparedAction({ proposal, commandText, staff });
    const targetIdForRollback =
      proposal.action === 'create_collection' && (applied.newValue as any)?.id
        ? String((applied.newValue as any).id)
        : String(proposal.targetId);

    const rollbackPayload: SessionDataRollbackPayload = {
      historyId: applied.historyId,
      mode: 'data',
      actionName: proposal.action,
      targetTable: proposal.targetTable,
      targetId: targetIdForRollback,
      summary: proposal.summary,
      oldValue: applied.oldSnapshot ?? {},
      newValue: applied.newValue ?? {},
    };
    const rollbackToken = signSignedData(rollbackPayload);
    const updatedProposal: SignedProposal = { ...proposal, action_status: 'applied' };
    const confirmText = getAppliedSuccessMessage(lang, proposal.summary, applied.historyId);

    return res.json({
      ok: true,
      status: 'applied',
      historyId: applied.historyId,
      updatedProposal,
      historyEntry: {
        id: applied.historyId,
        staff_email: staff.email,
        staff_name: staff.name || '',
        mode: 'data' as const,
        command_text: commandText,
        action_name: proposal.action,
        target_table: proposal.targetTable,
        target_id: targetIdForRollback,
        summary: proposal.summary,
        old_value: JSON.stringify(applied.oldSnapshot ?? {}, null, 2),
        new_value: JSON.stringify(applied.newValue ?? {}, null, 2),
        status: 'applied' as const,
        created_at: new Date().toISOString(),
        rollbackToken,
      },
      confirmationMessage: {
        id: nextSessionHistoryId(),
        role: 'assistant' as const,
        language: lang,
        mode: 'data' as const,
        content: confirmText,
        history_id: applied.historyId,
        created_at: new Date().toISOString(),
      },
    });
  } catch (err: any) {
    const rawReason = err?.message || 'Verification failed.';
    const failedProposal: SignedProposal = { ...proposal, action_status: 'failed' };
    const failText = getApplyFailedRollbackMessage(lang, rawReason);
    const failedMode = proposal.mode === 'design' ? 'design' : 'data';

    return res.status(409).json({
      error: failText,
      updatedProposal: failedProposal,
      failureMessage: {
        id: nextSessionHistoryId(),
        role: 'assistant' as const,
        language: lang,
        mode: failedMode,
        content: failText,
        created_at: new Date().toISOString(),
      },
    });
  }
});

// 7. Cancel a pending AI proposed change card without touching store data
aiRouter.post('/cancel', rateLimit('ai_cancel', 30, 60_000), (req: AuthedRequest, res) => {
  const parsed = z
    .object({
      proposalToken: z.string().min(10, 'Valid signed proposal token is required.'),
      language: z.enum(['en', 'ur', 'roman_urdu']).optional(),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid cancel request.' });
  }

  const staff = req.staff!;
  const proposal = verifySignedData<PreparedActionCard | PreparedDesignProposal>(parsed.data.proposalToken);
  if (!proposal || !proposal.mode || !proposal.action) {
    return res.status(400).json({ error: 'Invalid or tampered proposal signature.' });
  }

  if (proposal.action_status !== 'pending') {
    return res.status(409).json({
      error: `This change has already been ${proposal.action_status}.`,
    });
  }

  const lang = normalizeLang(parsed.data.language);
  const cancelledProposal: SignedProposal = { ...proposal, action_status: 'cancelled' };
  const cancelText = getCancelledMessage(lang, proposal.summary);
  const cancelMode = proposal.mode === 'design' ? 'design' : 'data';

  if (proposal.mode === 'design') {
    recordAudit(staff, 'AI_ACTION_CANCELLED', 'design_file', proposal.filePath, proposal.summary);
  } else {
    recordAudit(staff, 'AI_ACTION_CANCELLED', proposal.targetTable, proposal.targetId, proposal.summary);
  }

  return res.json({
    ok: true,
    status: 'cancelled',
    updatedProposal: cancelledProposal,
    cancelMessage: {
      id: nextSessionHistoryId(),
      role: 'assistant' as const,
      language: lang,
      mode: cancelMode,
      content: cancelText,
      created_at: new Date().toISOString(),
    },
  });
});

async function handleSessionRollbackRequest(req: AuthedRequest, res: Response, auditAction: 'AI_UNDO_LAST' | 'AI_ROLLBACK_ENTRY') {
  const parsed = z
    .object({
      rollbackToken: z.string().min(10, 'Valid session rollback token is required.'),
      language: z.enum(['en', 'ur', 'roman_urdu']).optional(),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({ error: 'There is no session change available to undo.' });
  }

  const staff = req.staff!;
  const payload = verifySignedData<SessionDataRollbackPayload | SessionDesignRollbackPayload>(parsed.data.rollbackToken);
  if (!payload || !payload.mode || !payload.historyId) {
    return res.status(400).json({ error: 'Invalid or tampered rollback token.' });
  }

  try {
    const restored =
      payload.mode === 'design'
        ? await rollbackSessionDesignEntry(payload, staff)
        : rollbackSessionEntry(payload, staff);

    const lang = normalizeLang(parsed.data.language);
    const rbText = getRollbackSuccessMessage(lang, restored.summary, restored.historyId);
    recordAudit(staff, auditAction, 'ai_session_rollback', restored.historyId, restored.summary);

    return res.json({
      ok: true,
      historyId: restored.historyId,
      summary: restored.summary,
      rollbackMessage: {
        id: nextSessionHistoryId(),
        role: 'assistant' as const,
        language: lang,
        mode: payload.mode,
        content: rbText,
        history_id: restored.historyId,
        created_at: new Date().toISOString(),
      },
    });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || 'Unable to roll back history entry.' });
  }
}

// 8. Undo the most recent applied session AI change (Data or Design mode)
aiRouter.post('/undo', rateLimit('ai_undo', 20, 60_000), async (req: AuthedRequest, res) => {
  return handleSessionRollbackRequest(req, res, 'AI_UNDO_LAST');
});

// 9. Rollback any single applied session history entry (Data or Design mode)
aiRouter.post('/rollback/:historyId', rateLimit('ai_rollback', 20, 60_000), async (req: AuthedRequest, res) => {
  return handleSessionRollbackRequest(req, res, 'AI_ROLLBACK_ENTRY');
});
