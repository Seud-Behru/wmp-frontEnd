'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Layers, Plus } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { AppShell } from '@/components/layout/AppShell';
import { CompletedLateBadge, OverdueBadge, StatusBadge, TASK_STATUS_LABELS } from '@/components/ui/Badges';
import { ApiClientError } from '@/lib/api/client';
import { queryKeys } from '@/lib/api/queryKeys';
import {
  getActiveAssignees,
  isTaskCompletedLate,
  isTaskOverdue,
  tasksApi,
} from '@/lib/api/tasks';
import { canAssignOthers, hasPermission } from '@/lib/auth/permissions';
import { useAuthSession } from '@/lib/auth/tokenStore';
import { useFeedbackStore } from '@/lib/feedback/feedbackStore';

export default function SubtasksManagementPage() {
  const params = useParams<{ id: string }>();
  const taskId = params.id;
  const queryClient = useQueryClient();
  const authUser = useAuthSession((s) => s.user);
  const permissions = useAuthSession((s) => s.permissions);
  const pushToast = useFeedbackStore((s) => s.pushToast);

  const canCreate = hasPermission(permissions, 'tasks', 'create');
  const canAssign = canAssignOthers(permissions);

  const parentQuery = useQuery({
    queryKey: queryKeys.task(taskId),
    queryFn: () => tasksApi.getById(taskId),
    enabled: Boolean(taskId),
  });

  const parent = parentQuery.data;

  const projectTasksQuery = useQuery({
    queryKey: queryKeys.tasks({ projectId: parent?.projectId, pageSize: 100 }),
    queryFn: () => tasksApi.list({ projectId: parent!.projectId, page: 1, pageSize: 100 }),
    enabled: Boolean(parent?.projectId),
  });

  const [title, setTitle] = useState('');
  const [targetParentId, setTargetParentId] = useState<string>(taskId);

  const tasks = projectTasksQuery.data?.items ?? [];

  const createMutation = useMutation({
    mutationFn: () => {
      if (!parent?.projectId) throw new Error('Missing project');
      const targetTask = tasks.find((t) => t.id === targetParentId) ?? parent;
      const activeIds = canAssign
        ? getActiveAssignees(targetTask)
        .map((a) => a.userId)
        .filter((id): id is string => Boolean(id))
        : [];
      const fallbackUserId = activeIds[0] ?? authUser?.id;

      return tasksApi.create({
        projectId: parent.projectId,
        parentId: targetParentId,
        title: title.trim(),
        description: `Subtask under ${targetTask.key ?? parent.key}`,
        priority: 'MEDIUM',
        status: 'TODO',
        assign:
          activeIds.length > 1
            ? { mode: 'SELECTED', userIds: activeIds, includeLateJoiners: false }
            : { mode: 'ONE', userId: fallbackUserId, includeLateJoiners: false },
      });
    },
    onSuccess: (created) => {
      setTitle('');
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.task(taskId) });
      pushToast({ kind: 'success', title: `Subtask ${created.key ?? ''} created` });
    },
    onError: (err) => {
      pushToast({
        kind: 'error',
        title: err instanceof ApiClientError ? err.title : 'Could not create subtask.',
      });
    },
  });

  if (parentQuery.isLoading) {
    return (
      <AppShell breadcrumb={['Subtasks']}>
        <LoadingState message="Loading subtask hierarchy..." />
      </AppShell>
    );
  }

  if (parentQuery.isError || !parent) {
    return (
      <AppShell breadcrumb={['Subtasks']}>
        <EmptyState
          title="Parent task not found"
          description={parentQuery.error instanceof ApiClientError ? parentQuery.error.title : 'Could not load task.'}
          action={
            <Link href="/my-tasks" className="h-9 px-4 rounded bg-primary text-on-primary font-label text-label-md inline-flex items-center">
              Return to My Tasks
            </Link>
          }
        />
      </AppShell>
    );
  }

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || createMutation.isPending) return;
    createMutation.mutate();
  };

  const renderBranch = (parentId: string, depth: number) => {
    if (depth > 5) return null;
    const children = tasks.filter((t) => t.parentId === parentId && !t.archivedAt);
    if (children.length === 0) return null;
    return (
      <div
        className={
          depth > 1 ? 'pl-6 border-l border-border ml-3 mt-2 flex flex-col gap-2' : 'flex flex-col gap-2'
        }
      >
        {children.map((child) => {
          const pct = Math.round(child.progress ?? 0);
          return (
            <div key={child.id} className="bg-surface border border-border rounded-md p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="px-1.5 py-0.5 rounded bg-surface-subtle font-mono text-label-sm text-text-secondary">
                    L{depth}
                  </span>
                  <Link href={`/tasks/${child.id}`} className="font-mono text-mono-sm text-primary hover:underline">
                    {child.key}
                  </Link>
                  <span className="font-title text-title-sm text-on-surface truncate">{child.title}</span>
                  {isTaskOverdue(child) && <OverdueBadge />}
                  {isTaskCompletedLate(child) && <CompletedLateBadge />}
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-label-sm text-text-secondary tabular-nums">{pct}%</span>
                  <StatusBadge
                    label={TASK_STATUS_LABELS[child.status ?? 'TODO'] ?? child.status}
                    category={child.status}
                  />
                  {canCreate && depth < 5 && child.id && (
                    <button
                      type="button"
                      onClick={() => setTargetParentId(child.id!)}
                      className="px-2 py-1 rounded border border-border text-label-sm text-primary hover:bg-surface-subtle"
                    >
                      + Child
                    </button>
                  )}
                </div>
              </div>
              {child.id && renderBranch(child.id, depth + 1)}
            </div>
          );
        })}
      </div>
    );
  };

  const rolledUp = Math.round(parent.progress ?? 0);
  const selectedTarget = tasks.find((t) => t.id === targetParentId) ?? parent;

  return (
    <AppShell breadcrumb={[parent.key ?? 'Task', 'Subtasks']}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            href={`/tasks/${parent.id}`}
            className="inline-flex items-center gap-1 font-label text-label-md text-text-secondary hover:text-on-surface mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to {parent.key}
          </Link>
          <h1 className="font-headline text-headline-lg text-on-surface">{parent.title}</h1>
          <p className="font-body text-body-sm text-text-secondary mt-0.5">
            Subtask Hierarchy (Max 5 Levels) · Rolled-up progress:{' '}
            <strong className="tabular-nums">{rolledUp}%</strong>
          </p>
        </div>
      </div>

      {canCreate && (
        <form onSubmit={handleAdd} className="bg-surface border border-border rounded-md p-4 flex flex-wrap items-center gap-3">
          <Layers className="w-4 h-4 text-primary shrink-0" />
          <span className="font-label text-label-md text-text-secondary">
            Parent: <strong className="font-mono text-on-surface">{selectedTarget.key ?? parent.key}</strong>
          </span>
          {targetParentId !== taskId && (
            <button
              type="button"
              onClick={() => setTargetParentId(taskId)}
              className="text-label-sm text-primary hover:underline"
            >
              Reset to {parent.key}
            </button>
          )}
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="New subtask title..."
            className="flex-1 min-w-[220px] h-9 px-3 rounded border border-border-strong bg-surface text-body-sm"
          />
          <button
            type="submit"
            disabled={createMutation.isPending || !title.trim()}
            className="h-9 px-4 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md inline-flex items-center gap-1.5 disabled:opacity-60"
          >
            <Plus className="w-4 h-4" />
            {createMutation.isPending ? 'Adding...' : 'Add Subtask'}
          </button>
        </form>
      )}

      <div>
        {projectTasksQuery.isLoading ? (
          <LoadingState message="Loading subtasks..." />
        ) : (
          renderBranch(parent.id!, 1) ?? (
            <EmptyState
              title="No subtasks yet"
              description="Break larger deliverables down into subtasks (up to 5 hierarchy levels)."
            />
          )
        )}
      </div>
    </AppShell>
  );
}
