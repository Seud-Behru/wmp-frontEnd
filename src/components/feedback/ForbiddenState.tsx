'use client';

import { ShieldAlert } from 'lucide-react';
import Link from 'next/link';

export function ForbiddenState({
  title = 'Access Forbidden',
  description = 'You do not have permission to view or perform actions on this page.',
  backHref = '/',
  backLabel = 'Back to Dashboard',
}: {
  title?: string;
  description?: string;
  backHref?: string;
  backLabel?: string;
}) {
  return (
    <div
      role="region"
      aria-labelledby="forbidden-heading"
      className="bg-surface border border-border rounded-md p-8 text-center flex flex-col items-center gap-3 max-w-lg mx-auto my-8"
    >
      <div className="w-11 h-11 rounded-full bg-danger-tint text-danger flex items-center justify-center">
        <ShieldAlert className="w-5 h-5" aria-hidden="true" />
      </div>
      <span className="font-mono text-mono-sm px-2.5 py-0.5 rounded bg-danger-tint text-on-danger-tint">
        403
      </span>
      <h1 id="forbidden-heading" className="font-headline text-headline-md text-on-surface">
        {title}
      </h1>
      <p className="font-body text-body-sm text-text-secondary max-w-md">{description}</p>
      <Link
        href={backHref}
        className="mt-1 h-9 px-4 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md inline-flex items-center"
      >
        {backLabel}
      </Link>
    </div>
  );
}
