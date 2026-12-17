'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, ClipboardCheck, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { ForbiddenState } from '@/components/feedback/ForbiddenState';
import { AppShell } from '@/components/layout/AppShell';
import { WorkLogApprovalBadge } from '@/components/ui/Badges';
import { ApiClientError } from '@/lib/api/client';
import { queryKeys } from '@/lib/api/queryKeys';
import { type ApiWorkLog, worklogsApi } from '@/lib/api/worklogs';
import { canReviewWorkLogs } from '@/lib/auth/permissions';
import { useAuthSession } from '@/lib/auth/tokenStore';
import { useFeedbackStore } from '@/lib/feedback/feedbackStore';
import { formatCalendarDate, formatTimestampAddis } from '@/lib/utils/dates';

export default function WorkLogReviewPage() {
  const queryClient = useQueryClient();
  const permissions = useAuthSession((s) => s.permissions);
  const pushToast = useFeedbackStore((s) => s.pushToast);

  const canReview = canReviewWorkLogs(permissions);

  const [statusFilter, setStatusFilter] = useState<'PENDING_REVIEW' | 'APPROVED' | 'REJECTED'>('PENDING_REVIEW');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);

  const [approveTarget, setApproveTarget] = useState<ApiWorkLog | null>(null);
  const [approveNote, setApproveNote] = useState('');

  const [rejectTarget, setRejectTarget] = useState<ApiWorkLog | null>(null);
  const [rejectNote, setRejectNote] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);

  const queueQuery = useQuery({
    queryKey: queryKeys.workLogReviewQueue({
      status: statusFilter,
      from: fromDate || undefined,
      to: toDate || undefined,
      page,
      pageSize: 20,
    }),
    queryFn: () =>
      worklogsApi.listReviewQueue({
        status: statusFilter,
        from: fromDate || undefined,
        to: toDate || undefined,
        page,
        pageSize: 20,
      }),
    enabled: canReview,
  });

  const invalidateReviewCaches = () => {
    queryClient.invalidateQueries({ queryKey: ['work-logs', 'review-queue'] });
    queryClient.invalidateQueries({ queryKey: ['work-logs'] });
    queryClient.invalidateQueries({ queryKey: ['me', 'work-logs'] });
    queryClient.invalidateQueries({ queryKey: queryKeys.dashboardMe });
  };

  const approveMutation = useMutation({
    mutationFn: ({ log, note }: { log: ApiWorkLog; note?: string }) => {
      if (!log.id) throw new Error('Missing work log id');
      return worklogsApi.approve(log.id, {
        note: note?.trim() || undefined,
        version: log.version,
      });
    },
    onSuccess: (updated) => {
      setApproveTarget(null);
      setApproveNote('');
      invalidateReviewCaches();
      pushToast({
        kind: 'success',
        title: `Approved ${updated.hours ?? 0}h work log${updated.userName ? ` for ${updated.userName}` : ''}`,
      });
    },
    onError: (err) => {
      if (err instanceof ApiClientError && err.status === 409) {
        setApproveTarget(null);
        invalidateReviewCaches();
        pushToast({
          kind: 'error',
          title: 'This work log was updated by someone else. Queue refreshed.',
        });
        return;
      }
      pushToast({
        kind: 'error',
        title: err instanceof ApiClientError ? err.title : 'Failed to approve work log',
      });
    },
  });

  const rejectMutation = useMutation({
    mutationFn: ({ log, note }: { log: ApiWorkLog; note: string }) => {
      if (!log.id) throw new Error('Missing work log id');
      return worklogsApi.reject(log.id, {
        note,
        version: log.version,
      });
    },
    onSuccess: (updated) => {
      setRejectTarget(null);
      setRejectNote('');
      setRejectError(null);
      invalidateReviewCaches();
      pushToast({
        kind: 'success',
        title: `Rejected work log${updated.userName ? ` for ${updated.userName}` : ''}`,
      });
    },
    onError: (err) => {
      if (err instanceof ApiClientError && err.status === 409) {
        setRejectTarget(null);
        invalidateReviewCaches();
        pushToast({
          kind: 'error',
          title: 'This work log was updated by someone else. Queue refreshed.',
        });
        return;
      }
      const msg = err instanceof ApiClientError ? err.title : 'Failed to reject work log';
      setRejectError(msg);
      pushToast({ kind: 'error', title: msg });
    },
  });

  const items = useMemo(() => queueQuery.data?.items ?? [], [queueQuery.data]);
  const total = queueQuery.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / 20));

  if (permissions && !canReview) {
    return (
      <AppShell breadcrumb={['Work Logs', 'Review']}>
        <ForbiddenState backHref="/work-logs" backLabel="Back to Work Logs" />
      </AppShell>
    );
  }

  return (
    <AppShell breadcrumb={['Work Logs', 'Review Queue']}>
      <div className="flex flex-wrap items-start justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface flex items-center gap-2">
            <ClipboardCheck className="w-6 h-6 text-primary" aria-hidden="true" />
            <span>Intern Work-Log Review Queue</span>
          </h1>
          <p className="font-body text-body-sm text-text-secondary mt-0.5">
            Approve pending intern logs or return them with feedback notes.
          </p>
        </div>

        <Link
          href="/work-logs"
          className="h-9 px-3 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-md inline-flex items-center"
        >
          Back to Work Logs
        </Link>
      </div>

      {/* Filters */}
      <div className="bg-surface border border-border rounded-md p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded border border-border bg-surface-subtle p-0.5">
          {(
            [
              { value: 'PENDING_REVIEW', label: 'Pending review' },
              { value: 'APPROVED', label: 'Approved' },
              { value: 'REJECTED', label: 'Rejected' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => {
                setStatusFilter(tab.value);
                setPage(1);
              }}
              className={`px-3 py-1 rounded-sm font-label text-label-md ${
                statusFilter === tab.value
                  ? 'bg-surface text-on-surface shadow-xs'
                  : 'text-text-secondary hover:text-on-surface'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <label htmlFor="review-from" className="font-label text-label-sm text-text-secondary">
              From
            </label>
            <input
              id="review-from"
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setPage(1);
              }}
              className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
            />
          </div>
          <div className="flex items-center gap-1.5">
            <label htmlFor="review-to" className="font-label text-label-sm text-text-secondary">
              To
            </label>
            <input
              id="review-to"
              type="date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setPage(1);
              }}
              className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
            />
          </div>
          {(fromDate || toDate) && (
            <button
              type="button"
              onClick={() => {
                setFromDate('');
                setToDate('');
                setPage(1);
              }}
              className="h-9 px-2.5 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-sm"
            >
              Clear dates
            </button>
          )}
        </div>
      </div>

      {/* Queue List */}
      {queueQuery.isLoading ? (
        <LoadingState message="Loading review queue..." />
      ) : queueQuery.isError ? (
        <EmptyState
          title="Could not load review queue"
          description={
            queueQuery.error instanceof ApiClientError
              ? queueQuery.error.title
              : 'An error occurred while loading intern work logs.'
          }
          action={
            <button
              type="button"
              onClick={() => queueQuery.refetch()}
              className="h-9 px-4 rounded bg-primary text-on-primary font-label text-label-md"
            >
              Try again
            </button>
          }
        />
      ) : items.length === 0 ? (
        <EmptyState
          title={
            statusFilter === 'PENDING_REVIEW'
              ? 'No work logs awaiting review'
              : `No ${statusFilter.toLowerCase()} intern work logs`
          }
          description="Submitted intern work logs within your scope appear here."
        />
      ) : (
        <section className="bg-surface border border-border rounded-md overflow-x-auto">
          <table className="w-full min-w-[820px] text-left border-collapse">
            <thead className="bg-surface-subtle border-b border-border">
              <tr>
                <th className="px-4 py-2.5 font-label text-label-sm text-text-secondary uppercase">Date</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Intern</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Task</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Activity</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Hours</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Approval</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-body-sm">
              {items.map((w) => {
                const isPending = (w.approvalStatus ?? 'PENDING_REVIEW').toUpperCase() === 'PENDING_REVIEW';
                return (
                  <tr key={w.id} className="hover:bg-surface-subtle/50">
                    <td className="px-4 py-3 font-mono text-mono-sm tabular-nums whitespace-nowrap">
                      {formatCalendarDate(w.logDate)}
                    </td>
                    <td className="px-3 py-3 font-title text-title-sm text-on-surface whitespace-nowrap">
                      {w.userName || w.userId || 'Intern'}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <Link
                        href={`/tasks/${w.taskId}`}
                        className="font-mono text-mono-sm text-primary hover:underline"
                      >
                        {w.taskKey || 'Task'}
                      </Link>
                      {w.taskTitle && (
                        <div className="text-label-sm text-text-secondary truncate max-w-[200px]">
                          {w.taskTitle}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 text-on-surface">
                      <p className="whitespace-pre-wrap">{w.activity}</p>
                      {w.blockers && (
                        <span className="inline-flex items-center gap-1 text-label-sm text-danger mt-0.5">
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                          Blocker: {w.blockers}
                        </span>
                      )}
                      {w.reviewNote && (
                        <div className="mt-1.5 text-label-sm text-text-secondary">
                          <strong>Reviewer note:</strong> {w.reviewNote}
                          {w.reviewedAt ? ` · ${formatTimestampAddis(w.reviewedAt)}` : ''}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 font-mono text-mono-sm tabular-nums whitespace-nowrap">
                      {w.hours ?? 0}h
                    </td>
                    <td className="px-3 py-3">
                      <WorkLogApprovalBadge approvalStatus={w.approvalStatus} />
                    </td>
                    <td className="px-3 py-3 text-right whitespace-nowrap">
                      {isPending ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setApproveTarget(w);
                              setApproveNote('');
                            }}
                            className="h-8 px-2.5 rounded bg-success text-on-success hover:opacity-90 font-label text-label-sm inline-flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRejectTarget(w);
                              setRejectNote('');
                              setRejectError(null);
                            }}
                            className="h-8 px-2.5 rounded border border-border-strong bg-surface hover:border-danger hover:text-danger font-label text-label-sm inline-flex items-center gap-1"
                          >
                            <XCircle className="w-3.5 h-3.5" /> Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-label-sm text-text-muted">Reviewed</span>
                      )}
                    </td>
                  </tr>
                );
              })}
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
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="h-8 px-2.5 rounded border border-border-strong bg-surface disabled:opacity-50"
                >
                  Prev
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="h-8 px-2.5 rounded border border-border-strong bg-surface disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Approve Dialog */}
      {approveTarget && (
        <div
          className="fixed inset-0 z-50 bg-on-background/30 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-3">
            <h2 className="font-headline text-headline-md text-on-surface">Approve work log?</h2>
            <p className="font-body text-body-sm text-text-secondary">
              Approve <strong>{approveTarget.hours ?? 0}h</strong> logged by{' '}
              <strong>{approveTarget.userName || 'Intern'}</strong> on{' '}
              <strong>{formatCalendarDate(approveTarget.logDate)}</strong> ({approveTarget.taskKey || 'Task'})?
            </p>
            <div>
              <label htmlFor="approve-note" className="block font-label text-label-sm text-on-surface mb-1">
                Note (optional)
              </label>
              <textarea
                id="approve-note"
                rows={2}
                value={approveNote}
                onChange={(e) => setApproveNote(e.target.value)}
                placeholder="Optional feedback..."
                className="w-full p-2.5 rounded border border-border-strong bg-surface text-body-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={approveMutation.isPending}
                onClick={() => setApproveTarget(null)}
                className="h-9 px-3 rounded border border-border-strong bg-surface font-label text-label-md"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={approveMutation.isPending}
                onClick={() => approveMutation.mutate({ log: approveTarget, note: approveNote })}
                className="h-9 px-4 rounded bg-success text-on-success font-label text-label-md disabled:opacity-50"
              >
                {approveMutation.isPending ? 'Approving...' : 'Confirm Approve'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject Dialog (note required) */}
      {rejectTarget && (
        <div
          className="fixed inset-0 z-50 bg-on-background/30 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-3">
            <h2 className="font-headline text-headline-md text-on-surface">Reject work log?</h2>
            <p className="font-body text-body-sm text-text-secondary">
              Reject <strong>{rejectTarget.hours ?? 0}h</strong> logged by{' '}
              <strong>{rejectTarget.userName || 'Intern'}</strong> on{' '}
              <strong>{formatCalendarDate(rejectTarget.logDate)}</strong>. Explain what needs to be updated.
            </p>
            <div>
              <label htmlFor="reject-note" className="block font-label text-label-sm text-on-surface mb-1">
                Rejection note <span className="text-danger">*</span>
              </label>
              <textarea
                id="reject-note"
                rows={3}
                required
                value={rejectNote}
                onChange={(e) => {
                  setRejectNote(e.target.value);
                  if (rejectError) setRejectError(null);
                }}
                placeholder="Reason for rejecting this work log..."
                className="w-full p-2.5 rounded border border-border-strong bg-surface text-body-sm"
              />
              {rejectError && <p className="mt-1 text-label-sm text-danger">{rejectError}</p>}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={rejectMutation.isPending}
                onClick={() => setRejectTarget(null)}
                className="h-9 px-3 rounded border border-border-strong bg-surface font-label text-label-md"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={rejectMutation.isPending}
                onClick={() => {
                  const trimmed = rejectNote.trim();
                  if (!trimmed) {
                    setRejectError('A rejection note is required.');
                    return;
                  }
                  rejectMutation.mutate({ log: rejectTarget, note: trimmed });
                }}
                className="h-9 px-4 rounded bg-danger text-on-danger font-label text-label-md disabled:opacity-50"
              >
                {rejectMutation.isPending ? 'Rejecting...' : 'Confirm Reject'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
