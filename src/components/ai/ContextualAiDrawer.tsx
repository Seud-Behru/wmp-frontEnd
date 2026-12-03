'use client';

import { Check, Send, ShieldAlert, Sparkles, ThumbsDown, ThumbsUp, X } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useCurrentUser } from '@/components/hooks/useCurrentUser';
import { useWmpStore } from '@/lib/store/wmpStore';

export function ContextualAiDrawer() {
  const open = useWmpStore((s) => s.aiDrawerOpen);
  const setOpen = useWmpStore((s) => s.setAiDrawerOpen);
  const context = useWmpStore((s) => s.activeAiContext);
  const featureFlags = useWmpStore((s) => s.featureFlags);
  const conversations = useWmpStore((s) => s.aiConversations);
  const projects = useWmpStore((s) => s.projects);
  const sendAiMessage = useWmpStore((s) => s.sendAiMessage);
  const confirmAiProposal = useWmpStore((s) => s.confirmAiProposal);
  const rejectAiProposal = useWmpStore((s) => s.rejectAiProposal);
  const rateAiMessage = useWmpStore((s) => s.rateAiMessage);
  const { user } = useCurrentUser();

  const [prompt, setPrompt] = useState('');
  const convId = conversations[0]?.id ?? 'conv-weekly';
  const activeConv = conversations.find((c) => c.id === convId) ?? conversations[0];
  const ctxProject = context?.projectId ? projects.find((p) => p.id === context.projectId) : undefined;

  // AT-21 & FR-AI-24: Hide AI features if disabled or opted out
  if (!open || !featureFlags.aiAssistantEnabled || user.aiOptOut) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    sendAiMessage(convId, prompt.trim(), context ?? undefined);
    setPrompt('');
  };

  return (
    <div className="fixed inset-0 z-50 bg-on-background/20 flex justify-end" onClick={() => setOpen(false)}>
      <aside
        aria-label="Contextual AI Assistant"
        className="w-full max-w-[440px] bg-surface border-l border-border h-full flex flex-col shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-14 px-4 border-b border-border flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-7 h-7 rounded bg-primary-tint text-on-primary-tint flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="font-title text-title-sm text-on-surface truncate">WMP AI Assistant</div>
              <div className="font-label text-label-sm text-text-secondary truncate">
                {ctxProject ? `Context: ${ctxProject.key} · ${ctxProject.name}` : 'Permission-aware workspace assistant'}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <Link
              href="/ai"
              onClick={() => setOpen(false)}
              className="px-2 py-1 rounded border border-border text-label-sm text-primary hover:bg-surface-subtle"
            >
              Full view
            </Link>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close AI assistant"
              className="p-1.5 rounded text-text-muted hover:bg-surface-subtle"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {ctxProject?.noExternalAi && (
          <div className="px-4 py-2 bg-warning-tint border-b border-warning text-on-warning-tint font-label text-label-sm flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>Project flagged &ldquo;No External AI&rdquo; (FR-AI-19) — local/stubbed context only.</span>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3 bg-background">
          {activeConv?.messages.map((m) => (
            <div key={m.id} className={m.role === 'user' ? 'flex justify-end' : 'flex flex-col gap-2'}>
              {m.role === 'user' ? (
                <div className="max-w-[85%] bg-primary text-on-primary rounded-lg px-3.5 py-2 font-body text-body-sm">
                  {m.content}
                </div>
              ) : (
                <div className="bg-surface border border-border rounded-lg p-3.5 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded bg-surface-subtle border border-border font-label text-label-sm text-text-secondary">
                      AI-generated · {user.role} scope
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => rateAiMessage(convId, m.id, 'up')}
                        aria-label="Helpful"
                        className={`p-1 rounded ${m.feedback === 'up' ? 'bg-success-tint text-success' : 'text-text-muted hover:bg-surface-subtle'}`}
                      >
                        <ThumbsUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => rateAiMessage(convId, m.id, 'down')}
                        aria-label="Not helpful"
                        className={`p-1 rounded ${m.feedback === 'down' ? 'bg-danger-tint text-danger' : 'text-text-muted hover:bg-surface-subtle'}`}
                      >
                        <ThumbsDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="font-body text-body-sm text-on-surface leading-relaxed">{m.content}</p>

                  {m.sources && m.sources.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-border">
                      <span className="font-label text-label-sm text-text-muted">Sources:</span>
                      {m.sources.map((s) => (
                        <Link
                          key={s.id}
                          href={`/tasks/${s.id}`}
                          onClick={() => setOpen(false)}
                          className="px-1.5 py-0.5 rounded bg-primary-tint text-on-primary-tint font-mono text-mono-sm hover:underline"
                        >
                          {s.key}
                        </Link>
                      ))}
                    </div>
                  )}

                  {m.proposals?.map((p) => (
                    <div key={p.id} className="rounded-md border border-border-strong bg-surface-subtle p-2.5 flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-title text-title-sm text-on-surface">{p.title}</span>
                        <span className="font-label text-label-sm text-text-secondary">{p.status}</span>
                      </div>
                      <pre className="text-xs font-mono text-text-secondary whitespace-pre-wrap bg-surface p-2 rounded border border-border">
                        {JSON.stringify(p.preview, null, 2)}
                      </pre>
                      {p.status === 'PENDING' && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => confirmAiProposal(convId, p.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-sm"
                          >
                            <Check className="w-3.5 h-3.5" /> Confirm change
                          </button>
                          <button
                            type="button"
                            onClick={() => rejectAiProposal(convId, p.id)}
                            className="px-2.5 py-1 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-sm text-on-surface"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="p-3 border-t border-border bg-surface flex items-center gap-2 shrink-0">
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Ask about blockers, summarize, or draft a task..."
            className="flex-1 h-9 px-3 rounded border border-border-strong bg-background font-body text-body-sm focus:border-primary focus:ring-1 focus:ring-primary"
          />
          <button
            type="submit"
            className="h-9 px-3 rounded bg-primary text-on-primary hover:bg-primary-hover inline-flex items-center justify-center shrink-0"
            aria-label="Send prompt"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </aside>
    </div>
  );
}
