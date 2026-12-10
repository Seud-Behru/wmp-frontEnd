'use client';

import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { useFeedbackStore, type ToastKind } from '@/lib/feedback/feedbackStore';

const KIND_STYLES: Record<ToastKind, string> = {
  success: 'border-success bg-success-tint text-on-success-tint',
  error: 'border-danger bg-danger-tint text-on-danger-tint',
  warning: 'border-warning bg-warning-tint text-on-warning-tint',
  info: 'border-border-strong bg-surface text-on-surface',
};

function ToastIcon({ kind }: { kind: ToastKind }) {
  if (kind === 'success') return <CheckCircle2 className="w-4 h-4 shrink-0" />;
  if (kind === 'error') return <AlertCircle className="w-4 h-4 shrink-0" />;
  if (kind === 'warning') return <AlertTriangle className="w-4 h-4 shrink-0" />;
  return <Info className="w-4 h-4 text-primary shrink-0" />;
}

export function ToastHost() {
  const toasts = useFeedbackStore((s) => s.toasts);
  const dismissToast = useFeedbackStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed top-16 right-4 z-50 flex flex-col gap-2 w-[calc(100%-2rem)] max-w-sm"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          role={t.kind === 'error' ? 'alert' : 'status'}
          className={`rounded-md border px-3.5 py-2.5 shadow-md flex items-start justify-between gap-2.5 ${KIND_STYLES[t.kind]}`}
        >
          <div className="flex items-start gap-2 min-w-0">
            <ToastIcon kind={t.kind} />
            <div className="min-w-0">
              <div className="font-label text-label-md">{t.title}</div>
              {t.description && (
                <div className="font-body text-body-sm opacity-90 mt-0.5">{t.description}</div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => dismissToast(t.id)}
            aria-label="Dismiss notification"
            className="p-0.5 rounded hover:bg-on-surface/10 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
