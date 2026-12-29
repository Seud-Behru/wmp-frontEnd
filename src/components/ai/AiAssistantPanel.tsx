'use client';

import { useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Loader2,
  MessageSquare,
  RotateCcw,
  Send,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { AiProposalCard } from '@/components/ai/AiProposalCard';
import { SafeMarkdown } from '@/components/ai/SafeMarkdown';
import { useAiStatus } from '@/components/hooks/useAiStatus';
import {
  AI_CHAT_TIMEOUT_MS,
  aiApi,
  type AiProposal,
  type AiSourceRef,
} from '@/lib/api/ai';
import { ApiClientError } from '@/lib/api/client';
import { queryKeys } from '@/lib/api/queryKeys';
import { useAuthSession } from '@/lib/auth/tokenStore';
import { useFeedbackStore } from '@/lib/feedback/feedbackStore';

const MAX_MESSAGE_LENGTH = 2000;
const COLD_START_DELAY_MS = 3000;

interface ChatMessage {
  id: string;
  requestId?: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: AiSourceRef[];
  proposals?: AiProposal[];
  mock?: boolean;
  feedback?: 'up' | 'down' | null;
  feedbackPending?: boolean;
}

interface ChatErrorState {
  kind: 'timeout' | 'rate_limit' | 'server' | 'cancelled';
  message: string;
  retryPrompt?: string;
}

function resolveSourceHref(source: AiSourceRef): string {
  const encoded = encodeURIComponent(source.key);
  if (source.type.toLowerCase() === 'project') {
    return `/projects/${encoded}`;
  }
  return `/tasks/${encoded}`;
}

export function AiAssistantPanel({
  aiContext,
}: {
  aiContext?: { projectId?: string; taskId?: string };
}) {
  const pathname = usePathname() ?? '';
  const queryClient = useQueryClient();
  const authUserId = useAuthSession((s) => s.user?.id ?? null);
  const accessToken = useAuthSession((s) => s.accessToken);
  const pushToast = useFeedbackStore((s) => s.pushToast);
  const globalSlowCount = useFeedbackStore((s) => s.slowRequestCount);
  const { enabled, isMock } = useAiStatus();

  const [forbiddenHidden, setForbiddenHidden] = useState(false);
  const [open, setOpen] = useState(false);
  // In-memory only: NEVER persisted to localStorage, sessionStorage, IndexedDB, URLs, or logs.
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isPending, setIsPending] = useState(false);
  const [showWakeup, setShowWakeup] = useState(false);
  const [chatError, setChatError] = useState<ChatErrorState | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [dismissedProjectId, setDismissedProjectId] = useState<string | null>(null);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const msgSeqRef = useRef(0);
  const prevUserIdRef = useRef<string | null>(authUserId);
  const wasOpenRef = useRef(false);

  // Clear in-memory chat history on logout or user change.
  useEffect(() => {
    const userChanged = prevUserIdRef.current !== authUserId;
    if (!accessToken || userChanged) {
      abortRef.current?.abort();
      abortRef.current = null;
      setMessages([]);
      setInput('');
      setChatError(null);
      setIsPending(false);
      setShowWakeup(false);
      setOpen(false);
      setAnnouncement('');
      setDismissedProjectId(null);
      if (userChanged) {
        setForbiddenHidden(false);
      }
    }
    prevUserIdRef.current = authUserId;
  }, [accessToken, authUserId]);

  // Cancel any in-flight request on unmount.
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  // Derive project context from explicit prop or active route (/projects/[id] or cached /tasks/[id]).
  const detectedContext = useMemo(() => {
    let projectId = aiContext?.projectId ?? null;
    if (!projectId) {
      const projMatch = /^\/projects\/([^/]+)/.exec(pathname);
      if (projMatch) {
        projectId = decodeURIComponent(projMatch[1]);
      } else {
        const taskMatch = /^\/tasks\/([^/]+)/.exec(pathname);
        if (taskMatch) {
          const cachedTask = queryClient.getQueryData<{ projectId?: string; projectKey?: string }>(
            queryKeys.task(decodeURIComponent(taskMatch[1]))
          );
          if (cachedTask?.projectId) {
            projectId = cachedTask.projectId;
          }
        }
      }
    }
    if (!projectId) return null;
    const cachedProject = queryClient.getQueryData<{ name?: string; key?: string }>(
      queryKeys.project(projectId)
    );
    return {
      projectId,
      label: cachedProject?.name || cachedProject?.key || projectId,
    };
  }, [aiContext?.projectId, pathname, queryClient]);

  // Reset chip dismissal when navigating to a different project.
  const activeContext =
    detectedContext && detectedContext.projectId !== dismissedProjectId ? detectedContext : null;

  // Focus management: into panel on open, back to trigger on close.
  useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
      textareaRef.current?.focus();
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      triggerRef.current?.focus();
    }
  }, [open]);

  // Esc closes the panel.
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open]);

  // Scroll to bottom when messages or pending status change.
  useEffect(() => {
    if (open) {
      messagesEndRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' });
    }
  }, [messages.length, isPending, open]);

  // Show "Waking up the server..." after 3s wait (also mirrors global ColdStartNotice).
  useEffect(() => {
    if (!isPending) {
      setShowWakeup(false);
      return;
    }
    const timer = setTimeout(() => setShowWakeup(true), COLD_START_DELAY_MS);
    return () => clearTimeout(timer);
  }, [isPending]);

  const sendMessage = useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim().slice(0, MAX_MESSAGE_LENGTH);
      if (!trimmed || isPending) return;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const userMsgId = `ai-u-${++msgSeqRef.current}`;
      setMessages((prev) => [...prev, { id: userMsgId, role: 'user', content: trimmed }]);
      setInput('');
      setChatError(null);
      setIsPending(true);
      setAnnouncement('AI is thinking...');

      try {
        const res = await aiApi.chat(
          {
            message: trimmed,
            context: activeContext ? { projectId: activeContext.projectId } : undefined,
          },
          { signal: controller.signal, timeoutMs: AI_CHAT_TIMEOUT_MS }
        );
        const assistantMsgId = `ai-a-${++msgSeqRef.current}`;
        setMessages((prev) => [
          ...prev,
          {
            id: assistantMsgId,
            requestId: res.requestId,
            role: 'assistant',
            content: res.answer,
            sources: res.sources ?? [],
            proposals: res.proposals ?? [],
            mock: Boolean(res.mock ?? isMock),
            feedback: null,
          },
        ]);
        setAnnouncement('New AI-generated answer received.');
      } catch (err) {
        if (err instanceof ApiClientError) {
          if (err.code === 'CANCELLED') {
            setChatError({ kind: 'cancelled', message: 'Request cancelled.' });
            setAnnouncement('Request cancelled.');
            return;
          }
          if (err.status === 403) {
            setForbiddenHidden(true);
            setOpen(false);
            setMessages([]);
            queryClient.setQueryData(queryKeys.aiStatus(authUserId), { enabled: false });
            pushToast({
              kind: 'error',
              title: 'You cannot use the AI assistant.',
            });
            return;
          }
          if (err.status === 429) {
            setChatError({
              kind: 'rate_limit',
              message: 'Usage limit reached, try later.',
            });
            setAnnouncement('Usage limit reached, try later.');
            return;
          }
          if (err.code === 'TIMEOUT') {
            setChatError({
              kind: 'timeout',
              message: 'The assistant took too long. Try again.',
              retryPrompt: trimmed,
            });
            setAnnouncement('The assistant took too long. Try again.');
            return;
          }
        }
        const serverMessage =
          err instanceof ApiClientError && err.title
            ? err.title
            : 'Something went wrong reaching the assistant. Please try again.';
        setChatError({
          kind: 'server',
          message: serverMessage,
          retryPrompt: trimmed,
        });
        setAnnouncement('Failed to get an answer from the assistant.');
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        setIsPending(false);
      }
    },
    [activeContext, authUserId, isMock, isPending, pushToast, queryClient]
  );

  const handleCancel = () => {
    abortRef.current?.abort();
  };

  const handleFeedback = async (msg: ChatMessage, rating: 'up' | 'down') => {
    if (msg.feedback || msg.feedbackPending || !msg.requestId) return;
    setMessages((prev) =>
      prev.map((m) => (m.id === msg.id ? { ...m, feedbackPending: true } : m))
    );
    try {
      await aiApi.sendFeedback({
        requestId: msg.requestId,
        rating: rating === 'up' ? 1 : -1,
      });
      setMessages((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, feedback: rating, feedbackPending: false } : m))
      );
      setAnnouncement(rating === 'up' ? 'Marked helpful.' : 'Marked not helpful.');
    } catch {
      setMessages((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, feedbackPending: false } : m))
      );
      pushToast({ kind: 'error', title: 'Could not save feedback.' });
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendMessage(input);
    }
  };

  // SRS 10.3: render NOTHING AI-related when disabled, forbidden, or 404.
  if (!enabled || forbiddenHidden) {
    return null;
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="Open AI assistant"
        title="AI Assistant"
        className="fixed bottom-20 md:bottom-6 right-4 md:right-6 z-40 w-12 h-12 rounded-full bg-primary text-on-primary hover:bg-primary-hover shadow-lg inline-flex items-center justify-center transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      >
        <span className="relative inline-flex items-center justify-center">
          <MessageSquare className="w-5 h-5" aria-hidden="true" />
          <Sparkles className="w-2.5 h-2.5 absolute -top-1.5 -right-2 text-on-primary" aria-hidden="true" />
        </span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-on-background/30"
          onClick={() => setOpen(false)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label="AI Assistant"
            onClick={(e) => e.stopPropagation()}
            className="w-full h-full sm:w-[420px] sm:max-w-[100vw] bg-surface sm:border-l border-border shadow-2xl flex flex-col"
          >
            <header className="px-4 py-3 border-b border-border flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                <h2 className="font-title text-title-md text-on-surface truncate">AI Assistant</h2>
                {isMock && (
                  <span className="px-1.5 py-0.5 rounded bg-warning-tint text-on-warning-tint font-mono text-[10px] font-semibold">
                    MOCK
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close AI assistant"
                className="p-1.5 rounded text-text-muted hover:bg-surface-subtle hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </header>

            {activeContext && (
              <div className="px-4 py-2 border-b border-border bg-surface-subtle flex items-center gap-2 shrink-0">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface border border-border-strong font-label text-label-sm text-on-surface max-w-full">
                  <span className="truncate">Context: {activeContext.label}</span>
                  <button
                    type="button"
                    onClick={() => setDismissedProjectId(activeContext.projectId)}
                    aria-label="Remove project context"
                    className="p-0.5 rounded-full text-text-muted hover:text-on-surface hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                </span>
              </div>
            )}

            <div aria-live="polite" className="sr-only">
              {announcement}
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {messages.length === 0 && !isPending && !chatError && (
                <p className="font-body text-body-sm text-text-secondary">
                  Ask about tasks, project progress, or drafts. Conversations stay in memory only and
                  clear when you sign out.
                </p>
              )}

              {messages.map((msg) => (
                <article
                  key={msg.id}
                  className={
                    msg.role === 'user'
                      ? 'ml-8 rounded-md bg-primary-tint/50 border border-primary/20 px-3 py-2 text-body-sm text-on-surface whitespace-pre-wrap break-words'
                      : 'mr-2 rounded-md bg-surface border border-border px-3 py-2.5 space-y-2'
                  }
                >
                  {msg.role === 'assistant' && (
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-surface-subtle border border-border font-label text-[11px] text-text-secondary">
                        <Sparkles className="w-3 h-3 text-primary" aria-hidden="true" />
                        AI-generated
                      </span>
                      {msg.mock && (
                        <span className="px-1.5 py-0.5 rounded bg-warning-tint text-on-warning-tint font-mono text-[10px]">
                          Mock response
                        </span>
                      )}
                    </div>
                  )}

                  {msg.role === 'user' ? (
                    msg.content
                  ) : (
                    <SafeMarkdown content={msg.content} />
                  )}

                  {msg.role === 'assistant' && msg.proposals && msg.proposals.length > 0 && (
                    <div className="space-y-2 pt-1">
                      {msg.proposals.map((prop) => (
                        <AiProposalCard
                          key={prop.proposalId}
                          proposal={prop}
                          onAnnounce={(text) => setAnnouncement(text)}
                        />
                      ))}
                    </div>
                  )}

                  {msg.role === 'assistant' && msg.sources && msg.sources.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="font-label text-[11px] text-text-muted">Sources:</span>
                      {msg.sources.map((src, idx) => (
                        <Link
                          key={`${msg.id}-src-${src.type}-${src.key}-${idx}`}
                          href={resolveSourceHref(src)}
                          onClick={() => setOpen(false)}
                          className="inline-flex items-center px-2 py-0.5 rounded border border-border-strong bg-surface-subtle hover:bg-primary-tint/40 font-mono text-[11px] text-primary"
                        >
                          {src.key}
                        </Link>
                      ))}
                    </div>
                  )}

                  {msg.role === 'assistant' && (
                    <div className="flex items-center gap-1.5 pt-1 border-t border-border/60">
                      <button
                        type="button"
                        disabled={Boolean(msg.feedback) || Boolean(msg.feedbackPending) || !msg.requestId}
                        aria-pressed={msg.feedback === 'up'}
                        aria-label="Helpful"
                        onClick={() => void handleFeedback(msg, 'up')}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded border font-label text-[11px] disabled:opacity-60 ${
                          msg.feedback === 'up'
                            ? 'border-primary bg-primary-tint text-on-primary-tint'
                            : 'border-border bg-surface text-text-secondary hover:text-on-surface'
                        }`}
                      >
                        <ThumbsUp className="w-3 h-3" aria-hidden="true" />
                        <span>Helpful</span>
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(msg.feedback) || Boolean(msg.feedbackPending) || !msg.requestId}
                        aria-pressed={msg.feedback === 'down'}
                        aria-label="Not helpful"
                        onClick={() => void handleFeedback(msg, 'down')}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded border font-label text-[11px] disabled:opacity-60 ${
                          msg.feedback === 'down'
                            ? 'border-danger bg-danger-tint text-on-danger-tint'
                            : 'border-border bg-surface text-text-secondary hover:text-on-surface'
                        }`}
                      >
                        <ThumbsDown className="w-3 h-3" aria-hidden="true" />
                        <span>Not helpful</span>
                      </button>
                    </div>
                  )}
                </article>
              ))}

              {isPending && (
                <div
                  role="status"
                  className="rounded-md border border-border bg-surface-subtle p-3 flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 font-label text-label-sm text-on-surface">
                      <Loader2 className="w-4 h-4 text-primary animate-spin shrink-0" aria-hidden="true" />
                      AI is thinking...
                    </span>
                    <button
                      type="button"
                      onClick={handleCancel}
                      className="px-2.5 py-1 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-sm text-on-surface"
                    >
                      Cancel
                    </button>
                  </div>
                  {(showWakeup || globalSlowCount > 0) && (
                    <p className="font-body text-label-sm text-text-secondary">
                      Waking up the server...
                    </p>
                  )}
                </div>
              )}

              {chatError && (
                <div
                  role="alert"
                  className={`rounded-md border p-3 flex flex-wrap items-center justify-between gap-2 text-body-sm ${
                    chatError.kind === 'cancelled'
                      ? 'border-border bg-surface-subtle text-text-secondary'
                      : 'border-danger bg-danger-tint text-on-danger-tint'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{chatError.message}</span>
                  </span>
                  {chatError.retryPrompt && (
                    <button
                      type="button"
                      onClick={() => void sendMessage(chatError.retryPrompt!)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-current bg-surface text-on-surface font-label text-label-sm hover:bg-surface-subtle"
                    >
                      <RotateCcw className="w-3 h-3" aria-hidden="true" />
                      Retry
                    </button>
                  )}
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage(input);
              }}
              className="p-3 border-t border-border bg-surface shrink-0 space-y-2"
            >
              <label htmlFor="ai-chat-input" className="sr-only">
                Message AI Assistant
              </label>
              <textarea
                id="ai-chat-input"
                ref={textareaRef}
                value={input}
                onChange={(e) => setInput(e.target.value.slice(0, MAX_MESSAGE_LENGTH))}
                onKeyDown={handleKeyDown}
                disabled={isPending}
                maxLength={MAX_MESSAGE_LENGTH}
                rows={2}
                placeholder="Ask the assistant... (Enter to send, Shift+Enter for new line)"
                className="w-full resize-none rounded border border-border-strong bg-surface px-3 py-2 text-body-sm text-on-surface placeholder:text-text-muted disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              />
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-text-muted tabular-nums">
                  {input.length}/{MAX_MESSAGE_LENGTH}
                </span>
                <button
                  type="submit"
                  disabled={isPending || !input.trim()}
                  className="h-9 px-3.5 rounded bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-50 inline-flex items-center gap-1.5 font-label text-label-md"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Send</span>
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
