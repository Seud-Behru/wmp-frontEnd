'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Plus, Search } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { AppShell } from '@/components/layout/AppShell';
import {
  CompletedLateBadge,
  OverdueBadge,
  PriorityBadge,
  StatusBadge,
  TASK_STATUS_LABELS,
} from '@/components/ui/Badges';
import { ApiClientError } from '@/lib/api/client';
import { projectsApi } from '@/lib/api/projects';
import { queryKeys } from '@/lib/api/queryKeys';
import {
  getActiveAssignees,
  isTaskCompletedLate,
  isTaskOverdue,
  tasksApi,
} from '@/lib/api/tasks';
import { canBulkUpdateTasks, hasPermission } from '@/lib/auth/permissions';
import { useAuthSession } from '@/lib/auth/tokenStore';
import { useFeedbackStore } from '@/lib/feedback/feedbackStore';
import { formatScheduleDateTimeAddis } from '@/lib/utils/dates';

type ScopeMode = 'MY' | 'ALL';
type MyTaskView = 'all' | 'today' | 'week' | 'overdue';

export default function MyTasksPage() {
  const queryClient = useQueryClient();
  const permissions = useAuthSession((s) => s.permissions);
  const pushToast = useFeedbackStore((s) => s.pushToast);

  const canCreate = hasPermission(permissions, 'tasks', 'create');
  const canBulkUpdate = canBulkUpdateTasks(permissions);

  const [scope, setScope] = useState<ScopeMode>('MY');
  const [myView, setMyView] = useState<MyTaskView>('all');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [projectFilter, setProjectFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState<'dueDate' | 'priority' | 'status' | 'createdAt'>('dueDate');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkPriority, setBulkPriority] = useState('HIGH');
  const [bulkStatus, setBulkStatus] = useState('IN_PROGRESS');

  const projectsQuery = useQuery({
    queryKey: queryKeys.projects({ page: 1, pageSize: 100 }),
    queryFn: () => projectsApi.list({ page: 1, pageSize: 100 }),
  });

  const myTasksQuery = useQuery({
    queryKey: queryKeys.myTasks({ view: myView, page, pageSize: 20, sort: sortBy, dir: sortDir }),
    queryFn: () =>
      tasksApi.listMyTasks({
        view: myView,
        page,
        pageSize: 20,
        sort: sortBy,
        dir: sortDir,
      }),
    enabled: scope === 'MY',
  });

  const allTasksQuery = useQuery({
    queryKey: queryKeys.tasks({
      projectId: projectFilter !== 'ALL' ? projectFilter : undefined,
      status: statusFilter !== 'ALL' ? statusFilter : undefined,
      priority: priorityFilter !== 'ALL' ? priorityFilter : undefined,
      q: search.trim() || undefined,
      page,
      pageSize: 20,
      sort: sortBy,
      dir: sortDir,
    }),
    queryFn: () =>
      tasksApi.list({
        projectId: projectFilter !== 'ALL' ? projectFilter : undefined,
        status: statusFilter !== 'ALL' ? statusFilter : undefined,
        priority: priorityFilter !== 'ALL' ? priorityFilter : undefined,
        q: search.trim() || undefined,
        page,
        pageSize: 20,
        sort: sortBy,
        dir: sortDir,
      }),
    enabled: scope === 'ALL',
  });

  const activeQuery = scope === 'MY' ? myTasksQuery : allTasksQuery;
  const projects = useMemo(() => projectsQuery.data?.items ?? [], [projectsQuery.data]);
  const projectMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of projects) {
      if (p.id) map.set(p.id, p.name || p.key || 'Project');
    }
    return map;
  }, [projects]);

  const rawItems = useMemo(
    () => (activeQuery.data?.items ?? []).filter((t) => !t.archivedAt),
    [activeQuery.data]
  );

  const filteredTasks = useMemo(() => {
    if (scope === 'ALL') return rawItems;
    const q = search.trim().toLowerCase();
    return rawItems.filter((t) => {
      if (
        q &&
        !(t.key ?? '').toLowerCase().includes(q) &&
        !(t.title ?? '').toLowerCase().includes(q)
      ) {
        return false;
      }
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (priorityFilter !== 'ALL' && t.priority !== priorityFilter) return false;
      if (projectFilter !== 'ALL' && t.projectId !== projectFilter) return false;
      return true;
    });
  }, [rawItems, scope, search, statusFilter, priorityFilter, projectFilter]);

  const bulkMutation = useMutation({
    mutationFn: (payload: { status?: string; priority?: string }) =>
      tasksApi.bulkUpdate({
        taskIds: selectedIds,
        status: payload.status,
        priority: payload.priority,
      }),
    onSuccess: (res) => {
      setSelectedIds([]);
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['myTasks'] });
      pushToast({
        kind: 'success',
        title: `Updated ${res.updatedCount ?? selectedIds.length} task(s)`,
      });
    },
    onError: (err) => {
      pushToast({
        kind: 'error',
        title: err instanceof ApiClientError ? err.title : 'Bulk update failed.',
      });
    },
  });

  const selectableIds = useMemo(
    () => filteredTasks.map((t) => t.id).filter((id): id is string => Boolean(id)),
    [filteredTasks]
  );

  const toggleSelectAll = () => {
    if (selectableIds.length > 0 && selectedIds.length === selectableIds.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(selectableIds);
    }
  };

  const total = activeQuery.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / 20));

  return (
    <AppShell breadcrumb={['My Tasks']}>
      <div className="flex flex-wrap items-start justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">My Tasks</h1>
          <p className="font-body text-body-sm text-text-secondary mt-0.5">
            Track assigned work across projects, filter upcoming deadlines, and apply batch updates.
          </p>
        </div>
        {canCreate && (
          <Link
            href="/tasks/new"
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md"
          >
            <Plus className="w-4 h-4" />
            <span>Create task</span>
          </Link>
        )}
      </div>

      {/* Filter Toolbar */}
      <div className="bg-surface border border-border rounded-md p-3 flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="inline-flex rounded border border-border bg-surface-subtle p-0.5">
            <button
              type="button"
              onClick={() => {
                setScope('MY');
                setPage(1);
                setSelectedIds([]);
              }}
              className={`px-3 py-1 rounded-sm font-label text-label-md ${
                scope === 'MY' ? 'bg-surface text-on-surface shadow-xs' : 'text-text-secondary'
              }`}
            >
              Assigned to me
            </button>
            <button
              type="button"
              onClick={() => {
                setScope('ALL');
                setPage(1);
                setSelectedIds([]);
              }}
              className={`px-3 py-1 rounded-sm font-label text-label-md ${
                scope === 'ALL' ? 'bg-surface text-on-surface shadow-xs' : 'text-text-secondary'
              }`}
            >
              All accessible
            </button>
          </div>

          {scope === 'MY' && (
            <div className="inline-flex rounded border border-border bg-surface-subtle p-0.5">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'today', label: 'Today' },
                  { id: 'week', label: 'This week' },
                  { id: 'overdue', label: 'Overdue' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setMyView(tab.id);
                    setPage(1);
                    setSelectedIds([]);
                  }}
                  className={`px-2.5 py-1 rounded-sm font-label text-label-sm ${
                    myView === tab.id ? 'bg-surface text-on-surface shadow-xs' : 'text-text-secondary'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Filter by key or title..."
              className="w-full h-9 pl-9 pr-3 rounded border border-border-strong bg-surface text-body-sm"
            />
          </div>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
          >
            <option value="ALL">All statuses</option>
            <option value="TODO">To Do</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="BLOCKED">Blocked</option>
            <option value="DONE">Done</option>
          </select>

          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => {
              setPriorityFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
          >
            <option value="ALL">All priorities</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>

          <select
            aria-label="Filter by project"
            value={projectFilter}
            onChange={(e) => {
              setProjectFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
          >
            <option value="ALL">All projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.key} · {p.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Sort tasks"
            value={`${sortBy}:${sortDir}`}
            onChange={(e) => {
              const [col, dir] = e.target.value.split(':') as [
                'dueDate' | 'priority' | 'status' | 'createdAt',
                'asc' | 'desc',
              ];
              setSortBy(col);
              setSortDir(dir);
              setPage(1);
            }}
            className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
          >
            <option value="dueDate:asc">Due Date (earliest)</option>
            <option value="dueDate:desc">Due Date (latest)</option>
            <option value="priority:desc">Priority (highest)</option>
            <option value="status:asc">Status</option>
            <option value="createdAt:desc">Newest first</option>
          </select>
        </div>
      </div>

      {/* Bulk Action Toolbar */}
      {canBulkUpdate && selectedIds.length > 0 && (
        <div className="bg-primary-tint border border-primary/30 rounded-md px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <span className="font-label text-label-md text-on-primary-tint tabular-nums">
            {selectedIds.length} task(s) selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Bulk status"
              value={bulkStatus}
              onChange={(e) => setBulkStatus(e.target.value)}
              className="h-8 px-2 rounded border border-border-strong bg-surface text-label-sm"
            >
              <option value="TODO">To Do</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="BLOCKED">Blocked</option>
              <option value="DONE">Done</option>
            </select>
            <button
              type="button"
              disabled={bulkMutation.isPending}
              onClick={() => bulkMutation.mutate({ status: bulkStatus })}
              className="h-8 px-3 rounded bg-primary text-on-primary font-label text-label-sm disabled:opacity-60"
            >
              Apply status
            </button>
            <select
              aria-label="Bulk priority"
              value={bulkPriority}
              onChange={(e) => setBulkPriority(e.target.value)}
              className="h-8 px-2 rounded border border-border-strong bg-surface text-label-sm"
            >
              <option value="CRITICAL">Critical</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </select>
            <button
              type="button"
              disabled={bulkMutation.isPending}
              onClick={() => bulkMutation.mutate({ priority: bulkPriority })}
              className="h-8 px-3 rounded border border-border-strong bg-surface font-label text-label-sm text-on-surface disabled:opacity-60"
            >
              Apply priority
            </button>
          </div>
        </div>
      )}

      {/* Task Table */}
      {activeQuery.isLoading ? (
        <LoadingState message="Loading your tasks..." />
      ) : activeQuery.isError ? (
        <EmptyState
          title="Could not load tasks"
          description={
            activeQuery.error instanceof ApiClientError
              ? activeQuery.error.title
              : 'An error occurred while fetching tasks.'
          }
          action={
            <button
              type="button"
              onClick={() => activeQuery.refetch()}
              className="h-9 px-4 rounded bg-primary text-on-primary font-label text-label-md"
            >
              Try again
            </button>
          }
        />
      ) : filteredTasks.length === 0 ? (
        <EmptyState
          title="No tasks match your filters"
          description={
            scope === 'MY'
              ? 'No assigned tasks match this view. Switch filters or check all accessible tasks.'
              : 'No tasks match your filter criteria.'
          }
          action={
            canCreate ? (
              <Link
                href="/tasks/new"
                className="h-9 px-4 rounded bg-primary text-on-primary font-label text-label-md inline-flex items-center"
              >
                Create task
              </Link>
            ) : undefined
          }
        />
      ) : (
        <section className="bg-surface border border-border rounded-md overflow-x-auto">
          <table className="w-full min-w-[760px] text-left border-collapse">
            <thead className="bg-surface-subtle border-b border-border">
              <tr>
                {canBulkUpdate && (
                  <th className="w-10 px-3 py-2.5">
                    <input
                      type="checkbox"
                      checked={selectableIds.length > 0 && selectedIds.length === selectableIds.length}
                      onChange={toggleSelectAll}
                      aria-label="Select all tasks"
                      className="w-4 h-4 rounded-sm border-border-strong text-primary"
                    />
                  </th>
                )}
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Key</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Task</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Priority</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Status</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Assignees</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Deadline (EAT)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-body-sm">
              {filteredTasks.map((t) => {
                const overdue = isTaskOverdue(t);
                const completedLate = isTaskCompletedLate(t);
                const activeAssignees = getActiveAssignees(t);
                const projectName = t.projectId ? projectMap.get(t.projectId) ?? t.projectKey : t.projectKey;
                return (
                  <tr key={t.id} className="hover:bg-surface-subtle/60">
                    {canBulkUpdate && t.id && (
                      <td className="px-3 py-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(t.id)}
                          onChange={() =>
                            setSelectedIds((prev) =>
                              prev.includes(t.id!) ? prev.filter((x) => x !== t.id) : [...prev, t.id!]
                            )
                          }
                          aria-label={`Select ${t.key}`}
                          className="w-4 h-4 rounded-sm border-border-strong text-primary"
                        />
                      </td>
                    )}
                    <td className="px-3 py-3 font-mono text-mono-sm text-primary whitespace-nowrap">
                      <Link href={`/tasks/${t.id}`} className="hover:underline">
                        {t.key}
                      </Link>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/tasks/${t.id}`}
                          className="font-title text-title-sm text-on-surface hover:text-primary"
                        >
                          {t.title}
                        </Link>
                        {overdue && <OverdueBadge />}
                        {completedLate && <CompletedLateBadge />}
                      </div>
                      {projectName && (
                        <span className="font-label text-label-sm text-text-secondary block">{projectName}</span>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <PriorityBadge priority={t.priority} />
                    </td>
                    <td className="px-3 py-3">
                      <StatusBadge
                        label={TASK_STATUS_LABELS[t.status ?? 'TODO'] ?? t.status}
                        category={t.status}
                      />
                    </td>
                    <td className="px-3 py-3 font-label text-label-sm text-text-secondary tabular-nums">
                      {activeAssignees.length} assignee{activeAssignees.length === 1 ? '' : 's'}
                    </td>
                    <td className="px-3 py-3 font-body text-body-sm tabular-nums text-text-secondary whitespace-nowrap">
                      {formatScheduleDateTimeAddis(t.dueAt, t.dueDate)}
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
                  onClick={() => {
                    setPage((p) => Math.max(1, p - 1));
                    setSelectedIds([]);
                  }}
                  className="h-8 px-2.5 rounded border border-border-strong bg-surface disabled:opacity-50 inline-flex items-center gap-1"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> Prev
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => {
                    setPage((p) => Math.min(totalPages, p + 1));
                    setSelectedIds([]);
                  }}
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
