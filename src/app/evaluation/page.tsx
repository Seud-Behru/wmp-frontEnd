'use client';

import Link from 'next/link';
import { ForbiddenState } from '@/components/feedback/ForbiddenState';
import { AppShell } from '@/components/layout/AppShell';
import { hasScopedPermission } from '@/lib/auth/permissions';
import { useAuthSession } from '@/lib/auth/tokenStore';

export default function EvaluationScoringGridPage() {
  const permissions = useAuthSession((s) => s.permissions);
  const canView =
    !permissions ||
    hasScopedPermission(permissions, 'evaluations', 'read', 'DEPARTMENT') ||
    hasScopedPermission(permissions, 'evaluations', 'create', 'TEAM');

  if (permissions && !canView) {
    return (
      <AppShell breadcrumb={['Evaluation & Scoring']}>
        <ForbiddenState
          title="Confidential Evaluation Access Restricted (BR-07 / AT-07)"
          description="Evaluation scores, ratings, and supervisor remarks are visible only to authorized managers and evaluators. Peers never see evaluation data."
        />
      </AppShell>
    );
  }

  return (
    <AppShell breadcrumb={['Evaluation & Scoring']}>
      <section role="status" className="rounded-md border border-border bg-surface p-6">
        <h1 className="font-headline text-headline-sm text-on-surface">
          Evaluation scoring is not available yet
        </h1>
        <p className="mt-2 text-body-md text-text-secondary">
          The connected backend does not currently provide evaluation-scoring endpoints, so scoring data
          cannot be loaded or saved here.
        </p>
        <Link
          href="/work-logs"
          className="mt-4 inline-block font-label text-label-md text-primary hover:underline"
        >
          Go to work logs
        </Link>
      </section>
    </AppShell>
  );
}
