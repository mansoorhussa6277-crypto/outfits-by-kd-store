import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Clock,
  Eye,
  HelpCircle,
  History,
  Lock,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Wallet,
  XCircle,
} from 'lucide-react';
import { apiFetch } from '../../utils/api';
import { Badge, Button, Skeleton } from '../ui/DesignSystem';

export interface ProposedChangePayload {
  mode: 'data' | 'design';
  action: string;
  target?: Record<string, unknown>;
  changes?: Record<string, unknown>;
  filePath?: string;
  previewRoute?: string;
  summary: string;
  old_value?: Record<string, unknown> | null;
  new_value?: Record<string, unknown> | null;
  target_hash?: string;
  is_dangerous?: boolean;
  warning?: string;
  action_status?: 'pending' | 'confirmed' | 'cancelled' | 'applied' | 'failed';
}

export interface AiChatMessageItem {
  id: number | string;
  role: 'user' | 'assistant' | 'system';
  language?: string;
  mode: 'data' | 'design' | 'qa' | 'clarify' | 'refusal';
  content: string;
  proposed_action_json?: string | ProposedChangePayload | null;
  redirectTab?: 'settings';
  history_id?: number | null;
  created_at: string;
}

export interface AiHistoryItem {
  id: number;
  staff_email: string;
  staff_name: string;
  mode: 'data' | 'design';
  command_text: string;
  action_name: string;
  target_table: string;
  target_id: string;
  summary: string;
  old_value: string;
  new_value: string;
  status: 'pending' | 'applied' | 'rolled_back' | 'auto_rolled_back' | 'failed';
  error_message?: string;
  created_at: string;
  rolled_back_at?: string | null;
}

export interface AiUsageSummary {
  month: string;
  requestsCount: number;
  inputTokens: number;
  outputTokens: number;
  spentUsd: number;
  monthlyBudgetUsd: number;
}

interface AiWebsiteEditorProps {
  staffRole: string;
  onOpenSettings: () => void;
  onStoreMutated?: () => Promise<void> | void;
  showToast: (msg: string, tone?: 'success' | 'error' | 'neutral') => void;
}

const SAMPLE_PROMPTS: Array<{ label: string; text: string }> = [
  { label: 'Roman Urdu', text: 'Collection ka naam Winter Sale kar do' },
  { label: 'Banner', text: 'Banner ka text badal do' },
  { label: 'English', text: 'Change the price of product 5 to 3500' },
  { label: 'Urdu', text: 'ہیڈر کا رنگ نیلا کر دو' },
];

function parseProposal(raw: AiChatMessageItem['proposed_action_json']): ProposedChangePayload | null {
  if (!raw) return null;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw) as ProposedChangePayload;
  } catch {
    return null;
  }
}

function getModeBadge(mode: AiChatMessageItem['mode']) {
  if (mode === 'data') return { label: 'Data Mode', tone: 'accent' as const };
  if (mode === 'design') return { label: 'Design Mode', tone: 'warning' as const };
  if (mode === 'clarify') return { label: 'Clarify', tone: 'neutral' as const };
  if (mode === 'refusal') return { label: 'Security Guard', tone: 'danger' as const };
  return { label: 'Q&A Assistant', tone: 'neutral' as const };
}

export function AiWebsiteEditor({
  staffRole,
  onOpenSettings,
  onStoreMutated,
  showToast,
}: AiWebsiteEditorProps) {
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [statusInfo, setStatusInfo] = useState<{
    aiConfigured: boolean;
    admin?: { name: string; email: string; role: string };
  } | null>(null);
  const [messages, setMessages] = useState<AiChatMessageItem[]>([]);
  const [history, setHistory] = useState<AiHistoryItem[]>([]);
  const [usage, setUsage] = useState<AiUsageSummary | null>(null);

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [actingMessageId, setActingMessageId] = useState<number | string | null>(null);
  const [actingType, setActingType] = useState<'confirm' | 'cancel' | null>(null);
  const [rollingBackId, setRollingBackId] = useState<number | 'last' | null>(null);
  const [expandedHistoryId, setExpandedHistoryId] = useState<number | null>(null);
  const [openPreviewMsgId, setOpenPreviewMsgId] = useState<number | string | null>(null);
  const [showAdminGuide, setShowAdminGuide] = useState(false);
  const [budgetInput, setBudgetInput] = useState('5.00');
  const [savingBudget, setSavingBudget] = useState(false);
  const [dangerousConfirmedIds, setDangerousConfirmedIds] = useState<Record<string, boolean>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const feedEndRef = useRef<HTMLDivElement | null>(null);

  const loadEditorState = useCallback(async () => {
    try {
      const [statusRes, msgRes, histRes, usageRes] = await Promise.all([
        apiFetch<any>('/api/admin/ai/status', { authScope: 'admin' }),
        apiFetch<{ messages: AiChatMessageItem[] }>('/api/admin/ai/messages', { authScope: 'admin' }),
        apiFetch<{ history: AiHistoryItem[] }>('/api/admin/ai/history', { authScope: 'admin' }),
        apiFetch<AiUsageSummary>('/api/admin/ai/usage', { authScope: 'admin' }),
      ]);
      setStatusInfo(statusRes);
      setMessages(msgRes.messages || []);
      setHistory(histRes.history || []);
      setUsage(usageRes);
      if (usageRes?.monthlyBudgetUsd) {
        setBudgetInput(Number(usageRes.monthlyBudgetUsd).toFixed(2));
      }
      setErrorMsg(null);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to load AI Website Editor.');
    } finally {
      setLoadingInitial(false);
    }
  }, []);

  useEffect(() => {
    loadEditorState();
  }, [loadEditorState]);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || sending) return;

    setErrorMsg(null);
    setSending(true);
    const localUserMsg: AiChatMessageItem = {
      id: `local-u-${Date.now()}`,
      role: 'user',
      mode: 'data',
      content: trimmed,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, localUserMsg]);
    setInput('');

    try {
      const res = await apiFetch<{
        ok: boolean;
        messageId?: number;
        mode?: AiChatMessageItem['mode'];
        language?: string;
        reply?: string;
        message?: string;
        pendingAiConnection?: boolean;
        redirectTab?: 'settings';
        proposedAction?: ProposedChangePayload | null;
      }>('/api/admin/ai/chat', {
        method: 'POST',
        authScope: 'admin',
        body: JSON.stringify({ message: trimmed }),
      });

      const assistantMsg: AiChatMessageItem = {
        id: res.messageId || `local-a-${Date.now()}`,
        role: 'assistant',
        mode: res.mode || 'qa',
        language: res.language,
        content: res.reply || res.message || 'Request received.',
        proposed_action_json: res.proposedAction || null,
        redirectTab: res.redirectTab,
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
      apiFetch<AiUsageSummary>('/api/admin/ai/usage', { authScope: 'admin' })
        .then(setUsage)
        .catch(() => {});
    } catch (err: any) {
      const msg = err?.message || 'Chat request failed.';
      setErrorMsg(msg);
      setMessages((prev) => [
        ...prev,
        {
          id: `local-err-${Date.now()}`,
          role: 'assistant',
          mode: 'refusal',
          content: msg,
          created_at: new Date().toISOString(),
        },
      ]);
      showToast(msg, 'error');
    } finally {
      setSending(false);
    }
  };

  const handleConfirmProposal = async (msgId: number | string, isDangerous?: boolean) => {
    const numericId = Number(msgId);
    if (!Number.isInteger(numericId) || numericId <= 0 || actingMessageId !== null) return;

    setErrorMsg(null);
    setActingMessageId(msgId);
    setActingType('confirm');
    try {
      const res = await apiFetch<{
        ok: boolean;
        historyId: number;
        updatedProposal: ProposedChangePayload;
        confirmationMessage?: AiChatMessageItem;
      }>('/api/admin/ai/confirm', {
        method: 'POST',
        authScope: 'admin',
        body: JSON.stringify({
          messageId: numericId,
          confirmDangerous: Boolean(isDangerous),
        }),
      });

      setMessages((prev) => {
        const updated = prev.map((m) =>
          m.id === msgId
            ? { ...m, proposed_action_json: res.updatedProposal, history_id: res.historyId }
            : m
        );
        return res.confirmationMessage ? [...updated, res.confirmationMessage] : updated;
      });

      const histRes = await apiFetch<{ history: AiHistoryItem[] }>('/api/admin/ai/history', {
        authScope: 'admin',
      });
      setHistory(histRes.history || []);
      await onStoreMutated?.();
      showToast(`Change applied cleanly (History #${res.historyId}).`, 'success');
    } catch (err: any) {
      const msg = err?.message || 'Failed to apply change.';
      setErrorMsg(msg);
      showToast(msg, 'error');
      await loadEditorState();
    } finally {
      setActingMessageId(null);
      setActingType(null);
    }
  };

  const handleCancelProposal = async (msgId: number | string) => {
    const numericId = Number(msgId);
    if (!Number.isInteger(numericId) || numericId <= 0 || actingMessageId !== null) return;

    setErrorMsg(null);
    setActingMessageId(msgId);
    setActingType('cancel');
    try {
      const res = await apiFetch<{
        ok: boolean;
        updatedProposal: ProposedChangePayload;
        cancelMessage?: AiChatMessageItem;
      }>('/api/admin/ai/cancel', {
        method: 'POST',
        authScope: 'admin',
        body: JSON.stringify({ messageId: numericId }),
      });

      setMessages((prev) => {
        const updated = prev.map((m) =>
          m.id === msgId ? { ...m, proposed_action_json: res.updatedProposal } : m
        );
        return res.cancelMessage ? [...updated, res.cancelMessage] : updated;
      });
      showToast('Change cancelled — store remained untouched.', 'neutral');
    } catch (err: any) {
      const msg = err?.message || 'Failed to cancel change.';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setActingMessageId(null);
      setActingType(null);
    }
  };

  const handleUndoLast = async () => {
    if (rollingBackId !== null) return;
    setErrorMsg(null);
    setRollingBackId('last');
    try {
      const res = await apiFetch<{
        ok: boolean;
        historyId: number;
        summary: string;
        rollbackMessage?: AiChatMessageItem;
      }>('/api/admin/ai/undo', {
        method: 'POST',
        authScope: 'admin',
        body: JSON.stringify({}),
      });
      if (res.rollbackMessage) {
        setMessages((prev) => [...prev, res.rollbackMessage!]);
      }
      const histRes = await apiFetch<{ history: AiHistoryItem[] }>('/api/admin/ai/history', {
        authScope: 'admin',
      });
      setHistory(histRes.history || []);
      await onStoreMutated?.();
      showToast(`Undid History #${res.historyId} cleanly.`, 'success');
    } catch (err: any) {
      const msg = err?.message || 'Unable to undo last change.';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setRollingBackId(null);
    }
  };

  const handleRollbackEntry = async (historyId: number) => {
    if (rollingBackId !== null) return;
    setErrorMsg(null);
    setRollingBackId(historyId);
    try {
      const res = await apiFetch<{
        ok: boolean;
        historyId: number;
        summary: string;
        rollbackMessage?: AiChatMessageItem;
      }>(`/api/admin/ai/rollback/${historyId}`, {
        method: 'POST',
        authScope: 'admin',
        body: JSON.stringify({}),
      });
      if (res.rollbackMessage) {
        setMessages((prev) => [...prev, res.rollbackMessage!]);
      }
      const histRes = await apiFetch<{ history: AiHistoryItem[] }>('/api/admin/ai/history', {
        authScope: 'admin',
      });
      setHistory(histRes.history || []);
      await onStoreMutated?.();
      showToast(`Rolled back History #${res.historyId} cleanly.`, 'success');
    } catch (err: any) {
      const msg = err?.message || 'Unable to roll back entry.';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setRollingBackId(null);
    }
  };

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(budgetInput);
    if (!Number.isFinite(num) || num < 0.5 || num > 500 || savingBudget) {
      showToast('Monthly limit must be between $0.50 and $500.00.', 'error');
      return;
    }
    setSavingBudget(true);
    try {
      const res = await apiFetch<{ ok: boolean; monthlyBudgetUsd: number }>('/api/admin/ai/usage/budget', {
        method: 'PUT',
        authScope: 'admin',
        body: JSON.stringify({ monthlyBudgetUsd: num }),
      });
      setUsage((prev) => (prev ? { ...prev, monthlyBudgetUsd: res.monthlyBudgetUsd } : prev));
      setBudgetInput(res.monthlyBudgetUsd.toFixed(2));
      showToast(`Monthly AI cap updated to $${res.monthlyBudgetUsd.toFixed(2)}.`, 'success');
    } catch (err: any) {
      showToast(err?.message || 'Unable to update monthly AI budget.', 'error');
    } finally {
      setSavingBudget(false);
    }
  };

  if (loadingInitial) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-14 w-full bg-[#121212] border border-[#262626]" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Skeleton className="lg:col-span-8 h-[520px] w-full bg-[#121212] border border-[#262626]" />
          <Skeleton className="lg:col-span-4 h-[520px] w-full bg-[#121212] border border-[#262626]" />
        </div>
      </div>
    );
  }

  const budgetPct = usage && usage.monthlyBudgetUsd > 0
    ? Math.min(100, Math.round((usage.spentUsd / usage.monthlyBudgetUsd) * 100))
    : 0;
  const hasAppliedHistory = history.some((h) => h.status === 'applied');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-[#8a8a8a]">
            Admin-Only Store Assistant
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#f2efe9] mt-1 flex items-center gap-2.5">
            <Sparkles className="h-6 w-6 text-[#c9a45c]" />
            <span>AI Website Editor</span>
          </h1>
          <span className="block mt-2.5 h-[1px] w-[40px] bg-[#c9a45c]" aria-hidden="true" />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="success">
            <ShieldCheck className="h-3 w-3 mr-1 inline" />
            Verified {staffRole.toUpperCase()}
          </Badge>
          <Badge tone={statusInfo?.aiConfigured ? 'accent' : 'neutral'}>
            {statusInfo?.aiConfigured ? 'AI Ready' : 'AI Standby'}
          </Badge>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setShowAdminGuide((v) => !v)}
          >
            <HelpCircle className="h-3.5 w-3.5" />
            <span>{showAdminGuide ? 'Hide Guide' : 'Admin Guide'}</span>
          </Button>
        </div>
      </div>

      {showAdminGuide && (
        <div className="border border-[#c9a45c]/40 bg-[#121212] p-4 text-xs space-y-2 text-[#f2efe9]">
          <div className="flex items-center justify-between">
            <strong className="text-[#c9a45c] uppercase tracking-[0.14em] text-[11px]">
              Quick Admin Guide · Urdu / Roman Urdu / English
            </strong>
            <button
              type="button"
              onClick={() => setShowAdminGuide(false)}
              className="text-[11px] text-[#8a8a8a] hover:text-[#f2efe9] underline cursor-pointer"
            >
              Close
            </button>
          </div>
          <ul className="space-y-1 text-[#8a8a8a] leading-relaxed">
            <li>• <strong className="text-[#f2efe9]">Data Mode:</strong> Product price/stock, Collections, Banner text, Announcement Bar, Policies, Footer Popup, Theme Colors, WhatsApp/Email commands likhein — har edit se pehle Old vs New card par Confirm zaroori hai.</li>
            <li>• <strong className="text-[#f2efe9]">Design Mode:</strong> Layout/styling commands (e.g. &ldquo;hero section ko bara karo&rdquo;) mein pehle Live Storefront Preview aur code diff dikhta hai; error aane par auto-rollback hota hai.</li>
            <li>• <strong className="text-[#f2efe9]">Undo &amp; Rollback:</strong> Side panel mein &ldquo;Undo Last&rdquo; ya kisi bhi single entry ke &ldquo;Rollback&rdquo; button se sirf wohi tabdeeli wapas kar sakte hain.</li>
            <li>• <strong className="text-[#f2efe9]">Security:</strong> Passwords/API keys chat se change nahi hote — us ke liye Admin Settings use karein.</li>
          </ul>
        </div>
      )}

      {/* Mode & Safety Notice Strip */}
      <div className="border border-[#262626] bg-[#121212] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-4 text-[#8a8a8a]">
          <span>
            <strong className="text-[#c9a45c]">Data Mode:</strong> Products, Collections, Banners, Policies
          </span>
          <span className="hidden sm:inline text-[#262626]">|</span>
          <span>
            <strong className="text-[#f2efe9]">Design Mode:</strong> Preview-First Minimal-Diff UI Edits
          </span>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[11px] text-[#8a8a8a]">
          <Lock className="h-3 w-3 text-[#c9a45c]" />
          Urdu · Roman Urdu · English
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Chat Panel */}
        <div className="lg:col-span-8 border border-[#262626] bg-[#121212] flex flex-col min-h-[540px] max-h-[72vh]">
          {/* Messages List */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col justify-center items-center text-center py-8 px-4 space-y-5">
                <div className="h-12 w-12 border border-[#c9a45c]/50 bg-[#1a1a1a] flex items-center justify-center text-[#c9a45c]">
                  <Bot className="h-6 w-6" />
                </div>
                <div className="max-w-md space-y-2">
                  <h2 className="font-display text-lg font-semibold text-[#f2efe9]">
                    Assalam-o-Alaikum — AI Website Editor
                  </h2>
                  <p className="text-xs text-[#8a8a8a] leading-relaxed">
                    Yahan aap Urdu, Roman Urdu, ya English mein command likh kar apni website update kar sakte hain. Har change apply hone se pehle aapse confirmation li jayegi.
                  </p>
                </div>
                <div className="w-full max-w-lg space-y-2">
                  <p className="text-[10px] uppercase tracking-[0.16em] text-[#8a8a8a]">
                    Try Example Commands
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {SAMPLE_PROMPTS.map((sp) => (
                      <button
                        key={sp.text}
                        type="button"
                        onClick={() => setInput(sp.text)}
                        className="text-left border border-[#262626] bg-[#1a1a1a] hover:border-[#c9a45c] px-3 py-2.5 transition-colors cursor-pointer"
                      >
                        <span className="block text-[10px] uppercase tracking-[0.12em] text-[#c9a45c]">
                          {sp.label}
                        </span>
                        <span className="block text-xs text-[#f2efe9] mt-0.5 truncate">
                          {sp.text}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              messages.map((m) => {
                const isUser = m.role === 'user';
                const modeMeta = getModeBadge(m.mode);
                const proposal = parseProposal(m.proposed_action_json);
                const isUrdu = m.language === 'ur' || /[\u0600-\u06FF]{2,}/.test(m.content);
                const langLabel = m.language === 'ur' ? 'اردو' : m.language === 'roman_urdu' ? 'Roman Urdu' : m.language === 'en' ? 'EN' : '';

                return (
                  <div
                    key={m.id}
                    className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} space-y-1.5`}
                  >
                    <div className="flex items-center gap-2 text-[10px] text-[#8a8a8a]">
                      <span className="uppercase tracking-[0.12em] font-medium">
                        {isUser ? 'You (Admin)' : 'AI Editor'}
                      </span>
                      {!isUser && <Badge tone={modeMeta.tone}>{modeMeta.label}</Badge>}
                      {langLabel && <span className="font-mono text-[10px] text-[#8a8a8a]">{langLabel}</span>}
                      <span>{new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>

                    <div
                      dir={isUrdu ? 'rtl' : 'ltr'}
                      className={`max-w-[90%] sm:max-w-[82%] border px-4 py-3 text-xs leading-relaxed space-y-3 ${
                        isUrdu ? 'text-right' : 'text-left'
                      } ${
                        isUser
                          ? 'border-[#c9a45c]/40 bg-[#1a1a1a] text-[#f2efe9]'
                          : m.mode === 'refusal'
                          ? 'border-[#e5534b]/40 bg-[#e5534b]/10 text-[#f2efe9]'
                          : 'border-[#262626] bg-[#0a0a0a] text-[#f2efe9]'
                      }`}
                    >
                      <p className="whitespace-pre-wrap">{m.content}</p>

                      {m.redirectTab === 'settings' && (
                        <div>
                          <Button size="sm" variant="outline" onClick={onOpenSettings}>
                            <Lock className="h-3.5 w-3.5" />
                            <span>Open Admin Settings →</span>
                          </Button>
                        </div>
                      )}

                      {proposal && (
                        <div className="border border-[#c9a45c]/40 bg-[#121212] p-3 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#c9a45c]">
                              Proposed Change · {proposal.action}
                            </span>
                            <div className="flex items-center gap-1.5">
                              {proposal.is_dangerous && (
                                <Badge tone="danger">
                                  <AlertTriangle className="h-3 w-3 mr-1 inline" />
                                  Careful
                                </Badge>
                              )}
                              <Badge
                                tone={
                                  proposal.action_status === 'applied'
                                    ? 'success'
                                    : proposal.action_status === 'cancelled'
                                    ? 'neutral'
                                    : proposal.action_status === 'failed'
                                    ? 'danger'
                                    : 'warning'
                                }
                              >
                                {proposal.action_status === 'applied'
                                  ? 'Applied'
                                  : proposal.action_status === 'cancelled'
                                  ? 'Cancelled'
                                  : proposal.action_status === 'failed'
                                  ? 'Rolled Back'
                                  : 'Awaiting Confirmation'}
                              </Badge>
                            </div>
                          </div>
                          <p className="text-xs font-medium text-[#f2efe9]">{proposal.summary}</p>
                          {proposal.mode === 'design' && proposal.filePath && (
                            <div className="flex flex-wrap items-center justify-between gap-2 border border-[#262626] bg-[#0a0a0a] px-2.5 py-1.5 text-[11px]">
                              <span className="font-mono text-[#c9a45c]">{proposal.filePath}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  setOpenPreviewMsgId(openPreviewMsgId === m.id ? null : m.id)
                                }
                                className="inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.12em] text-[#f2efe9] hover:text-[#c9a45c] cursor-pointer"
                              >
                                <Eye className="h-3 w-3" />
                                <span>
                                  {openPreviewMsgId === m.id ? 'Hide Live Preview' : 'Live Storefront Preview'}
                                </span>
                              </button>
                            </div>
                          )}
                          {proposal.mode === 'design' && openPreviewMsgId === m.id && (
                            <div className="border border-[#c9a45c]/30 bg-[#0a0a0a] overflow-hidden">
                              <div className="px-2.5 py-1.5 border-b border-[#262626] flex items-center justify-between text-[10px] uppercase tracking-[0.12em] text-[#8a8a8a]">
                                <span>Live Preview · {proposal.previewRoute || '/'}</span>
                                <span>Minimal Diff Staged</span>
                              </div>
                              <iframe
                                title={`Live preview for ${proposal.filePath || 'storefront'}`}
                                src={
                                  proposal.previewRoute && proposal.previewRoute.startsWith('/')
                                    ? proposal.previewRoute
                                    : '/'
                                }
                                className="w-full h-64 bg-white"
                              />
                            </div>
                          )}
                          {proposal.warning && (
                            <p className="text-[11px] text-[#e0a43a] border border-[#e0a43a]/30 bg-[#e0a43a]/10 px-2.5 py-1.5">
                              {proposal.warning}
                            </p>
                          )}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] font-mono">
                            <div className="border border-[#262626] bg-[#0a0a0a] p-2">
                              <span className="block text-[10px] uppercase text-[#8a8a8a] mb-1">Before (Old)</span>
                              <pre className="text-[#8a8a8a] whitespace-pre-wrap break-words max-h-40 overflow-y-auto">
                                {JSON.stringify(proposal.old_value ?? {}, null, 2)}
                              </pre>
                            </div>
                            <div className="border border-[#262626] bg-[#0a0a0a] p-2">
                              <span className="block text-[10px] uppercase text-[#3fb97a] mb-1">After (New)</span>
                              <pre className="text-[#f2efe9] whitespace-pre-wrap break-words max-h-40 overflow-y-auto">
                                {JSON.stringify(proposal.new_value ?? proposal.changes ?? {}, null, 2)}
                              </pre>
                            </div>
                          </div>
                          {proposal.action_status === 'pending' && proposal.is_dangerous && (
                            <label className="flex items-start gap-2 text-[11px] text-[#e0a43a] cursor-pointer pt-0.5 select-none">
                              <input
                                type="checkbox"
                                checked={Boolean(dangerousConfirmedIds[String(m.id)])}
                                onChange={(e) =>
                                  setDangerousConfirmedIds((prev) => ({
                                    ...prev,
                                    [String(m.id)]: e.target.checked,
                                  }))
                                }
                                className="mt-0.5 accent-[#c9a45c]"
                              />
                              <span>I verify I want to apply this destructive action.</span>
                            </label>
                          )}
                          <div className="flex items-center gap-2 pt-1">
                            <Button
                              size="sm"
                              disabled={
                                proposal.action_status !== 'pending' ||
                                actingMessageId !== null ||
                                (Boolean(proposal.is_dangerous) && !dangerousConfirmedIds[String(m.id)])
                              }
                              onClick={() => handleConfirmProposal(m.id, proposal.is_dangerous)}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>
                                {actingMessageId === m.id && actingType === 'confirm'
                                  ? 'Applying...'
                                  : proposal.action_status === 'applied'
                                  ? 'Applied'
                                  : 'Confirm & Apply'}
                              </span>
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={proposal.action_status !== 'pending' || actingMessageId !== null}
                              onClick={() => handleCancelProposal(m.id)}
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              <span>
                                {actingMessageId === m.id && actingType === 'cancel'
                                  ? 'Cancelling...'
                                  : proposal.action_status === 'cancelled'
                                  ? 'Cancelled'
                                  : 'Cancel'}
                              </span>
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}

            {sending && (
              <div className="flex items-start gap-2">
                <div className="border border-[#262626] bg-[#0a0a0a] px-4 py-3 text-xs text-[#c9a45c] flex items-center gap-2">
                  <span className="inline-block h-2 w-2 bg-[#c9a45c] animate-pulse" />
                  <span>Processing request safely...</span>
                </div>
              </div>
            )}
            <div ref={feedEndRef} />
          </div>

          {/* Error Notice */}
          {errorMsg && (
            <div className="mx-4 mb-2 border border-[#e5534b]/40 bg-[#e5534b]/10 px-3 py-2 text-xs text-[#e5534b] flex items-center justify-between gap-2">
              <span>{errorMsg}</span>
              <button
                type="button"
                onClick={() => setErrorMsg(null)}
                className="text-[11px] underline cursor-pointer shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Input Bar */}
          <form onSubmit={handleSend} className="border-t border-[#262626] bg-[#1a1a1a] p-3 sm:p-4 space-y-2">
            <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-end">
              <textarea
                rows={2}
                maxLength={1500}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder="Type in Urdu, Roman Urdu, or English... (e.g., Collection ka naam Winter Sale kar do)"
                disabled={sending}
                className="flex-1 resize-none border border-[#262626] bg-[#0a0a0a] px-3.5 py-2.5 text-xs sm:text-sm text-[#f2efe9] placeholder:text-[#8a8a8a] focus:border-[#c9a45c] focus:outline-none disabled:opacity-60"
              />
              <Button
                type="submit"
                disabled={sending || !input.trim()}
                className="sm:h-[62px] px-5 uppercase tracking-[0.1em]"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{sending ? 'Sending...' : 'Send'}</span>
              </Button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8a8a8a]">
              <span>Enter to send · Shift+Enter for new line</span>
              <span className="font-mono tabular-nums">{input.length}/1500</span>
            </div>
          </form>
        </div>

        {/* Side Column: History/Undo + Cost/Usage */}
        <div className="lg:col-span-4 space-y-6">
          {/* Change History & Undo Panel */}
          <div className="border border-[#262626] bg-[#121212] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-[#c9a45c]" />
                <h2 className="text-sm font-semibold text-[#f2efe9]">Change History & Undo</h2>
              </div>
              <Button
                size="sm"
                variant="outline"
                disabled={!hasAppliedHistory || rollingBackId !== null}
                title={hasAppliedHistory ? 'Undo most recent applied AI change' : 'No applied changes to undo yet'}
                onClick={handleUndoLast}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{rollingBackId === 'last' ? 'Undoing...' : 'Undo Last'}</span>
              </Button>
            </div>

            {history.length === 0 ? (
              <div className="border border-[#262626] bg-[#0a0a0a] p-4 text-center space-y-1">
                <Clock className="h-5 w-5 text-[#8a8a8a] mx-auto" />
                <p className="text-xs text-[#f2efe9] font-medium">No AI changes recorded yet</p>
                <p className="text-[11px] text-[#8a8a8a]">
                  Every confirmed edit will appear here with Before/After values and single-click Rollback.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                {history.map((item) => {
                  const isExpanded = expandedHistoryId === item.id;
                  return (
                    <div key={item.id} className="border border-[#262626] bg-[#0a0a0a] p-3 text-xs space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] text-[#c9a45c]">
                          #{item.id} · {item.action_name}
                        </span>
                        <Badge
                          tone={
                            item.status === 'applied'
                              ? 'success'
                              : item.status === 'rolled_back'
                              ? 'neutral'
                              : 'danger'
                          }
                        >
                          {item.status}
                        </Badge>
                      </div>
                      <p className="text-[#f2efe9] font-medium">{item.summary}</p>
                      <p className="text-[10px] text-[#8a8a8a]">
                        {item.staff_email} · {new Date(item.created_at).toLocaleString()}
                      </p>
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setExpandedHistoryId(isExpanded ? null : item.id)}
                          className="text-[10px] uppercase tracking-[0.1em] text-[#8a8a8a] hover:text-[#c9a45c] underline cursor-pointer"
                        >
                          {isExpanded ? 'Hide Details' : 'Old vs New'}
                        </button>
                        {item.status === 'applied' && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={rollingBackId !== null}
                            onClick={() => handleRollbackEntry(item.id)}
                            className="h-7 px-2.5 text-[11px]"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>{rollingBackId === item.id ? 'Rolling back...' : 'Rollback'}</span>
                          </Button>
                        )}
                      </div>
                      {isExpanded && (
                        <div className="border-t border-[#262626] pt-2 space-y-1.5 text-[10px] font-mono">
                          <p className="text-[#8a8a8a] font-sans">
                            <strong className="text-[#f2efe9]">Command:</strong> {item.command_text}
                          </p>
                          <div className="border border-[#262626] bg-[#121212] p-1.5">
                            <span className="block text-[#8a8a8a] uppercase">Old</span>
                            <pre className="text-[#8a8a8a] whitespace-pre-wrap break-words max-h-24 overflow-y-auto">
                              {item.old_value}
                            </pre>
                          </div>
                          <div className="border border-[#262626] bg-[#121212] p-1.5">
                            <span className="block text-[#3fb97a] uppercase">New</span>
                            <pre className="text-[#f2efe9] whitespace-pre-wrap break-words max-h-24 overflow-y-auto">
                              {item.new_value}
                            </pre>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Monthly API Usage & Safety Rules Card */}
          <div className="border border-[#262626] bg-[#121212] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Wallet className="h-4 w-4 text-[#c9a45c]" />
                <h2 className="text-sm font-semibold text-[#f2efe9]">AI Usage & Monthly Cap</h2>
              </div>
              <span className="text-[11px] font-mono text-[#8a8a8a]">{usage?.month || 'Current'}</span>
            </div>

            <div className="space-y-2 text-xs tabular-nums">
              <div className="flex items-center justify-between">
                <span className="text-[#8a8a8a]">Estimated Spend</span>
                <span className="font-mono font-semibold text-[#f2efe9]">
                  ${(usage?.spentUsd ?? 0).toFixed(4)} / ${(usage?.monthlyBudgetUsd ?? 5).toFixed(2)}
                </span>
              </div>
              <div className="h-1.5 w-full bg-[#262626] overflow-hidden">
                <div className="h-full bg-[#c9a45c] transition-all" style={{ width: `${budgetPct}%` }} />
              </div>
              <div className="flex items-center justify-between text-[11px] text-[#8a8a8a] pt-1">
                <span>Requests: {usage?.requestsCount ?? 0}</span>
                <span>Tokens: {((usage?.inputTokens ?? 0) + (usage?.outputTokens ?? 0)).toLocaleString()}</span>
              </div>
            </div>

            <form onSubmit={handleSaveBudget} className="border-t border-[#262626] pt-3 space-y-2">
              <label className="block text-[11px] uppercase tracking-[0.12em] text-[#8a8a8a]">
                Monthly Budget Limit (USD)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  max="500"
                  value={budgetInput}
                  onChange={(e) => setBudgetInput(e.target.value)}
                  className="w-28 border border-[#262626] bg-[#0a0a0a] px-2.5 py-1.5 text-xs font-mono text-[#f2efe9] focus:border-[#c9a45c] focus:outline-none"
                />
                <Button type="submit" size="sm" variant="outline" disabled={savingBudget}>
                  <span>{savingBudget ? 'Saving...' : 'Update Limit'}</span>
                </Button>
              </div>
              {usage && usage.monthlyBudgetUsd > 0 && usage.spentUsd >= usage.monthlyBudgetUsd && (
                <p className="text-[11px] text-[#e5534b]">
                  Monthly limit reached — raise the limit to resume chat requests.
                </p>
              )}
            </form>

            <div className="border-t border-[#262626] pt-3 space-y-1.5 text-[11px] text-[#8a8a8a]">
              <p>• Website reset / bulk wipe strictly blocked</p>
              <p>• Every change shows Old vs New before apply</p>
              <p>• Password edits blocked — use Settings page</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
