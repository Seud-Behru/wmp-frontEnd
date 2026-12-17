'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, AlertTriangle, Plus, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { AppShell } from '@/components/layout/AppShell';
import { ProjectTabsHeader } from '@/components/projects/ProjectTabsHeader';
import {
  AvatarCircle,
  CompletedLateBadge,
  OverdueBadge,
  PriorityBadge,
} from '@/components/ui/Badges';
import { ApiClientError } from '@/lib/api/client';
import { projectsApi } from '@/lib/api/projects';
import { queryKeys } from '@/lib/api/queryKeys';
import {
  getActiveAssignees,
  getUserInitials,
  isTaskCompletedLate,
  isTaskOverdue,
  tasksApi,
} from '@/lib/api/tasks';
import { hasPermission } from '@/lib/auth/permissions';
import { useAuthSession } from '@/lib/auth/tokenStore';
import { useFeedbackStore } from '@/lib/feedback/feedbackStore';
import { formatScheduleDateTimeAddis } from '@/lib/utils/dates';

const BOARD_COLUMNS = [
  { id: 'TODO', name: 'To Do' },
  { id: 'IN_PROGRESS', name: 'In Progress' },
  { id: 'BLOCKED', name: 'Blocked' },
  { id: 'DONE', name: 'Done' },
] as const;

export default function ProjectKanbanBoardPage() {
  const params = useParams<{ id: string }>();
  const projectId = params.id;
  const queryClient = useQueryClient();
  const permissions = useAuthSession((s) => s.permissions);
  const pushToast = useFeedbackStore((s) => s.pushToast);

  const canCreate = hasPermission(permissions, 'tasks', 'create');
  const canUpdate = hasPermission(permissions, 'tasks', 'update');

  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [conflictNotice, setConflictNotice] = useState<string | null>(null);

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

  const moveMutation = useMutation({
    mutationFn: ({ taskId, status, version }: { taskId: string; status: string; version?: number }) =>
      tasksApi.update(taskId, { status, version }),
    onSuccess: () => {
      setErrorMsg(null);
      setConflictNotice(null);
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['myTasks'] });
    },
    onError: (err) => {
      if (err instanceof ApiClientError && err.status === 409) {
        setConflictNotice('This was changed by someone else. Reload?');
      } else {
        const msg = err instanceof ApiClientError ? err.title : 'Could not move task.';
        setErrorMsg(msg);
        pushToast({ kind: 'error', title: msg });
      }
    },
  });

  if (projectQuery.isLoading || tasksQuery.isLoading) {
    return (
      <AppShell breadcrumb={['Projects', 'Board']}>
        <LoadingState message="Loading project board..." />
      </AppShell>
    );
  }

  if (projectQuery.isError || !projectQuery.data) {
    return (
      <AppShell breadcrumb={['Projects', 'Board']}>
        <EmptyState
          title="Project not found"
          description={projectQuery.error instanceof ApiClientError ? projectQuery.error.title : 'Could not load project.'}
        />
      </AppShell>
    );
  }

  const project = projectQuery.data;
  const projectTasks = (tasksQuery.data?.items ?? []).filter((t) => !t.archivedAt);

  const handleMove = (taskId: string, nextStatus: string, version?: number) => {
    if (!canUpdate || moveMutation.isPending) return;
    setErrorMsg(null);
    setConflictNotice(null);
    moveMutation.mutate({ taskId, status: nextStatus, version });
  };

  return (
    <AppShell breadcrumb={['Projects', project.name ?? 'Project', 'Board']}>
      <ProjectTabsHeader project={project} />

      <div className="flex items-center justify-between gap-3">
        <p className="font-body text-body-sm text-text-secondary">
          {projectTasks.length} active {projectTasks.length === 1 ? 'task' : 'tasks'} across workflow columns.
        </p>
        {canCreate && (
          <Link
            href={`/tasks/new?projectId=${project.id}`}
            className="h-9 px-3.5 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> New task
          </Link>
        )}
      </div>

      {conflictNotice && (
        <div
          role="alert"
          className="p-3 rounded border border-warning bg-warning-tint text-on-warning-tint font-label text-label-md flex flex-wrap items-center justify-between gap-2"
        >
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {conflictNotice}
          </span>
          <button
            type="button"
            onClick={() => {
              setConflictNotice(null);
              tasksQuery.refetch();
            }}
            className="h-8 px-3 rounded bg-surface border border-border-strong font-label text-label-sm text-on-surface inline-flex items-center gap-1"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Reload
          </button>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="p-3 rounded border border-danger bg-danger-tint text-on-danger-tint font-label text-label-md flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {projectTasks.length === 0 ? (
        <EmptyState
          title="No tasks in this project yet"
          description="Create your first task to track progress on the Kanban board."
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
        <div className="flex gap-gutter-md overflow-x-auto pb-4">
          {BOARD_COLUMNS.map((col) => {
            const colTasks = projectTasks.filter((t) => (t.status ?? 'TODO') === col.id);

            return (
              <section
                key={col.id}
                onDragOver={(e) => {
                  if (canUpdate) e.preventDefault();
                }}
                onDrop={() => {
                  if (draggedTaskId && canUpdate) {
                    const dragged = projectTasks.find((t) => t.id === draggedTaskId);
                    if (dragged && (dragged.status ?? 'TODO') !== col.id) {
                      handleMove(draggedTaskId, col.id, dragged.version);
                    }
                    setDraggedTaskId(null);
                  }
                }}
                className="w-[290px] shrink-0 bg-surface-subtle border border-border rounded-md p-3 flex flex-col gap-2.5 min-h-[420px]"
              >
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <h2 className="font-title text-title-sm text-on-surface">{col.name}</h2>
                    <span className="px-2 py-0.5 rounded-full bg-surface border border-border font-mono text-label-sm tabular-nums">
                      {colTasks.length}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  {colTasks.map((t) => {
                    const active = getActiveAssignees(t);
                    const firstAssignee = active[0];
                    const overdue = isTaskOverdue(t);
                    const completedLate = isTaskCompletedLate(t);

                    return (
                      <div
                        key={t.id}
                        draggable={canUpdate}
                        onDragStart={() => t.id && setDraggedTaskId(t.id)}
                        className={`bg-surface border border-border rounded-md p-3 flex flex-col gap-2 ${
                          canUpdate ? 'cursor-grab active:cursor-grabbing hover:border-border-strong' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <Link href={`/tasks/${t.id}`} className="font-mono text-mono-sm text-primary hover:underline">
                            {t.key}
                          </Link>
                          <PriorityBadge priority={t.priority} />
                        </div>
                        <Link
                          href={`/tasks/${t.id}`}
                          className="font-title text-title-sm text-on-surface hover:text-primary"
                        >
                          {t.title}
                        </Link>
                        {(overdue || completedLate) && (
                          <div className="flex flex-wrap gap-1">
                            {overdue && <OverdueBadge />}
                            {completedLate && <CompletedLateBadge />}
                          </div>
                        )}
                        <div className="flex items-center justify-between pt-1 border-t border-border text-label-sm text-text-secondary">
                          <div className="flex items-center gap-1.5">
                            {firstAssignee && (
                              <AvatarCircle initials={getUserInitials(firstAssignee.fullName)} size="sm" />
                            )}
                            <span>{active.length}</span>
                          </div>
                          <span className="tabular-nums text-right truncate">
                            {formatScheduleDateTimeAddis(t.dueAt, t.dueDate)}
                          </span>
                        </div>
                        {canUpdate && t.id && (
                          <select
                            aria-label={`Move ${t.key}`}
                            value={t.status ?? 'TODO'}
                            disabled={moveMutation.isPending}
                            onChange={(e) => {
                              if (e.target.value !== (t.status ?? 'TODO')) {
                                handleMove(t.id!, e.target.value, t.version);
                              }
                            }}
                            className="h-7 px-2 rounded border border-border bg-surface-subtle text-label-sm"
                          >
                            {BOARD_COLUMNS.map((s) => (
                              <option key={s.id} value={s.id}>
                                Move to: {s.name}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}
