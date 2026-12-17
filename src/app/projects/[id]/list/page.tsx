'use client';

import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { AppShell } from '@/components/layout/AppShell';
import { ProjectTabsHeader } from '@/components/projects/ProjectTabsHeader';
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
  isTaskCompletedLate,
  isTaskOverdue,
  tasksApi,
} from '@/lib/api/tasks';
import { hasPermission } from '@/lib/auth/permissions';
import { useAuthSession } from '@/lib/auth/tokenStore';
import { formatScheduleDateTimeAddis } from '@/lib/utils/dates';

export default function ProjectTaskListPage() {
  const params = useParams<{ id: string }>();
  const projectId = params.id;
  const permissions = useAuthSession((s) => s.permissions);
  const canCreate = hasPermission(permissions, 'tasks', 'create');

  const [sortField, setSortField] = useState<'seq' | 'dueDate' | 'priority'>('seq');
  const [groupBy, setGroupBy] = useState<'NONE' | 'STATUS' | 'PRIORITY'>('NONE');
  const [showEstimate, setShowEstimate] = useState(true);

  const projectQuery = useQuery({
    queryKey: queryKeys.project(projectId),
    queryFn: () => projectsApi.getById(projectId),
    enabled: Boolean(projectId),
  });

  const tasksQuery = useQuery({
    queryKey: queryKeys.tasks({ projectId, pageSize: 100 }),
    queryFn: () => tasksApi.list({ projectId, page: 1, pageSize: 100 }),
    enabled: Boolean(projectId),
  });

  const projectTasks = useMemo(() => {
    const list = (tasksQuery.data?.items ?? []).filter((t) => !t.archivedAt);
    return [...list].sort((a, b) => {
      if (sortField === 'dueDate') {
        return (a.dueAt ?? a.dueDate ?? '9999').localeCompare(b.dueAt ?? b.dueDate ?? '9999');
      }
      if (sortField === 'priority') return (a.priority ?? '').localeCompare(b.priority ?? '');
      return (a.seq ?? 0) - (b.seq ?? 0);
    });
  }, [tasksQuery.data, sortField]);

  const groups = useMemo(() => {
    if (groupBy === 'NONE') return [{ label: 'All Tasks', items: projectTasks }];
    const map = new Map<string, typeof projectTasks>();
    projectTasks.forEach((t) => {
      const k =
        groupBy === 'STATUS'
          ? TASK_STATUS_LABELS[t.status ?? 'TODO'] ?? t.status ?? 'To Do'
          : t.priority ?? 'MEDIUM';
      map.set(k, [...(map.get(k) ?? []), t]);
    });
    return Array.from(map.entries()).map(([label, items]) => ({ label, items }));
  }, [groupBy, projectTasks]);

  if (projectQuery.isLoading || tasksQuery.isLoading) {
    return (
      <AppShell breadcrumb={['Projects', 'List']}>
        <LoadingState message="Loading project tasks..." />
      </AppShell>
    );
  }

  if (projectQuery.isError || !projectQuery.data) {
    return (
      <AppShell breadcrumb={['Projects', 'List']}>
        <EmptyState
          title="Project not found"
          description={projectQuery.error instanceof ApiClientError ? projectQuery.error.title : 'Could not load project.'}
        />
      </AppShell>
    );
  }

  const project = projectQuery.data;

  return (
    <AppShell breadcrumb={['Projects', project.name ?? 'Project', 'List']}>
      <ProjectTabsHeader project={project} />

      <div className="bg-surface border border-border rounded-md p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Sort tasks"
            value={sortField}
            onChange={(e) => setSortField(e.target.value as 'seq' | 'dueDate' | 'priority')}
            className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
          >
            <option value="seq">Sort: Task Key</option>
            <option value="dueDate">Sort: Due Date</option>
            <option value="priority">Sort: Priority</option>
          </select>
          <select
            aria-label="Group tasks"
            value={groupBy}
            onChange={(e) => setGroupBy(e.target.value as 'NONE' | 'STATUS' | 'PRIORITY')}
            className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
          >
            <option value="NONE">Group: None</option>
            <option value="STATUS">Group by Status</option>
            <option value="PRIORITY">Group by Priority</option>
          </select>
        </div>

        <div className="flex items-center gap-4">
          <label className="flex items-center gap-2 font-label text-label-sm text-text-secondary cursor-pointer">
            <input
              type="checkbox"
              checked={showEstimate}
              onChange={(e) => setShowEstimate(e.target.checked)}
              className="w-4 h-4 rounded-sm text-primary"
            />
            <span>Show estimate column</span>
          </label>
          {canCreate && (
            <Link
              href={`/tasks/new?projectId=${project.id}`}
              className="h-9 px-3 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> New task
            </Link>
          )}
        </div>
      </div>

      {projectTasks.length === 0 ? (
        <EmptyState
          title="No tasks yet"
          description="Create your first task in this project to assign work and track progress."
          action={
            canCreate ? (
              <Link
                href={`/tasks/new?projectId=${project.id}`}
                className="h-9 px-4 rounded bg-primary text-on-primary font-label text-label-md inline-flex items-center"
              >
                Create task
              </Link>
            ) : undefined
          }
        />
      ) : (
        groups.map((grp) => (
          <section key={grp.label} className="bg-surface border border-border rounded-md overflow-x-auto">
            {groupBy !== 'NONE' && (
              <div className="px-4 py-2 bg-surface-subtle border-b border-border font-title text-title-sm text-on-surface">
                {grp.label} ({grp.items.length})
              </div>
            )}
            <table className="w-full min-w-[680px] text-left border-collapse">
              <thead className="bg-surface-subtle border-b border-border">
                <tr>
                  <th className="px-4 py-2.5 font-label text-label-sm text-text-secondary uppercase">Key</th>
                  <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Title</th>
                  <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Priority</th>
                  <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Status</th>
                  {showEstimate && (
                    <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Estimate</th>
                  )}
                  <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Deadline (EAT)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-body-sm">
                {grp.items.map((t) => {
                  const overdue = isTaskOverdue(t);
                  const completedLate = isTaskCompletedLate(t);
                  return (
                    <tr key={t.id} className="hover:bg-surface-subtle/60">
                      <td className="px-4 py-3 font-mono text-mono-sm text-primary">
                        <Link href={`/tasks/${t.id}`} className="hover:underline">
                          {t.key}
                        </Link>
                      </td>
                      <td className="px-3 py-3 font-title text-title-sm text-on-surface">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link href={`/tasks/${t.id}`} className="hover:text-primary">
                            {t.title}
                          </Link>
                          {overdue && <OverdueBadge />}
                          {completedLate && <CompletedLateBadge />}
                        </div>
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
                      {showEstimate && (
                        <td className="px-3 py-3 font-mono text-mono-sm tabular-nums">{t.estimateHours ?? 0}h</td>
                      )}
                      <td className="px-3 py-3 tabular-nums text-text-secondary whitespace-nowrap">
                        {formatScheduleDateTimeAddis(t.dueAt, t.dueDate)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        ))
      )}
    </AppShell>
  );
}
