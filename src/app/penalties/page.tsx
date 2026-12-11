'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Check, ChevronLeft, ChevronRight, RefreshCw, ShieldAlert, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { AppShell } from '@/components/layout/AppShell';
import { PenaltyStatusBadge } from '@/components/ui/Badges';
import { ApiClientError } from '@/lib/api/client';
import { penaltiesApi, type ScoreAdjustment } from '@/lib/api/penalties';
import { projectsApi } from '@/lib/api/projects';
import { queryKeys } from '@/lib/api/queryKeys';
import { usersApi } from '@/lib/api/users';
import { hasAnyRole, hasPermission } from '@/lib/auth/permissions';
import { useAuthSession } from '@/lib/auth/tokenStore';
import { useFeedbackStore } from '@/lib/feedback/feedbackStore';
import { formatTimestampAddis } from '@/lib/utils/dates';

export default function EvaluatorPenaltiesPage() {
  const queryClient = useQueryClient();
  const permissions = useAuthSession((s) => s.permissions);
  const pushToast = useFeedbackStore((s) => s.pushToast);

  const canRead =
    hasPermission(permissions, 'penalties', 'read') ||
    hasAnyRole(permissions, ['OWNER', 'ADMIN', 'MANAGER', 'TEAM_LEAD']);
  const canAct =
    hasPermission(permissions, 'penalties', 'update') ||
    hasPermission(permissions, 'penalties', 'apply') ||
    hasAnyRole(permissions, ['OWNER', 'ADMIN', 'MANAGER', 'TEAM_LEAD']);

  // Keep confidential filter values in component state only (never in URL params)
  const [projectId, setProjectId] = useState('');
  const [userId, setUserId] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState<'createdAt' | 'updatedAt' | 'daysLate' | 'amount' | 'status'>('createdAt');
  const [dir, setDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  const [applyTarget, setApplyTarget] = useState<ScoreAdjustment | null>(null);
  const [waiveTarget, setWaiveTarget] = useState<ScoreAdjustment | null>(null);
  const [waiveReason, setWaiveReason] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [conflictNotice, setConflictNotice] = useState<string | null>(null);

  const projectsQuery = useQuery({
    queryKey: queryKeys.projects({ page: 1, pageSize: 100 }),
    queryFn: () => projectsApi.list({ page: 1, pageSize: 100 }),
    enabled: canRead,
  });

  const usersQuery = useQuery({
    queryKey: queryKeys.users({ page: 1, pageSize: 100 }),
    queryFn: () => usersApi.list({ page: 1, pageSize: 100 }),
    enabled: canRead,
  });

  const listQueryKey = queryKeys.penalties({
    projectId: projectId || undefined,
    userId: userId || undefined,
    status: status || undefined,
    sort,
    dir,
    page,
    pageSize: 20,
  });

  const penaltiesQuery = useQuery({
    queryKey: listQueryKey,
    queryFn: () =>
      penaltiesApi.list({
        projectId: projectId || undefined,
        userId: userId || undefined,
        status: status || undefined,
        sort,
        dir,
        page,
        pageSize: 20,
      }),
    enabled: canRead,
    retry: false,
  });

  const patchRowInCache = (updated: ScoreAdjustment) => {
    queryClient.setQueryData(listQueryKey, (prev: Awaited<ReturnType<typeof penaltiesApi.list>> | undefined) => {
      if (!prev?.items) return prev;
      return {
        ...prev,
        items: prev.items.map((item) => (item.id === updated.id ? updated : item)),
      };
    });
    queryClient.invalidateQueries({ queryKey: ['penalties'] });
  };

  const applyMutation = useMutation({
    mutationFn: (id: string) => penaltiesApi.apply(id),
    onSuccess: (updated) => {
      setApplyTarget(null);
      setActionError(null);
      setConflictNotice(null);
      patchRowInCache(updated);
      // Do NOT display confidential amounts or counts in toasts
      pushToast({ kind: 'success', title: 'Penalty applied' });
    },
    onError: (err) => {
      setApplyTarget(null);
      if (err instanceof ApiClientError) {
        if (err.status === 409) {
          setConflictNotice(err.title || 'This penalty was changed by someone else. Reload?');
        } else {
          setActionError(err.title);
        }
      } else {
        setActionError('Could not apply penalty.');
      }
    },
  });

  const waiveMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      penaltiesApi.waive(id, { reason }),
    onSuccess: (updated) => {
      setWaiveTarget(null);
      setWaiveReason('');
      setActionError(null);
      setConflictNotice(null);
      patchRowInCache(updated);
      pushToast({ kind: 'success', title: 'Penalty waived' });
    },
    onError: (err) => {
      if (err instanceof ApiClientError) {
        if (err.status === 409) {
          setWaiveTarget(null);
          setConflictNotice(err.title || 'This penalty was changed by someone else. Reload?');
        } else {
          setActionError(err.title);
        }
      } else {
        setActionError('Could not waive penalty.');
      }
    },
  });

  const projects = useMemo(() => projectsQuery.data?.items ?? [], [projectsQuery.data]);
  const users = useMemo(() => usersQuery.data?.items ?? [], [usersQuery.data]);
  const items = penaltiesQuery.data?.items ?? [];
  const total = penaltiesQuery.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / 20));

  if (permissions && !canRead) {
    return (
      <AppShell breadcrumb={['Penalties Review']}>
        <EmptyState
          title="Evaluator access required"
          description="Late-submission review records are confidential and restricted to authorized evaluators and managers."
          action={
            <Link
              href="/my-penalties"
              className="h-9 px-4 rounded bg-primary text-on-primary font-label text-label-md inline-flex items-center"
            >
              View My Penalties
            </Link>
          }
        />
      </AppShell>
    );
  }

  return (
    <AppShell breadcrumb={['Penalties Review']}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">
            Late-Submission Penalties Review
          </h1>
          <p className="font-body text-body-sm text-text-secondary mt-0.5">
            Confidential evaluator queue to apply proposed late-submission penalties or waive with a written reason.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-surface-subtle border border-border font-label text-label-sm text-text-secondary">
          <ShieldAlert className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
          Confidential Evaluation Data
        </span>
      </div>

      {/* Filters (in local state only — never in URL) */}
      <div className="bg-surface border border-border rounded-md p-3 flex flex-wrap items-center gap-2.5">
        <select
          aria-label="Filter by project"
          value={projectId}
          onChange={(e) => {
            setProjectId(e.target.value);
            setPage(1);
          }}
          className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
        >
          <option value="">All projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.key} · {p.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by member"
          value={userId}
          onChange={(e) => {
            setUserId(e.target.value);
            setPage(1);
          }}
          className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
        >
          <option value="">All assignees</option>
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.fullName || u.email}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by penalty status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
        >
          <option value="">All statuses</option>
          <option value="PROPOSED">Proposed</option>
          <option value="APPLIED">Applied</option>
          <option value="WAIVED">Waived</option>
        </select>

        <select
          aria-label="Sort penalties"
          value={`${sort}:${dir}`}
          onChange={(e) => {
            const [s, d] = e.target.value.split(':') as [typeof sort, 'asc' | 'desc'];
            setSort(s);
            setDir(d);
            setPage(1);
          }}
          className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
        >
          <option value="createdAt:desc">Newest first</option>
          <option value="daysLate:desc">Most days late</option>
          <option value="amount:desc">Highest amount</option>
          <option value="status:asc">Status</option>
          <option value="updatedAt:desc">Recently updated</option>
        </select>
      </div>

      {conflictNotice && (
        <div
          role="alert"
          className="p-3 rounded-md border border-warning bg-warning-tint text-on-warning-tint flex flex-wrap items-center justify-between gap-2 font-label text-label-md"
        >
          <span>{conflictNotice}</span>
          <button
            type="button"
            onClick={() => {
              setConflictNotice(null);
              penaltiesQuery.refetch();
            }}
            className="h-8 px-3 rounded bg-surface border border-border-strong font-label text-label-sm text-on-surface inline-flex items-center gap-1"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Reload
          </button>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="p-3 rounded-md border border-danger bg-danger-tint text-on-danger-tint font-label text-label-md flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {penaltiesQuery.isLoading ? (
        <LoadingState message="Loading penalty queue..." />
      ) : penaltiesQuery.isError ? (
        <EmptyState
          title="Unable to load penalties"
          description={
            penaltiesQuery.error instanceof ApiClientError
              ? penaltiesQuery.error.title
              : 'You may not have access to view scoped penalties.'
          }
        />
      ) : items.length === 0 ? (
        <EmptyState
          title="No penalties match these filters"
          description="Try clearing the project, member, or status filter."
        />
      ) : (
        <section className="bg-surface border border-border rounded-md overflow-x-auto">
          <table className="w-full min-w-[840px] text-left border-collapse">
            <thead className="bg-surface-subtle border-b border-border">
              <tr>
                <th className="px-4 py-2.5 font-label text-label-sm text-text-secondary uppercase">Assignee</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Task</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Days Late</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Amount</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Status</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Reason / Updated</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-body-sm">
              {items.map((p) => (
                <tr key={p.id} className="hover:bg-surface-subtle/50">
                  <td className="px-4 py-3 font-title text-title-sm text-on-surface whitespace-nowrap">
                    {p.userName || 'Assignee'}
                  </td>
                  <td className="px-3 py-3">
                    {p.taskId ? (
                      <Link href={`/tasks/${p.taskId}`} className="font-mono text-mono-sm text-primary hover:underline mr-1.5">
                        {p.taskKey || 'TASK'}
                      </Link>
                    ) : (
                      <span className="font-mono text-mono-sm text-text-secondary mr-1.5">{p.taskKey || 'TASK'}</span>
                    )}
                    <span className="text-on-surface">{p.taskTitle || 'Untitled task'}</span>
                  </td>
                  <td className="px-3 py-3 font-mono text-mono-sm tabular-nums">{p.daysLate ?? 0}d</td>
                  <td className="px-3 py-3 font-mono text-mono-sm tabular-nums">{p.amount ?? 0}</td>
                  <td className="px-3 py-3">
                    <PenaltyStatusBadge status={p.status} />
                  </td>
                  <td className="px-3 py-3 text-text-secondary max-w-xs">
                    {p.waiveReason ? (
                      <span className="block text-on-surface">Waived: {p.waiveReason}</span>
                    ) : p.exemptionReason ? (
                      <span className="block">Exemption: {p.exemptionReason}</span>
                    ) : null}
                    <span className="font-mono text-label-sm text-text-muted">
                      {formatTimestampAddis(p.updatedAt ?? p.createdAt)}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-right whitespace-nowrap">
                    {canAct && p.status === 'PROPOSED' ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setActionError(null);
                            setApplyTarget(p);
                          }}
                          className="h-8 px-2.5 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-sm inline-flex items-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" /> Apply
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActionError(null);
                            setWaiveReason('');
                            setWaiveTarget(p);
                          }}
                          className="h-8 px-2.5 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-sm inline-flex items-center gap-1"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Waive
                        </button>
                      </div>
                    ) : (
                      <span className="font-label text-label-sm text-text-muted">—</span>
                    )}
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

      {/* Confirm Apply Dialog */}
      {applyTarget && (
        <div
          className="fixed inset-0 z-50 bg-on-background/30 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-3">
            <h2 className="font-headline text-headline-md text-on-surface">Apply late-submission penalty?</h2>
            <p className="font-body text-body-sm text-text-secondary">
              Apply the proposed penalty on <strong>{applyTarget.taskKey ?? 'this task'}</strong> for{' '}
              <strong>{applyTarget.userName ?? 'the assignee'}</strong> ({applyTarget.daysLate ?? 0} day(s) late)?
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setApplyTarget(null)}
                className="h-9 px-3 rounded border border-border-strong bg-surface font-label text-label-md"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={applyMutation.isPending}
                onClick={() => applyTarget.id && applyMutation.mutate(applyTarget.id)}
                className="h-9 px-4 rounded bg-primary text-on-primary font-label text-label-md disabled:opacity-50"
              >
                {applyMutation.isPending ? 'Applying...' : 'Confirm Apply'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Waive Penalty Dialog (written reason REQUIRED) */}
      {waiveTarget && (
        <div
          className="fixed inset-0 z-50 bg-on-background/30 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!waiveTarget.id || !waiveReason.trim() || waiveMutation.isPending) return;
              waiveMutation.mutate({ id: waiveTarget.id, reason: waiveReason.trim() });
            }}
            className="w-full max-w-md bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-3"
          >
            <h2 className="font-headline text-headline-md text-on-surface">Waive penalty</h2>
            <p className="font-body text-body-sm text-text-secondary">
              Provide a written reason to waive the penalty for{' '}
              <strong>{waiveTarget.userName ?? 'the assignee'}</strong> on{' '}
              <strong>{waiveTarget.taskKey ?? 'this task'}</strong>.
            </p>
            <div>
              <label htmlFor="waive-reason" className="block font-label text-label-md text-on-surface mb-1">
                Written Reason (required)
              </label>
              <textarea
                id="waive-reason"
                rows={3}
                value={waiveReason}
                onChange={(e) => setWaiveReason(e.target.value)}
                placeholder="Explain why this late submission penalty is being waived..."
                className="w-full p-2.5 rounded border border-border-strong bg-surface text-body-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setWaiveTarget(null);
                  setWaiveReason('');
                }}
                className="h-9 px-3 rounded border border-border-strong bg-surface font-label text-label-md"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={waiveReason.trim().length === 0 || waiveMutation.isPending}
                className="h-9 px-4 rounded bg-primary text-on-primary font-label text-label-md disabled:opacity-50"
              >
                {waiveMutation.isPending ? 'Waiving...' : 'Confirm Waive'}
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
