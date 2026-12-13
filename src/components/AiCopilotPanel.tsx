import { Fragment, KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Check,
  Copy,
  Database,
  MessageSquarePlus,
  Send,
  Square,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { ErpStore } from '../store/erpStore';
import {
  AiChatMessage,
  AiChatModelId,
  AiChatPersonaId,
  AiChatThread,
} from '../types/erp';
import { formatINR } from '../utils/format';

interface AiCopilotPanelProps {
  store: ErpStore;
  mode?: 'page' | 'drawer';
  open?: boolean;
  onClose?: () => void;
}

interface PersonaOption {
  id: AiChatPersonaId;
  label: string;
  subtitle: string;
  starters: string[];
}

const PERSONA_OPTIONS: PersonaOption[] = [
  {
    id: 'erp_copilot',
    label: '3S Operations Copilot',
    subtitle: 'Executive triage, custody handoffs & Maker-Checker controls',
    starters: [
      'Summarize our top high-priority dealership exceptions and what needs action first.',
      'Which showroom deliveries or job cards are waiting on custody sign-off right now?',
      'Outline a quick morning briefing for our 3S dealership team.',
    ],
  },
  {
    id: 'service_advisor',
    label: 'TVS Service & Diagnostics',
    subtitle: 'Job cards, periodic maintenance, warranty splits & customer drafts',
    starters: [
      'Checklist for an Apache RTR 160 4V 2nd Free Service at 2,500 km.',
      'How should I split billing between TVS Warranty and Customer on a clutch + oil service?',
      'Draft a polite WhatsApp/SMS update for a vehicle ready after Final Quality Inspection.',
    ],
  },
  {
    id: 'sales_specialist',
    label: 'Showroom Sales & Finance',
    subtitle: 'TVS model comparisons, on-road breakdowns & booking follow-ups',
    starters: [
      'Compare Apache RTR 160 4V vs Raider 125 for a daily city commuter.',
      'Draft a persuasive follow-up message for a Jupiter 125 test-drive lead.',
      'Explain how booking advance, RTO, insurance, and finance DO work on a delivery.',
    ],
  },
  {
    id: 'accounts_auditor',
    label: 'Bookkeeping, GST & Audit',
    subtitle: 'Double-entry journals, GST ITC/Output, TVS Current Account & audit checks',
    starters: [
      'Explain the double-entry journal posted when a new TVS vehicle is invoiced with finance.',
      'How do CBIC warranty GST scenarios affect our TVS Current Account credit notes?',
      'What controls prevent unbilled spare parts leakage between store and workshop?',
    ],
  },
];

const MODEL_OPTIONS: { id: AiChatModelId; label: string; desc: string }[] = [
  { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen', desc: 'Balanced 3S reasoning' },
  { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash Lite', desc: 'Low-latency quick replies' },
];

function buildErpContextSnapshot(store: ErpStore): string {
  const { state, currentUser, currentPermissions, activeTenant, exceptions, financials } = store;

  const inStockVehicles = state.vehicles.filter((v) => v.status === 'In Stock').length;
  const bookedVehicles = state.vehicles.filter((v) => v.status === 'Booked').length;
  const activeBookings = state.bookings.filter((b) => b.status === 'Active').length;
  const openJobCards = state.jobCards.filter((j) => j.stage !== 'Billed & Delivered');
  const pendingFqi = openJobCards.filter((j) => j.stage === 'Quality Check').length;
  const readyForBilling = openJobCards.filter((j) => j.stage === 'Ready for Billing').length;
  const openWarrantyClaims = state.warrantyClaims.filter(
    (w) => w.status === 'Submitted' || w.status === 'Partially Approved'
  ).length;
  const lowStockParts = state.spareParts.filter((p) => p.currentQty <= p.reorderLevel);
  const dueReminders = state.serviceReminderDrafts.filter((r) => r.status === 'Draft Ready').length;
  const pendingApprovals = state.approvals.filter((a) => a.status === 'Pending Approval').length;
  const awaitingCustody = state.workflowMovements.filter(
    (m) => m.status === 'Awaiting Acknowledgement'
  ).length;
  const activeCheckIns = state.attendancePunches.filter((p) => p.status === 'Checked In').length;

  const lines: string[] = [
    `Dealership: ${activeTenant.dealershipName} (${activeTenant.dealerCode}, ${activeTenant.city})`,
    `Active User: ${currentUser.fullName} — Role: ${currentUser.role}`,
    `Showroom Stock: ${inStockVehicles} In Stock, ${bookedVehicles} Booked, ${activeBookings} Active Bookings, ${state.quotations.length} Quotations`,
    `Workshop Floor: ${openJobCards.length} Open Job Cards (${pendingFqi} awaiting FQI, ${readyForBilling} Ready for Billing)`,
    `Warranty & Spares: ${openWarrantyClaims} Open Warranty Claims, ${lowStockParts.length} Low-Stock Parts (${lowStockParts
      .slice(0, 4)
      .map((p) => `${p.name}: ${p.currentQty}/${p.reorderLevel}`)
      .join('; ') || 'none'})`,
    `CRM & Staff: ${dueReminders} Service-Due Draft Reminders ready, ${pendingApprovals} Pending Maker-Checker Approvals, ${awaitingCustody} Custody Handoffs awaiting acknowledgement, ${activeCheckIns} Staff currently checked in`,
  ];

  // Respect strict RBAC isolation for financial/margin data
  if (!currentPermissions.hideCostAndMargin && !currentPermissions.financialDataIsolated) {
    lines.push(
      `Financial Summary (INR): Total Revenue ${formatINR(financials.totalRevenue)}, Net Profit ${formatINR(financials.netProfit)}, Cash ${formatINR(financials.cashBalance)}, Bank ${formatINR(financials.bankBalance)}, Net GST Payable ${formatINR(financials.netGstPayable)}, Pending TVS Receivables ${formatINR(financials.pendingTvsReceivables)}, TVS Creditor Balance ${formatINR(financials.tvsCreditorBalance)}`
    );
  } else {
    lines.push(
      'Financial Summary: Restricted by active user role permissions (cost, margin, and P&L hidden).'
    );
  }

  const topExceptions = exceptions.slice(0, 5);
  if (topExceptions.length > 0) {
    lines.push(
      `Top Exceptions (${exceptions.length} total): ${topExceptions
        .map((ex) => `[${ex.severity}] ${ex.title} (${ex.refId})`)
        .join(' | ')}`
    );
  }

  return lines.join('\n');
}

function renderInlineSegments(text: string): React.ReactNode {
  // Safe React node formatting for **bold** and `inline code` without HTML injection
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
      return (
        <code
          key={idx}
          className="font-mono text-[11px] bg-slate-100 text-slate-800 px-1 py-0.5 rounded"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    return <Fragment key={idx}>{token}</Fragment>;
  });
}

function FormattedAssistantText({ text }: { text: string }) {
  const lines = text.split('\n');
  return (
    <div className="space-y-1.5 text-[13px] leading-relaxed text-slate-800 break-words">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={i} className="h-1.5" />;
        }
        if (trimmed.startsWith('### ')) {
          return (
            <div key={i} className="font-semibold text-slate-900 text-xs pt-1">
              {renderInlineSegments(trimmed.slice(4))}
            </div>
          );
        }
        if (trimmed.startsWith('## ')) {
          return (
            <div key={i} className="font-semibold text-slate-900 text-[13px] pt-1">
              {renderInlineSegments(trimmed.slice(3))}
            </div>
          );
        }
        if (/^[-*•]\s+/.test(trimmed)) {
          return (
            <div key={i} className="flex items-start gap-2 pl-1">
              <span className="text-blue-700 font-bold select-none">·</span>
              <span className="flex-1">{renderInlineSegments(trimmed.replace(/^[-*•]\s+/, ''))}</span>
            </div>
          );
        }
        const numberedMatch = trimmed.match(/^(\d+\.)\s+(.*)$/);
        if (numberedMatch) {
          return (
            <div key={i} className="flex items-start gap-2 pl-1">
              <span className="font-mono text-[11px] font-semibold text-slate-500 pt-0.5 select-none">
                {numberedMatch[1]}
              </span>
              <span className="flex-1">{renderInlineSegments(numberedMatch[2])}</span>
            </div>
          );
        }
        return <p key={i}>{renderInlineSegments(line)}</p>;
      })}
    </div>
  );
}

function defaultPersonaForRole(role: string): AiChatPersonaId {
  if (role === 'Service Advisor' || role === 'Service Manager' || role === 'Technician') {
    return 'service_advisor';
  }
  if (role === 'Sales Executive' || role === 'Sales Manager') {
    return 'sales_specialist';
  }
  if (role === 'Accounts Manager' || role === 'Internal Auditor' || role === 'Cashier') {
    return 'accounts_auditor';
  }
  return 'erp_copilot';
}

export function AiCopilotPanel({
  store,
  mode = 'page',
  open = true,
  onClose,
}: AiCopilotPanelProps) {
  const threads = store.state.aiChatThreads;
  const [activeThreadId, setActiveThreadId] = useState<string | null>(() => threads[0]?.id ?? null);
  const [persona, setPersona] = useState<AiChatPersonaId>(() =>
    defaultPersonaForRole(store.currentUser.role)
  );
  const [model, setModel] = useState<AiChatModelId>('gemini-4-hydrogen');
  const [includeContext, setIncludeContext] = useState(true);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [streamingDraft, setStreamingDraft] = useState('');
  const [pendingUserMsg, setPendingUserMsg] = useState<AiChatMessage | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const activeThread: AiChatThread | null = useMemo(
    () => threads.find((t) => t.id === activeThreadId) ?? null,
    [threads, activeThreadId]
  );

  // Sync persona & model when switching threads
  useEffect(() => {
    if (activeThread) {
      setPersona(activeThread.persona);
      setModel(activeThread.model);
    }
  }, [activeThread?.id]);

  // Auto-scroll to newest token
  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeThread?.messages.length, pendingUserMsg?.id, streamingDraft]);

  // Abort in-flight stream on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  if (mode === 'drawer' && !open) return null;

  const activePersonaMeta =
    PERSONA_OPTIONS.find((p) => p.id === persona) ?? PERSONA_OPTIONS[0];

  const displayedMessages: AiChatMessage[] = [
    ...(activeThread?.messages ?? []),
    ...(pendingUserMsg ? [pendingUserMsg] : []),
  ];

  const handleNewThread = () => {
    if (streaming) {
      abortRef.current?.abort();
      setStreaming(false);
    }
    setActiveThreadId(null);
    setPendingUserMsg(null);
    setStreamingDraft('');
    setErrorMsg(null);
    textareaRef.current?.focus();
  };

  const handleDeleteThread = (threadId: string) => {
    store.deleteAiChatThread(threadId);
    if (activeThreadId === threadId) {
      setActiveThreadId(null);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1600);
    } catch {
      // Clipboard blocked in some iframe contexts
    }
  };

  const handleStopStream = () => {
    abortRef.current?.abort();
  };

  const sendMessage = async (overrideText?: string) => {
    const trimmed = (overrideText ?? input).trim();
    if (!trimmed || streaming) return;

    setErrorMsg(null);
    setInput('');

    const nowIso = new Date().toISOString();
    const userMessage: AiChatMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: nowIso,
    };

    const existingMessages = activeThread?.messages ?? [];
    const threadId = activeThread?.id ?? `thr-${Date.now()}`;
    const threadTitle =
      activeThread?.title ||
      (trimmed.length > 52 ? `${trimmed.slice(0, 49)}...` : trimmed);

    setPendingUserMsg(userMessage);
    setStreaming(true);
    setStreamingDraft('');

    const controller = new AbortController();
    abortRef.current = controller;

    let accumulated = '';
    let streamError: string | null = null;

    try {
      const historyPayload = existingMessages.slice(-24).map((m) => ({
        role: m.role,
        text: m.text,
      }));

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          message: trimmed,
          history: historyPayload,
          model,
          persona,
          erpContext: includeContext ? buildErpContextSnapshot(store) : '',
        }),
      });

      if (!res.ok) {
        let serverError = `Request failed (${res.status})`;
        try {
          const data = (await res.json()) as { error?: string };
          if (data?.error) serverError = data.error;
        } catch {
          // non-JSON response
        }
        throw new Error(serverError);
      }

      if (!res.body) {
        throw new Error('Streaming response body unavailable from server.');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const parts = buffer.split('\n\n');
        buffer = parts.pop() ?? '';

        for (const chunk of parts) {
          const lines = chunk.split('\n');
          for (const line of lines) {
            if (!line.startsWith('data: ')) continue;
            const rawJson = line.slice(6).trim();
            if (!rawJson) continue;
            try {
              const payload = JSON.parse(rawJson) as {
                delta?: string;
                done?: boolean;
                error?: string;
              };
              if (payload.error) {
                streamError = payload.error;
              } else if (payload.delta) {
                accumulated += payload.delta;
                setStreamingDraft(accumulated);
              }
            } catch {
              // Ignore malformed partial SSE frames
            }
          }
        }
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        if (!accumulated) {
          setStreaming(false);
          setPendingUserMsg(null);
          setStreamingDraft('');
          return;
        }
      } else {
        streamError =
          err instanceof Error ? err.message : 'Unable to reach Gemini chat backend.';
      }
    } finally {
      abortRef.current = null;
      setStreaming(false);
    }

    if (streamError && !accumulated) {
      setErrorMsg(streamError);
      setPendingUserMsg(null);
      setStreamingDraft('');
      return;
    }

    const assistantMessage: AiChatMessage = {
      id: `msg-m-${Date.now()}`,
      role: 'model',
      text: accumulated.trim(),
      timestamp: new Date().toISOString(),
      model,
    };

    const updatedThread: AiChatThread = {
      id: threadId,
      title: threadTitle,
      persona,
      model,
      updatedAt: new Date().toISOString(),
      messages: [...existingMessages, userMessage, assistantMessage].slice(-30),
    };

    store.saveAiChatThread(updatedThread);
    setActiveThreadId(threadId);
    setPendingUserMsg(null);
    setStreamingDraft('');
    if (streamError) {
      setErrorMsg(streamError);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendMessage();
    }
  };

  const chatCore = (
    <div className="flex flex-col h-full min-h-0 bg-white">
      {/* Control Header */}
      <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 space-y-2.5 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-md bg-slate-900 text-white flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-sm font-semibold text-slate-900 truncate">
                Apex TVS AI Copilot
              </h2>
              <p className="text-[11px] text-slate-500 truncate">{activePersonaMeta.subtitle}</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleNewThread}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              <span>New Chat</span>
            </button>
            {mode === 'drawer' && onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close AI Copilot drawer"
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-200/70"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Persona, Model & Live Context Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Select AI Copilot role persona"
            value={persona}
            onChange={(e) => setPersona(e.target.value as AiChatPersonaId)}
            className="text-xs bg-white border border-slate-200 rounded-md px-2.5 py-1.5 text-slate-800 font-medium focus:outline-none focus:border-blue-600"
          >
            {PERSONA_OPTIONS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Select Gemini model"
            value={model}
            onChange={(e) => setModel(e.target.value as AiChatModelId)}
            className="text-xs bg-white border border-slate-200 rounded-md px-2.5 py-1.5 text-slate-700 focus:outline-none focus:border-blue-600"
          >
            {MODEL_OPTIONS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label} · {m.desc}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 bg-white border border-slate-200 rounded-md px-2.5 py-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeContext}
              onChange={(e) => setIncludeContext(e.target.checked)}
              className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
            />
            <Database className="w-3.5 h-3.5 text-blue-700" />
            <span>Live ERP Context</span>
          </label>

          {mode === 'drawer' && threads.length > 0 && (
            <select
              aria-label="Switch saved conversation thread"
              value={activeThreadId ?? ''}
              onChange={(e) => setActiveThreadId(e.target.value || null)}
              className="text-xs bg-white border border-slate-200 rounded-md px-2 py-1.5 text-slate-700 max-w-[180px] truncate"
            >
              <option value="">New Conversation</option>
              {threads.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Scrollable Conversation Thread */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 bg-slate-50/40">
        {displayedMessages.length === 0 && !streaming && (
          <div className="max-w-xl mx-auto py-8 space-y-5">
            <div className="space-y-1.5">
              <div className="text-xs font-semibold uppercase tracking-wider text-blue-700">
                {activePersonaMeta.label}
              </div>
              <h3 className="font-display text-lg font-semibold text-slate-900">
                Ask about showroom stock, service job cards, GST journals, or exceptions
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Conversations stream live from Gemini with multi-turn memory and sync to your
                dealership workspace. Live context automatically respects{' '}
                <span className="font-medium text-slate-800">{store.currentUser.role}</span> access
                controls.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2">
              {activePersonaMeta.starters.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void sendMessage(prompt)}
                  className="text-left px-3.5 py-2.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-700 hover:border-blue-500 hover:text-slate-900 transition-colors"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        )}

        {displayedMessages.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <div
              key={msg.id}
              className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
            >
              {!isUser && (
                <div className="w-7 h-7 rounded-md bg-slate-900 text-white flex items-center justify-center shrink-0 mt-0.5">
                  <Bot className="w-3.5 h-3.5" />
                </div>
              )}

              <div
                className={`max-w-[85%] rounded-lg px-3.5 py-2.5 ${
                  isUser
                    ? 'bg-blue-700 text-white text-[13px] leading-relaxed'
                    : 'bg-white border border-slate-200 text-slate-800'
                }`}
              >
                {isUser ? (
                  <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                ) : (
                  <FormattedAssistantText text={msg.text} />
                )}

                {!isUser && (
                  <div className="mt-2 pt-1.5 border-t border-slate-100 flex items-center justify-between gap-3 text-[10px] text-slate-400">
                    <span className="font-mono">{msg.model || model}</span>
                    <button
                      type="button"
                      onClick={() => void handleCopy(msg.id, msg.text)}
                      className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-800"
                    >
                      {copiedId === msg.id ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-600" />
                          <span className="text-emerald-700">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>

              {isUser && (
                <div className="w-7 h-7 rounded-md bg-blue-100 text-blue-800 flex items-center justify-center shrink-0 mt-0.5">
                  <User className="w-3.5 h-3.5" />
                </div>
              )}
            </div>
          );
        })}

        {streaming && (
          <div className="flex gap-3 justify-start">
            <div className="w-7 h-7 rounded-md bg-slate-900 text-white flex items-center justify-center shrink-0 mt-0.5">
              <Bot className="w-3.5 h-3.5" />
            </div>
            <div className="max-w-[85%] rounded-lg px-3.5 py-2.5 bg-white border border-blue-200 text-slate-800">
              {streamingDraft ? (
                <FormattedAssistantText text={streamingDraft} />
              ) : (
                <div className="text-xs text-slate-500">Thinking through dealership records...</div>
              )}
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 flex items-start gap-2 text-xs text-red-800">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <div className="flex-1">{errorMsg}</div>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              aria-label="Dismiss error"
              className="text-red-500 hover:text-red-800"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div ref={scrollEndRef} />
      </div>

      {/* Composer */}
      <div className="p-3 border-t border-slate-200 bg-white shrink-0">
        <div className="flex items-end gap-2">
          <textarea
            ref={textareaRef}
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={`Ask ${activePersonaMeta.label}... (Enter to send, Shift+Enter for new line)`}
            disabled={streaming}
            className="flex-1 resize-none rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 disabled:bg-slate-50"
          />
          {streaming ? (
            <button
              type="button"
              onClick={handleStopStream}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-md bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Square className="w-3.5 h-3.5" />
              <span>Stop</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void sendMessage()}
              disabled={!input.trim()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-md bg-blue-700 text-white text-xs font-medium hover:bg-blue-800 disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );

  if (mode === 'drawer') {
    return (
      <div className="fixed inset-0 z-50 flex justify-end no-print">
        <div
          className="fixed inset-0 bg-slate-900/40"
          onClick={onClose}
          aria-hidden="true"
        />
        <aside
          aria-label="Apex TVS AI Copilot Drawer"
          className="relative z-10 w-full max-w-[500px] h-full bg-white shadow-2xl border-l border-slate-200 flex flex-col"
        >
          {chatCore}
        </aside>
      </div>
    );
  }

  // Full Module Page Layout with Saved Threads Sidebar
  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-[270px_1fr] h-[calc(100vh-140px)] min-h-[560px]">
      {/* Saved Conversation Threads Sidebar */}
      <div className="border-b lg:border-b-0 lg:border-r border-slate-200 bg-slate-50 flex flex-col min-h-0">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold text-slate-900">Saved Conversations</div>
            <div className="text-[11px] text-slate-500">
              {threads.length} thread{threads.length === 1 ? '' : 's'} · Synced to workspace
            </div>
          </div>
          <button
            type="button"
            onClick={handleNewThread}
            title="Start a new chat"
            className="p-1.5 rounded-md bg-white border border-slate-200 text-slate-700 hover:bg-slate-100"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1 max-h-[160px] lg:max-h-none">
          {threads.length === 0 ? (
            <div className="px-3 py-6 text-center text-[11px] text-slate-500">
              No saved chats yet. Start a conversation to sync threads across sessions.
            </div>
          ) : (
            threads.map((t) => {
              const isSelected = activeThread?.id === t.id;
              const pLabel =
                PERSONA_OPTIONS.find((p) => p.id === t.persona)?.label ?? 'Copilot';
              return (
                <div
                  key={t.id}
                  className={`group flex items-start justify-between gap-2 px-2.5 py-2 rounded-md border text-left transition-colors ${
                    isSelected
                      ? 'bg-white border-blue-600 text-slate-900'
                      : 'border-transparent hover:bg-white hover:border-slate-200 text-slate-700'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveThreadId(t.id)}
                    className="flex-1 min-w-0 text-left"
                  >
                    <div className="text-xs font-medium truncate">{t.title}</div>
                    <div className="text-[10px] text-slate-500 truncate mt-0.5">
                      {pLabel} · {t.messages.length} msgs
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteThread(t.id)}
                    aria-label={`Delete thread ${t.title}`}
                    className="p-1 text-slate-400 hover:text-red-600 opacity-70 group-hover:opacity-100 shrink-0"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Main Chat Pane */}
      <div className="min-h-0 h-full">{chatCore}</div>
    </div>
  );
}
