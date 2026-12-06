import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  X,
  XCircle,
} from 'lucide-react';
import { apiFetch } from '../../utils/api';
import { Badge, Button } from '../ui/DesignSystem';

const SESSION_MESSAGES_KEY = 'obkd_ai_session_messages';
const SESSION_HISTORY_KEY = 'obkd_ai_session_history';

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
  _proposalToken?: string;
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
  rollbackToken?: string;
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

function readSessionArray<T>(key: string): T[] {
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function writeSessionArray<T>(key: string, value: T[]): void {
  try {
    window.sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota or private mode issues
  }
}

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

interface ChatMessageRowProps {
  message: AiChatMessageItem;
  isPreviewOpen: boolean;
  isDangerousConfirmed: boolean;
  isActingConfirm: boolean;
  isActingCancel: boolean;
  isAnyActionBusy: boolean;
  onTogglePreview: (msgId: number | string) => void;
  onToggleDangerous: (msgId: number | string, checked: boolean) => void;
  onConfirm: (msgId: number | string, proposal: ProposedChangePayload) => void;
  onCancel: (msgId: number | string, proposal: ProposedChangePayload) => void;
  onOpenSettings: () => void;
}

const ChatMessageRow = memo(function ChatMessageRow({
  message: m,
  isPreviewOpen,
  isDangerousConfirmed,
  isActingConfirm,
  isActingCancel,
  isAnyActionBusy,
  onTogglePreview,
  onToggleDangerous,
  onConfirm,
  onCancel,
  onOpenSettings,
}: ChatMessageRowProps) {
  const isUser = m.role === 'user';
  const modeMeta = getModeBadge(m.mode);
  const proposal = parseProposal(m.proposed_action_json);
  const isUrdu = m.language === 'ur' || /[\u0600-\u06FF]{2,}/.test(m.content);
  const langLabel =
    m.language === 'ur'
      ? 'اردو'
      : m.language === 'roman_urdu'
      ? 'Roman Urdu'
      : m.language === 'en'
      ? 'EN'
      : '';

  return (
    <div className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} space-y-1`}>
      <div className="flex items-center gap-2 px-1 text-[10px] text-[#8a8a8a]">
        <span className="uppercase tracking-[0.12em] font-medium">
          {isUser ? 'You' : 'AI Editor'}
        </span>
        {!isUser && <Badge tone={modeMeta.tone}>{modeMeta.label}</Badge>}
        {langLabel && <span className="font-mono text-[10px] text-[#8a8a8a]">{langLabel}</span>}
        <span>
          {new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </span>
      </div>

      <div
        dir={isUrdu ? 'rtl' : 'ltr'}
        className={`max-w-[88%] sm:max-w-[80%] border px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed space-y-2.5 ${
          isUrdu ? 'text-right' : 'text-left'
        } ${
          isUser
            ? 'chat-bubble-user border-[#c9a45c]/50 bg-[#1d1912] text-[#f2efe9]'
            : m.mode === 'refusal'
            ? 'chat-bubble-ai border-[#e5534b]/45 bg-[#e5534b]/10 text-[#f2efe9]'
            : 'chat-bubble-ai border-[#262626] bg-[#0a0a0a] text-[#f2efe9]'
        }`}
      >
        <p className="whitespace-pre-wrap break-words">{m.content}</p>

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
                  onClick={() => onTogglePreview(m.id)}
                  className="inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.12em] text-[#f2efe9] hover:text-[#c9a45c] cursor-pointer"
                >
                  <Eye className="h-3 w-3" />
                  <span>{isPreviewOpen ? 'Hide Live Preview' : 'Live Storefront Preview'}</span>
                </button>
              </div>
            )}
            {proposal.mode === 'design' && isPreviewOpen && (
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
                  checked={isDangerousConfirmed}
                  onChange={(e) => onToggleDangerous(m.id, e.target.checked)}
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
                  isAnyActionBusy ||
                  (Boolean(proposal.is_dangerous) && !isDangerousConfirmed)
                }
                onClick={() => onConfirm(m.id, proposal)}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>
                  {isActingConfirm
                    ? 'Applying...'
                    : proposal.action_status === 'applied'
                    ? 'Applied'
                    : 'Confirm & Apply'}
                </span>
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={proposal.action_status !== 'pending' || isAnyActionBusy}
                onClick={() => onCancel(m.id, proposal)}
              >
                <XCircle className="h-3.5 w-3.5" />
                <span>
                  {isActingCancel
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
});

export function AiWebsiteEditor({
  staffRole,
  onOpenSettings,
  onStoreMutated,
  showToast,
}: AiWebsiteEditorProps) {
  const [statusInfo, setStatusInfo] = useState<{
    aiConfigured: boolean;
    admin?: { name: string; email: string; role: string };
  } | null>(null);

  // Session-only state backed exclusively by React state + sessionStorage (never localStorage or DB)
  const [messages, setMessages] = useState<AiChatMessageItem[]>(() =>
    readSessionArray<AiChatMessageItem>(SESSION_MESSAGES_KEY)
  );
  const [history, setHistory] = useState<AiHistoryItem[]>(() =>
    readSessionArray<AiHistoryItem>(SESSION_HISTORY_KEY)
  );
  const [usage, setUsage] = useState<AiUsageSummary | null>(null);

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [actingMessageId, setActingMessageId] = useState<number | string | null>(null);
  const [actingType, setActingType] = useState<'confirm' | 'cancel' | null>(null);
  const [rollingBackId, setRollingBackId] = useState<number | 'last' | null>(null);
  const [expandedHistoryId, setExpandedHistoryId] = useState<number | null>(null);
  const [openPreviewMsgId, setOpenPreviewMsgId] = useState<number | string | null>(null);
  const [showAdminGuide, setShowAdminGuide] = useState(false);
  const [mobileSideOpen, setMobileSideOpen] = useState(false);
  const [budgetInput, setBudgetInput] = useState('5.00');
  const [savingBudget, setSavingBudget] = useState(false);
  const [dangerousConfirmedIds, setDangerousConfirmedIds] = useState<Record<string, boolean>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const messagesScrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const historyRef = useRef(history);
  historyRef.current = history;
  const prevMsgCountRef = useRef(messages.length);
  const prevSendingRef = useRef(sending);

  // Sync messages and rollback history to sessionStorage only (cleared when tab/window closes)
  useEffect(() => {
    writeSessionArray(SESSION_MESSAGES_KEY, messages);
  }, [messages]);

  useEffect(() => {
    writeSessionArray(SESSION_HISTORY_KEY, history);
  }, [history]);

  const loadEditorMeta = useCallback(async () => {
    try {
      const [statusRes, usageRes] = await Promise.all([
        apiFetch<any>('/api/admin/ai/status', { authScope: 'admin' }),
        apiFetch<AiUsageSummary>('/api/admin/ai/usage', { authScope: 'admin' }),
      ]);
      setStatusInfo(statusRes);
      setUsage(usageRes);
      if (usageRes?.monthlyBudgetUsd) {
        setBudgetInput(Number(usageRes.monthlyBudgetUsd).toFixed(2));
      }
      setErrorMsg(null);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to verify AI editor status.');
    }
  }, []);

  useEffect(() => {
    loadEditorMeta();
  }, [loadEditorMeta]);

  // Initial scroll to bottom when opening AI Editor with existing session messages
  useEffect(() => {
    const el = messagesScrollRef.current;
    if (!el || messagesRef.current.length === 0) return;
    requestAnimationFrame(() => {
      el.scrollTop = el.scrollHeight;
    });
  }, []);

  // Keep latest message visible when mobile keyboard resizes visualViewport
  useEffect(() => {
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    if (!vv) return;
    const handleViewportResize = () => {
      const el = messagesScrollRef.current;
      if (!el) return;
      requestAnimationFrame(() => {
        el.scrollTop = el.scrollHeight;
      });
    };
    vv.addEventListener('resize', handleViewportResize);
    return () => vv.removeEventListener('resize', handleViewportResize);
  }, []);

  // Smooth auto-scroll strictly when a message is appended or typing indicator begins
  useEffect(() => {
    const countIncreased = messages.length > prevMsgCountRef.current;
    const typingStarted = sending && !prevSendingRef.current;
    prevMsgCountRef.current = messages.length;
    prevSendingRef.current = sending;

    if (!countIncreased && !typingStarted) return;
    const el = messagesScrollRef.current;
    if (!el) return;

    requestAnimationFrame(() => {
      el.scrollTo({
        top: el.scrollHeight,
        behavior: 'smooth',
      });
    });
  }, [messages.length, sending]);

  // Auto-growing textarea up to 4-5 lines (~120px)
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const maxHeight = 120;
    const nextHeight = Math.min(el.scrollHeight, maxHeight);
    el.style.height = `${Math.max(40, nextHeight)}px`;
    el.style.overflowY = el.scrollHeight > maxHeight ? 'auto' : 'hidden';
  }, [input]);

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

    const recentTurns = messagesRef.current
      .slice(-4)
      .map((m) => ({
        role: (m.role === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
        content: m.content.slice(0, 1500),
      }));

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
        redirectTab?: 'settings';
        proposedAction?: ProposedChangePayload | null;
      }>('/api/admin/ai/chat', {
        method: 'POST',
        authScope: 'admin',
        body: JSON.stringify({ message: trimmed, recentTurns }),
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

  const handleTogglePreview = useCallback((msgId: number | string) => {
    setOpenPreviewMsgId((prev) => (prev === msgId ? null : msgId));
  }, []);

  const handleToggleDangerous = useCallback((msgId: number | string, checked: boolean) => {
    setDangerousConfirmedIds((prev) => ({
      ...prev,
      [String(msgId)]: checked,
    }));
  }, []);

  const handleConfirmProposal = useCallback(
    async (msgId: number | string, proposal: ProposedChangePayload) => {
      if (!proposal._proposalToken) {
        showToast('Proposal session expired — please resend your request.', 'error');
        return;
      }

      const list = messagesRef.current;
      const idx = list.findIndex((m) => m.id === msgId);
      let commandText = proposal.summary;
      if (idx > 0) {
        for (let i = idx - 1; i >= 0; i--) {
          if (list[i].role === 'user') {
            commandText = list[i].content;
            break;
          }
        }
      }
      const targetMsg = idx >= 0 ? list[idx] : undefined;
      const lang =
        targetMsg?.language === 'ur' || targetMsg?.language === 'roman_urdu'
          ? targetMsg.language
          : 'en';
      const isDangerous = Boolean(proposal.is_dangerous);

      setErrorMsg(null);
      setActingMessageId(msgId);
      setActingType('confirm');
      try {
        const res = await apiFetch<{
          ok: boolean;
          historyId: number;
          updatedProposal: ProposedChangePayload;
          historyEntry: AiHistoryItem;
          confirmationMessage?: AiChatMessageItem;
        }>('/api/admin/ai/confirm', {
          method: 'POST',
          authScope: 'admin',
          body: JSON.stringify({
            proposalToken: proposal._proposalToken,
            commandText,
            language: lang,
            confirmDangerous: isDangerous,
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

        if (res.historyEntry) {
          setHistory((prev) => [res.historyEntry, ...prev]);
        }

        await onStoreMutated?.();
        showToast('Website change applied and saved permanently.', 'success');
      } catch (err: any) {
        const msg = err?.message || 'Failed to apply change.';
        setErrorMsg(msg);
        showToast(msg, 'error');
      } finally {
        setActingMessageId(null);
        setActingType(null);
      }
    },
    [onStoreMutated, showToast]
  );

  const handleCancelProposal = useCallback(
    async (msgId: number | string, proposal: ProposedChangePayload) => {
      if (!proposal._proposalToken) return;
      const targetMsg = messagesRef.current.find((m) => m.id === msgId);
      const lang =
        targetMsg?.language === 'ur' || targetMsg?.language === 'roman_urdu'
          ? targetMsg.language
          : 'en';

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
          body: JSON.stringify({
            proposalToken: proposal._proposalToken,
            language: lang,
          }),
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
    },
    [showToast]
  );

  const getLatestUserLang = () => {
    const rev = [...messagesRef.current].reverse();
    const lastUser = rev.find((m) => m.role === 'user');
    return lastUser?.language === 'ur' || lastUser?.language === 'roman_urdu'
      ? lastUser.language
      : 'en';
  };

  const handleUndoLast = async () => {
    if (rollingBackId !== null) return;
    const latestApplied = historyRef.current.find((h) => h.status === 'applied' && h.rollbackToken);
    if (!latestApplied?.rollbackToken) {
      showToast('There is no applied session change available to undo.', 'error');
      return;
    }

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
        body: JSON.stringify({
          rollbackToken: latestApplied.rollbackToken,
          language: getLatestUserLang(),
        }),
      });
      if (res.rollbackMessage) {
        setMessages((prev) => [...prev, res.rollbackMessage!]);
      }
      setHistory((prev) =>
        prev.map((h) =>
          h.id === latestApplied.id
            ? { ...h, status: 'rolled_back', rolled_back_at: new Date().toISOString() }
            : h
        )
      );
      await onStoreMutated?.();
      showToast('Last change rolled back cleanly.', 'success');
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
    const item = historyRef.current.find((h) => h.id === historyId);
    if (!item || item.status !== 'applied' || !item.rollbackToken) {
      showToast('Session rollback token missing for this entry.', 'error');
      return;
    }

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
        body: JSON.stringify({
          rollbackToken: item.rollbackToken,
          language: getLatestUserLang(),
        }),
      });
      if (res.rollbackMessage) {
        setMessages((prev) => [...prev, res.rollbackMessage!]);
      }
      setHistory((prev) =>
        prev.map((h) =>
          h.id === historyId
            ? { ...h, status: 'rolled_back', rolled_back_at: new Date().toISOString() }
            : h
        )
      );
      await onStoreMutated?.();
      showToast('Rolled back selected change cleanly.', 'success');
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

  const budgetPct =
    usage && usage.monthlyBudgetUsd > 0
      ? Math.min(100, Math.round((usage.spentUsd / usage.monthlyBudgetUsd) * 100))
      : 0;
  const appliedCount = useMemo(
    () => history.filter((h) => h.status === 'applied').length,
    [history]
  );
  const hasAppliedHistory = appliedCount > 0;

  const sidePanelsContent = (
    <>
      {/* Session Change History & Undo Panel */}
      <div className="border border-[#262626] bg-[#121212] p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-[#c9a45c]" />
            <h2 className="text-sm font-semibold text-[#f2efe9]">Change History &amp; Undo</h2>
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
            <p className="text-xs text-[#f2efe9] font-medium">No session changes yet</p>
            <p className="text-[11px] text-[#8a8a8a]">
              Confirmed edits stay permanently on your store. Session rollback history clears when this tab closes.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
            {history.map((item, idx) => {
              const isExpanded = expandedHistoryId === item.id;
              return (
                <div key={item.id} className="border border-[#262626] bg-[#0a0a0a] p-3 text-xs space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-[#c9a45c]">
                      #{history.length - idx} · {item.action_name}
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
                    {item.staff_email} · {new Date(item.created_at).toLocaleTimeString()}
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
      <div className="border border-[#262626] bg-[#121212] p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Wallet className="h-4 w-4 text-[#c9a45c]" />
            <h2 className="text-sm font-semibold text-[#f2efe9]">AI Usage &amp; Monthly Cap</h2>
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
          <p>• Saved website changes stay permanent forever</p>
          <p>• Chat &amp; rollback list clear automatically when window closes</p>
        </div>
      </div>
    </>
  );

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2 sm:gap-3 overflow-hidden" style={{ maxHeight: '100dvh' }}>
      {/* Top Editor Header */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 pb-1">
        <div className="flex items-center gap-2.5 min-w-0">
          <Sparkles className="h-5 w-5 text-[#c9a45c] shrink-0" />
          <div className="min-w-0">
            <h1 className="font-display text-lg sm:text-2xl font-semibold text-[#f2efe9] leading-tight truncate">
              AI Website Editor
            </h1>
            <p className="hidden sm:block text-[11px] text-[#8a8a8a]">
              Data &amp; Design Mode · Urdu · Roman Urdu · English
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <Badge tone="success">
            <ShieldCheck className="h-3 w-3 mr-1 inline" />
            {staffRole.toUpperCase()}
          </Badge>
          <Badge tone={statusInfo?.aiConfigured ? 'accent' : 'neutral'}>
            {statusInfo?.aiConfigured ? 'AI Ready' : 'AI Standby'}
          </Badge>
          <Button
            size="sm"
            variant="outline"
            className="lg:hidden"
            onClick={() => setMobileSideOpen(true)}
          >
            <History className="h-3.5 w-3.5" />
            <span>History{history.length > 0 ? ` (${history.length})` : ''}</span>
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setShowAdminGuide((v) => !v)}
          >
            <HelpCircle className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{showAdminGuide ? 'Hide Guide' : 'Admin Guide'}</span>
          </Button>
        </div>
      </div>

      {showAdminGuide && (
        <div className="shrink-0 border border-[#c9a45c]/40 bg-[#121212] p-3 sm:p-4 text-xs space-y-1.5 text-[#f2efe9]">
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
            <li>• <strong className="text-[#f2efe9]">Design Mode:</strong> Layout/styling commands mein Live Storefront Preview aur code diff dikhta hai; error aane par auto-rollback hota hai.</li>
            <li>• <strong className="text-[#f2efe9]">Session Chat &amp; Permanent Edits:</strong> Confirmed website edits hamesha ke liye save hoti hain; window band karne par sirf chat aur session rollback list clear hoti hai.</li>
          </ul>
        </div>
      )}

      {/* Main Split Workspace: Full-Height Chat Column + Independently Scrollable Side Panel */}
      <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)] gap-4 overflow-hidden pb-0 lg:pb-4">
        {/* Main Chat Panel: Strict Full-Height Flex Column */}
        <section
          aria-label="AI Editor Chat"
          className="lg:col-span-8 flex-1 min-h-0 lg:h-full border border-[#262626] bg-[#121212] flex flex-col overflow-hidden"
        >
          {/* Chat Panel Header */}
          <div className="shrink-0 border-b border-[#262626] bg-[#0e0e0e] px-3.5 sm:px-4 py-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="keep-round flex h-7 w-7 shrink-0 items-center justify-center border border-[#c9a45c]/50 bg-[#1a1a1a] text-[#c9a45c]">
                <Bot className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#f2efe9] truncate">
                  Outfits By KD — AI Assistant
                </p>
                <p className="text-[10px] text-[#8a8a8a] truncate">
                  {sending ? 'typing...' : 'Permanent Store Updates · Session Chat'}
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.12em] text-[#8a8a8a] shrink-0">
              <Lock className="h-3 w-3 text-[#c9a45c]" />
              <span className="hidden sm:inline">Confirm Required</span>
            </span>
          </div>

          {/* Scrollable Messages Area */}
          <div
            ref={messagesScrollRef}
            style={{ overflowAnchor: 'none' }}
            className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-4 py-3 sm:py-4 space-y-3"
          >
            {messages.length === 0 ? (
              <div className="min-h-full flex flex-col justify-center items-center text-center py-6 px-3 space-y-4">
                <div className="keep-round h-11 w-11 border border-[#c9a45c]/50 bg-[#1a1a1a] flex items-center justify-center text-[#c9a45c]">
                  <Bot className="h-5 w-5" />
                </div>
                <div className="max-w-md space-y-1.5">
                  <h2 className="font-display text-base sm:text-lg font-semibold text-[#f2efe9]">
                    Assalam-o-Alaikum — AI Website Editor
                  </h2>
                  <p className="text-xs text-[#8a8a8a] leading-relaxed">
                    Urdu, Roman Urdu, ya English mein command likhein. Har website update confirm karne ke baad hamesha ke liye save hoti hai.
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
                        onClick={() => {
                          setInput(sp.text);
                          textareaRef.current?.focus();
                        }}
                        className="text-left border border-[#262626] bg-[#1a1a1a] hover:border-[#c9a45c] px-3 py-2 transition-colors cursor-pointer"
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
                const proposal = parseProposal(m.proposed_action_json);
                const msgActionConfirm = actingMessageId === m.id && actingType === 'confirm';
                const msgActionCancel = actingMessageId === m.id && actingType === 'cancel';
                return (
                  <ChatMessageRow
                    key={m.id}
                    message={m}
                    isPreviewOpen={openPreviewMsgId === m.id}
                    isDangerousConfirmed={Boolean(dangerousConfirmedIds[String(m.id)])}
                    isActingConfirm={msgActionConfirm}
                    isActingCancel={msgActionCancel}
                    isAnyActionBusy={actingMessageId !== null || Boolean(proposal && proposal.action_status !== 'pending')}
                    onTogglePreview={handleTogglePreview}
                    onToggleDangerous={handleToggleDangerous}
                    onConfirm={handleConfirmProposal}
                    onCancel={handleCancelProposal}
                    onOpenSettings={onOpenSettings}
                  />
                );
              })
            )}

            {sending && (
              <div className="flex flex-col items-start space-y-1">
                <div className="chat-bubble-ai border border-[#262626] bg-[#0a0a0a] px-3.5 py-2.5 text-xs text-[#c9a45c] inline-flex items-center gap-2">
                  <span className="inline-flex items-center gap-1" aria-hidden="true">
                    <span className="keep-round ai-typing-dot h-1.5 w-1.5 bg-[#c9a45c]" style={{ animationDelay: '0ms' }} />
                    <span className="keep-round ai-typing-dot h-1.5 w-1.5 bg-[#c9a45c]" style={{ animationDelay: '160ms' }} />
                    <span className="keep-round ai-typing-dot h-1.5 w-1.5 bg-[#c9a45c]" style={{ animationDelay: '320ms' }} />
                  </span>
                  <span>typing...</span>
                </div>
              </div>
            )}
            <div style={{ overflowAnchor: 'auto', height: 1 }} aria-hidden="true" />
          </div>

          {/* Error Notice */}
          {errorMsg && (
            <div className="shrink-0 mx-3 mb-2 border border-[#e5534b]/40 bg-[#e5534b]/10 px-3 py-1.5 text-xs text-[#e5534b] flex items-center justify-between gap-2">
              <span className="truncate">{errorMsg}</span>
              <button
                type="button"
                onClick={() => setErrorMsg(null)}
                className="text-[11px] underline cursor-pointer shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Fixed Bottom Input Bar */}
          <form
            onSubmit={handleSend}
            style={{ paddingBottom: 'calc(0.65rem + env(safe-area-inset-bottom))' }}
            className="shrink-0 border-t border-[#262626] bg-[#1a1a1a] px-3 sm:px-4 pt-2.5 space-y-1.5"
          >
            <div className="flex items-end gap-2">
              <textarea
                ref={textareaRef}
                rows={1}
                maxLength={1500}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  const isDesktop =
                    typeof window !== 'undefined' &&
                    (window.matchMedia('(hover: hover) and (pointer: fine)').matches ||
                      window.innerWidth >= 768);
                  if (isDesktop && e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder="Type in Urdu, Roman Urdu, or English..."
                disabled={sending}
                className="flex-1 min-h-[40px] max-h-[120px] resize-none border border-[#262626] bg-[#0a0a0a] px-3.5 py-2 text-xs sm:text-sm leading-[1.45] text-[#f2efe9] placeholder:text-[#8a8a8a] focus:border-[#c9a45c] focus:outline-none disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                aria-label="Send message"
                title="Send"
                className="keep-round shrink-0 h-10 w-10 flex items-center justify-center bg-[#c9a45c] text-[#0a0a0a] hover:bg-[#d8b873] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
            <div className="hidden sm:flex items-center justify-between gap-2 text-[10px] text-[#8a8a8a]">
              <span>Enter to send · Shift+Enter for new line</span>
              <span className="font-mono tabular-nums">{input.length}/1500</span>
            </div>
          </form>
        </section>

        {/* Desktop Side Column: Independently Scrollable Session History & Usage */}
        <aside className="hidden lg:flex lg:col-span-4 min-h-0 h-full flex-col gap-4 overflow-y-auto pr-0.5">
          {sidePanelsContent}
        </aside>
      </div>

      {/* Mobile Drawer for Session Change History & AI Usage */}
      {mobileSideOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex justify-end lg:hidden"
          onClick={() => setMobileSideOpen(false)}
        >
          <div
            className="w-full max-w-md h-[100dvh] bg-[#0a0a0a] border-l border-[#262626] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 flex items-center justify-between px-4 py-3 border-b border-[#262626] bg-[#121212]">
              <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[#c9a45c]">
                Session History &amp; AI Usage
              </span>
              <button
                type="button"
                onClick={() => setMobileSideOpen(false)}
                aria-label="Close history drawer"
                className="p-1 text-[#8a8a8a] hover:text-[#f2efe9] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div
              className="flex-1 min-h-0 overflow-y-auto p-3 space-y-4"
              style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom))' }}
            >
              {sidePanelsContent}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
