'use client';

import { Loader2 } from 'lucide-react';
import { useFeedbackStore } from '@/lib/feedback/feedbackStore';

export function ColdStartNotice() {
  const slowCount = useFeedbackStore((s) => s.slowRequestCount);
  if (slowCount <= 0) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 md:bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-surface border border-border-strong shadow-md flex items-center gap-2 font-label text-label-md text-on-surface"
    >
      <Loader2 className="w-4 h-4 text-primary animate-spin shrink-0" />
      <span>Waking up the server...</span>
    </div>
  );
}
