'use client';

import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Info } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { AppShell } from '@/components/layout/AppShell';
import { PenaltyStatusBadge } from '@/components/ui/Badges';
import { ApiClientError } from '@/lib/api/client';
import { penaltiesApi } from '@/lib/api/penalties';
import { queryKeys } from '@/lib/api/queryKeys';
import { formatTimestampAddis } from '@/lib/utils/dates';

export default function MyPenaltiesPage() {
  const [page, setPage] = useState(1);

  const query = useQuery({
    queryKey: queryKeys.myPenalties({ page, pageSize: 20 }),
    queryFn: () => penaltiesApi.listMine({ page, pageSize: 20 }),
    retry: false,
  });

  const isVisibilityRestricted =
    query.isError && query.error instanceof ApiClientError && query.error.status === 403;

  const items = query.data?.items ?? [];
  const total = query.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / 20));
  const visibility = query.data?.visibility;

  return (
    <AppShell breadcrumb={['My Penalties']}>
      <div>
        <h1 className="font-headline text-headline-lg text-on-surface">My Penalties</h1>
        <p className="font-body text-body-sm text-text-secondary mt-0.5">
          View late-submission adjustments on your tasks, status updates, and any written waive reasons.
        </p>
      </div>

      {/* Plain-language explanation */}
      <section className="bg-surface border border-border rounded-md p-gutter-md flex items-start gap-3">
        <Info className="w-5 h-5 text-primary shrink-0 mt-0.5" aria-hidden="true" />
        <div className="font-body text-body-sm text-text-secondary leading-relaxed">
          <strong className="text-on-surface block mb-0.5">How late-submission penalties are calculated</strong>
          A penalty is only proposed when a task assigned to you is completed after its due date (evaluated in{' '}
          <span className="font-mono text-on-surface">Africa/Addis_Ababa</span> time) and beyond your active
          policy&apos;s grace hours. Depending on the active organization, program, team, or project policy, the
          adjustment is calculated as a flat deduction, a per-day rate multiplied by days late, or a percentage—capped
          at any configured maximum penalty. Proposed items remain provisional until an evaluator either applies or waives
          them.
        </div>
      </section>

      {query.isLoading ? (
        <LoadingState message="Loading your penalties..." />
      ) : isVisibilityRestricted ? (
        <EmptyState
          title="Penalty details are hidden by policy"
          description="Your organization's current evaluation visibility policy does not expose individual penalty records to members."
        />
      ) : query.isError ? (
        <EmptyState
          title="Could not load penalties"
          description={
            query.error instanceof ApiClientError
              ? query.error.title
              : 'Please try again in a moment.'
          }
          action={
            <button
              type="button"
              onClick={() => query.refetch()}
              className="h-9 px-4 rounded bg-primary text-on-primary font-label text-label-md"
            >
              Try again
            </button>
          }
        />
      ) : items.length === 0 ? (
        <EmptyState
          title="No penalties on record"
          description={
            visibility
              ? `No late-submission penalties are visible for your account under current policy (${visibility}).`
              : 'You have no late-submission penalties recorded.'
          }
        />
      ) : (
        <section className="bg-surface border border-border rounded-md overflow-x-auto">
          <table className="w-full min-w-[720px] text-left border-collapse">
            <thead className="bg-surface-subtle border-b border-border">
              <tr>
                <th className="px-4 py-2.5 font-label text-label-sm text-text-secondary uppercase">Task</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Days Late</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Amount</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Status</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Notes / Reason</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Recorded</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-body-sm">
              {items.map((p) => (
                <tr key={p.id} className="hover:bg-surface-subtle/50">
                  <td className="px-4 py-3">
                    {p.taskId ? (
                      <Link href={`/tasks/${p.taskId}`} className="font-mono text-mono-sm text-primary hover:underline mr-1.5">
                        {p.taskKey || 'TASK'}
                      </Link>
                    ) : (
                      <span className="font-mono text-mono-sm text-text-secondary mr-1.5">{p.taskKey || 'TASK'}</span>
                    )}
                    <span className="font-title text-title-sm text-on-surface">{p.taskTitle || 'Untitled task'}</span>
                  </td>
                  <td className="px-3 py-3 font-mono text-mono-sm tabular-nums">{p.daysLate ?? 0}d</td>
                  <td className="px-3 py-3 font-mono text-mono-sm tabular-nums">
                    {p.amount !== undefined ? p.amount : '—'}
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <PenaltyStatusBadge status={p.status} />
                      {p.isProvisional && (
                        <span className="font-label text-label-sm text-text-muted">(Provisional)</span>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-3 text-text-secondary max-w-xs">
                    {p.waiveReason ? (
                      <span className="block text-on-surface">Waived: {p.waiveReason}</span>
                    ) : p.exemptionReason ? (
                      <span className="block">Exemption: {p.exemptionReason}</span>
                    ) : (
                      <span className="text-text-muted">—</span>
                    )}
                  </td>
                  <td className="px-3 py-3 font-mono text-label-sm text-text-secondary tabular-nums whitespace-nowrap">
                    {formatTimestampAddis(p.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {total > 20 && (
            <div className="px-4 py-3 border-t border-border flex items-center justify-between text-label-sm text-text-secondary">
              <span className="tabular-nums">
                Page {page} of {totalPages} ({total} total)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((x) => Math.max(1, x - 1))}
                  className="h-8 px-2.5 rounded border border-border-strong bg-surface disabled:opacity-50 inline-flex items-center gap-1"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> Prev
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((x) => Math.min(totalPages, x + 1))}
                  className="h-8 px-2.5 rounded border border-border-strong bg-surface disabled:opacity-50 inline-flex items-center gap-1"
                >
                  Next <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </section>
      )}
    </AppShell>
  );
}
