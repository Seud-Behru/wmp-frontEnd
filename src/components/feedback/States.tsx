'use client';

import { Loader2 } from 'lucide-react';
import type { ReactNode } from 'react';

export function LoadingState({ message = 'Loading...' }: { message?: string }) {
  return (
    <div className="bg-surface border border-border rounded-md p-8 flex flex-col items-center justify-center gap-2 text-center">
      <Loader2 className="w-6 h-6 text-primary animate-spin" />
      <p className="font-body text-body-sm text-text-secondary">{message}</p>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="bg-surface border border-border rounded-md p-8 text-center flex flex-col items-center gap-2">
      <h2 className="font-title text-title-md text-on-surface">{title}</h2>
      <p className="font-body text-body-sm text-text-secondary max-w-md">{description}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
