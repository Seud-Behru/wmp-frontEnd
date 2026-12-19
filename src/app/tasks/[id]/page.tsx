'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  AlertTriangle,
  Archive,
  ArrowLeft,
  CheckSquare,
  Clock,
  Copy,
  Edit3,
  History,
  Layers,
  MessageSquare,
  RefreshCw,
  Send,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { AppShell } from '@/components/layout/AppShell';
import {
  AvatarCircle,
  CompletedLateBadge,
  OverdueBadge,
  PriorityBadge,
  StatusBadge,
  TASK_STATUS_LABELS,
} from '@/components/ui/Badges';
import { QuickWorkLogModal } from '@/components/worklogs/QuickWorkLogModal';
import { ApiClientError } from '@/lib/api/client';
import { projectsApi } from '@/lib/api/projects';
import { queryKeys } from '@/lib/api/queryKeys';
import {
  getActiveAssignees,
  getDaysUntilDue,
  getUserInitials,
  isAssigneeCompletedLate,
  isTaskCompletedLate,
  isTaskDueSoon,
  isTaskOverdue,
  tasksApi,
} from '@/lib/api/tasks';
import { worklogsApi } from '@/lib/api/worklogs';
import { canAssignOthers, hasPermission } from '@/lib/auth/permissions';
import { useAuthSession } from '@/lib/auth/tokenStore';
import { useFeedbackStore } from '@/lib/feedback/feedbackStore';
import { formatCalendarDate, formatScheduleDateTimeAddis, formatTimestampAddis } from '@/lib/utils/dates';

export default function TaskDetailsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const taskId = params.id;
  const queryClient = useQueryClient();
  const authUser = useAuthSession((s) => s.user);
  const permissions = useAuthSession((s) => s.permissions);
  const pushToast = useFeedbackStore((s) => s.pushToast);

  const canCreate = hasPermission(permissions, 'tasks', 'create');
  const canUpdate = hasPermission(permissions, 'tasks', 'update');
  const canDelete = hasPermission(permissions, 'tasks', 'delete');
  const canAssign = canAssignOthers(permissions);

  const [newCheck, setNewCheck] = useState('');
  const [newComment, setNewComment] = useState('');
  const [statusError, setStatusError] = useState<string | null>(null);
  const [conflictNotice, setConflictNotice] = useState<string | null>(null);
  const [archiveConfirm, setArchiveConfirm] = useState(false);
  const [confirmDeleteCheckId, setConfirmDeleteCheckId] = useState<string | null>(null);
  const [logModalOpen, setLogModalOpen] = useState(false);

  const taskQuery = useQuery({
    queryKey: queryKeys.task(taskId),
    queryFn: () => tasksApi.getById(taskId),
    enabled: Boolean(taskId),
  });

  const task = taskQuery.data;

  const projectQuery = useQuery({
    queryKey: queryKeys.project(task?.projectId ?? 'none'),
    queryFn: () => projectsApi.getById(task!.projectId!),
    enabled: Boolean(task?.projectId),
  });

  const projectTasksQuery = useQuery({
    queryKey: queryKeys.tasks({ projectId: task?.projectId, pageSize: 100 }),
    queryFn: () => tasksApi.list({ projectId: task!.projectId, page: 1, pageSize: 100 }),
    enabled: Boolean(task?.projectId),
  });

  const checklistsQuery = useQuery({
    queryKey: queryKeys.taskChecklists(taskId),
    queryFn: () => tasksApi.listChecklists(taskId),
    enabled: Boolean(taskId),
  });

  const commentsQuery = useQuery({
    queryKey: queryKeys.taskComments(taskId),
    queryFn: () => tasksApi.listComments(taskId, 1, 50),
    enabled: Boolean(taskId),
  });

  const activityQuery = useQuery({
    queryKey: queryKeys.taskActivity(taskId),
    queryFn: () => tasksApi.listActivity(taskId, 1, 30),
    enabled: Boolean(taskId),
  });

  const historyQuery = useQuery({
    queryKey: queryKeys.taskHistory(taskId),
    queryFn: () => tasksApi.listHistory(taskId, 1, 30),
    enabled: Boolean(taskId),
  });

  const workLogsQuery = useQuery({
    queryKey: queryKeys.workLogs({ taskId, page: 1, pageSize: 20 }),
    queryFn: () => worklogsApi.list({ taskId, page: 1, pageSize: 20 }),
    enabled: Boolean(taskId),
  });

  const refreshTaskAll = () => {
    setConflictNotice(null);
    setStatusError(null);
    queryClient.invalidateQueries({ queryKey: queryKeys.task(taskId) });
    queryClient.invalidateQueries({ queryKey: queryKeys.taskChecklists(taskId) });
    queryClient.invalidateQueries({ queryKey: queryKeys.taskComments(taskId) });
    queryClient.invalidateQueries({ queryKey: queryKeys.taskActivity(taskId) });
    queryClient.invalidateQueries({ queryKey: queryKeys.taskHistory(taskId) });
    queryClient.invalidateQueries({ queryKey: ['work-logs'] });
    queryClient.invalidateQueries({ queryKey: ['tasks'] });
    queryClient.invalidateQueries({ queryKey: ['me', 'tasks'] });
  };

  const updateStatusMutation = useMutation({
    mutationFn: (nextStatus: string) =>
      tasksApi.update(taskId, {
        status: nextStatus,
        version: task?.version,
      }),
    onSuccess: () => {
      setConflictNotice(null);
      setStatusError(null);
      refreshTaskAll();
      pushToast({ kind: 'success', title: 'Task status updated' });
    },
    onError: (err) => {
      if (err instanceof ApiClientError && err.status === 409) {
        setConflictNotice('This was changed by someone else. Reload?');
      } else {
        setStatusError(err instanceof ApiClientError ? err.title : 'Could not update task status.');
      }
    },
  });

  const assigneeStatusMutation = useMutation({
    mutationFn: ({ userId, status, progress }: { userId: string; status: string; progress?: number }) =>
      tasksApi.updateAssigneeStatus(taskId, userId, { status, progress }),
    onSuccess: () => {
      refreshTaskAll();
      pushToast({ kind: 'success', title: 'Progress updated' });
    },
    onError: (err) => {
      pushToast({ kind: 'error', title: err instanceof ApiClientError ? err.title : 'Could not update progress.' });
    },
  });

  const addChecklistMutation = useMutation({
    mutationFn: (title: string) => tasksApi.createChecklist(taskId, { title }),
    onSuccess: () => {
      setNewCheck('');
      queryClient.invalidateQueries({ queryKey: queryKeys.taskChecklists(taskId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.task(taskId) });
    },
    onError: (err) => {
      pushToast({ kind: 'error', title: err instanceof ApiClientError ? err.title : 'Could not add checklist item.' });
    },
  });

  const toggleChecklistMutation = useMutation({
    mutationFn: ({ itemId, isDone }: { itemId: string; isDone: boolean }) =>
      tasksApi.updateChecklist(taskId, itemId, { isDone }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.taskChecklists(taskId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.task(taskId) });
    },
    onError: (err) => {
      pushToast({ kind: 'error', title: err instanceof ApiClientError ? err.title : 'Could not update checklist item.' });
    },
  });

  const deleteChecklistMutation = useMutation({
    mutationFn: (itemId: string) => tasksApi.deleteChecklist(taskId, itemId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.taskChecklists(taskId) });
    },
    onError: (err) => {
      pushToast({ kind: 'error', title: err instanceof ApiClientError ? err.title : 'Could not delete checklist item.' });
    },
  });

  const addCommentMutation = useMutation({
    mutationFn: (body: string) => tasksApi.createComment(taskId, { body }),
    onSuccess: () => {
      setNewComment('');
      queryClient.invalidateQueries({ queryKey: queryKeys.taskComments(taskId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.taskActivity(taskId) });
    },
    onError: (err) => {
      pushToast({ kind: 'error', title: err instanceof ApiClientError ? err.title : 'Could not post comment.' });
    },
  });

  const cloneMutation = useMutation({
    mutationFn: () => {
      if (!task?.projectId) throw new Error('Missing project');
      const activeIds = getActiveAssignees(task)
        .map((a) => a.userId)
        .filter((id): id is string => Boolean(id));
      const cloneAssigneeIds = canAssign ? activeIds : authUser?.id ? [authUser.id] : [];
      return tasksApi.create({
        projectId: task.projectId,
        milestoneId: task.milestoneId || undefined,
        title: `${task.title} (Copy)`,
        description: task.description || undefined,
        priority: task.priority ?? 'MEDIUM',
        status: 'TODO',
        startAt: task.startAt || undefined,
        dueAt: task.dueAt || undefined,
        startDate: task.startDate || undefined,
        dueDate: task.dueDate || undefined,
        estimateHours: task.estimateHours || undefined,
        assign:
          cloneAssigneeIds.length > 0
            ? { mode: 'SELECTED', userIds: cloneAssigneeIds, includeLateJoiners: false }
            : canAssign && task.sourceRefId && task.assignMode
              ? {
                  mode: task.assignMode,
                  targetId: task.sourceRefId,
                  includeLateJoiners: Boolean(task.includeLateJoiners),
                }
              : { mode: 'ONE', userId: authUser?.id, includeLateJoiners: false },
      });
    },
    onSuccess: (cloned) => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      pushToast({ kind: 'success', title: `Cloned to ${cloned.key ?? 'new task'}` });
      router.push(`/tasks/${cloned.id}`);
    },
    onError: (err) => {
      pushToast({ kind: 'error', title: err instanceof ApiClientError ? err.title : 'Could not clone task.' });
    },
  });

  const archiveMutation = useMutation({
    mutationFn: () => tasksApi.archive(taskId),
    onSuccess: () => {
      setArchiveConfirm(false);
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['myTasks'] });
      pushToast({ kind: 'success', title: 'Task archived' });
      router.push(task?.projectId ? `/projects/${task.projectId}/list` : '/my-tasks');
    },
    onError: (err) => {
      setArchiveConfirm(false);
      pushToast({ kind: 'error', title: err instanceof ApiClientError ? err.title : 'Could not archive task.' });
    },
  });

  if (taskQuery.isLoading) {
    return (
      <AppShell breadcrumb={['Tasks', 'Loading']}>
        <LoadingState message="Loading task details..." />
      </AppShell>
    );
  }

  if (taskQuery.isError || !task) {
    return (
      <AppShell breadcrumb={['Tasks', 'Not found']}>
        <EmptyState
          title="Task not found"
          description={
            taskQuery.error instanceof ApiClientError
              ? taskQuery.error.title
              : 'This task could not be found or you may not have access to it.'
          }
          action={
            <Link
              href="/my-tasks"
              className="h-9 px-4 rounded bg-primary text-on-primary font-label text-label-md inline-flex items-center"
            >
              Return to My Tasks
            </Link>
          }
        />
      </AppShell>
    );
  }

  const project = projectQuery.data;
  const subtasks = (projectTasksQuery.data?.items ?? []).filter((t) => t.parentId === task.id && !t.archivedAt);
  const checklist = checklistsQuery.data ?? [];
  const comments = commentsQuery.data?.items ?? [];
  const activity = activityQuery.data?.items ?? [];
  const history = historyQuery.data?.items ?? [];
  const taskWorkLogs = workLogsQuery.data?.items ?? [];

  const activeAssignees = getActiveAssignees(task);
  const withdrawnAssignees = (task.assignees ?? []).filter((a) => Boolean(a.withdrawnAt) || a.status === 'WITHDRAWN');
  const isAssignedToMe = Boolean(authUser?.id && activeAssignees.some((a) => a.userId === authUser.id));

  const overdue = isTaskOverdue(task);
  const completedLate = isTaskCompletedLate(task);
  const daysUntilDue = getDaysUntilDue(task);
  const dueSoon = !overdue && isTaskDueSoon(task);

  return (
    <AppShell breadcrumb={[project?.name ?? task.projectKey ?? 'Project', task.key ?? 'Task']}>
      {/* Top Action Header */}
      <div className="flex flex-wrap items-start justify-between gap-gutter-md">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <Link
              href={task.projectId ? `/projects/${task.projectId}/list` : '/my-tasks'}
              className="inline-flex items-center gap-1 font-label text-label-md text-text-secondary hover:text-on-surface"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> {project?.key ?? 'Tasks'}
            </Link>
            <span className="text-text-muted">/</span>
            <span className="font-mono text-mono-sm text-primary">{task.key}</span>
            {overdue && <OverdueBadge />}
            {completedLate && <CompletedLateBadge />}
          </div>
          <h1 className="font-headline text-headline-lg text-on-surface">{task.title}</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAssignedToMe && (
            <button
              type="button"
              onClick={() => setLogModalOpen(true)}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md"
            >
              <Clock className="w-4 h-4" />
              <span>Log work</span>
            </button>
          )}
          <Link
            href={`/tasks/${task.id}/subtasks`}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-md text-on-surface"
          >
            <Layers className="w-4 h-4" />
            <span>Subtasks ({subtasks.length})</span>
          </Link>
          {canUpdate && (
            <Link
              href={`/tasks/${task.id}/edit`}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-md text-on-surface"
            >
              <Edit3 className="w-4 h-4" />
              <span>Edit</span>
            </Link>
          )}
          {canCreate && (
            <button
              type="button"
              onClick={() => cloneMutation.mutate()}
              disabled={cloneMutation.isPending}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-md text-on-surface disabled:opacity-60"
            >
              <Copy className="w-4 h-4" />
              <span>{cloneMutation.isPending ? 'Cloning...' : 'Clone'}</span>
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={() => setArchiveConfirm(true)}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded border border-danger/40 bg-surface hover:bg-danger-tint font-label text-label-md text-danger"
            >
              <Archive className="w-4 h-4" />
              <span>Archive</span>
            </button>
          )}
        </div>
      </div>

      {/* Deadline warning for assignees */}
      {isAssignedToMe && (overdue || dueSoon) && (
        <div
          role="status"
          className="p-3 rounded-md border border-warning bg-warning-tint text-on-warning-tint font-label text-label-md flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>
            {overdue
              ? `This task is past its deadline (${formatScheduleDateTimeAddis(task.dueAt, task.dueDate)}). Submit your work or coordinate with your lead as soon as possible.`
              : daysUntilDue === 0
                ? `This task is due today (${formatScheduleDateTimeAddis(task.dueAt, task.dueDate)}).`
                : `Upcoming deadline: due on ${formatScheduleDateTimeAddis(task.dueAt, task.dueDate)}.`}
          </span>
        </div>
      )}

      {conflictNotice && (
        <div
          role="alert"
          className="p-3 rounded-md border border-warning bg-warning-tint text-on-warning-tint font-label text-label-md flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{conflictNotice}</span>
          </div>
          <button
            type="button"
            onClick={refreshTaskAll}
            className="h-8 px-3 rounded bg-surface border border-border-strong font-label text-label-sm text-on-surface inline-flex items-center gap-1.5 hover:bg-surface-subtle"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Reload
          </button>
        </div>
      )}

      {statusError && (
        <div
          role="alert"
          className="p-3 rounded-md border border-danger bg-danger-tint text-on-danger-tint font-label text-label-md flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{statusError}</span>
        </div>
      )}

      {/* Main 2-column layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <div className="lg:col-span-8 flex flex-col gap-gutter-md">
          {/* Description */}
          <section className="bg-surface border border-border rounded-md p-gutter-lg">
            <h2 className="font-title text-title-md text-on-surface mb-2">Description</h2>
            <p className="font-body text-body-md text-on-surface leading-relaxed whitespace-pre-wrap">
              {task.description?.trim() ? task.description : 'No description provided.'}
            </p>
          </section>

          {/* Checklist */}
          <section className="bg-surface border border-border rounded-md p-gutter-lg">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-title text-title-md text-on-surface flex items-center gap-2">
                <CheckSquare className="w-4 h-4 text-primary" />
                <span>
                  Checklist ({checklist.filter((c) => c.isDone).length}/{checklist.length})
                </span>
              </h2>
            </div>
            <div className="flex flex-col gap-2">
              {checklist.length === 0 ? (
                <p className="text-body-sm text-text-secondary">No checklist items yet.</p>
              ) : (
                checklist.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 p-2 rounded hover:bg-surface-subtle"
                  >
                    <label className="flex items-center gap-2.5 cursor-pointer flex-1 min-w-0">
                      <input
                        type="checkbox"
                        checked={Boolean(item.isDone)}
                        disabled={!canUpdate && !isAssignedToMe}
                        onChange={() =>
                          item.id &&
                          toggleChecklistMutation.mutate({ itemId: item.id, isDone: !item.isDone })
                        }
                        className="w-4 h-4 rounded-sm border-border-strong text-primary"
                      />
                      <span
                        className={`font-body text-body-sm truncate ${
                          item.isDone ? 'line-through text-text-muted' : 'text-on-surface'
                        }`}
                      >
                        {item.title}
                      </span>
                    </label>
                    {canUpdate && item.id && (
                      confirmDeleteCheckId === item.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              deleteChecklistMutation.mutate(item.id!);
                              setConfirmDeleteCheckId(null);
                            }}
                            className="px-2 py-0.5 rounded bg-danger text-on-danger font-label text-label-sm"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCheckId(null)}
                            className="px-2 py-0.5 rounded border border-border-strong font-label text-label-sm"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Remove ${item.title}`}
                          onClick={() => setConfirmDeleteCheckId(item.id!)}
                          className="p-1 text-text-muted hover:text-danger rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )
                    )}
                  </div>
                ))
              )}

              {(canUpdate || isAssignedToMe) && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newCheck.trim() || addChecklistMutation.isPending) return;
                    addChecklistMutation.mutate(newCheck.trim());
                  }}
                  className="flex items-center gap-2 mt-2"
                >
                  <input
                    type="text"
                    value={newCheck}
                    onChange={(e) => setNewCheck(e.target.value)}
                    placeholder="Add checklist item..."
                    className="flex-1 h-9 px-3 rounded border border-border-strong bg-surface text-body-sm"
                  />
                  <button
                    type="submit"
                    disabled={addChecklistMutation.isPending || !newCheck.trim()}
                    className="h-9 px-3 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-sm disabled:opacity-60"
                  >
                    {addChecklistMutation.isPending ? 'Adding...' : 'Add'}
                  </button>
                </form>
              )}
            </div>
          </section>

          {/* Subtasks */}
          <section className="bg-surface border border-border rounded-md overflow-hidden">
            <div className="px-gutter-lg py-3 border-b border-border flex items-center justify-between">
              <h2 className="font-title text-title-md text-on-surface">Subtasks ({subtasks.length})</h2>
              <Link
                href={`/tasks/${task.id}/subtasks`}
                className="font-label text-label-md text-primary hover:underline"
              >
                Manage hierarchy
              </Link>
            </div>
            {subtasks.length === 0 ? (
              <div className="p-4 text-body-sm text-text-secondary">No subtasks created yet.</div>
            ) : (
              <div className="divide-y divide-border">
                {subtasks.map((sub) => (
                  <Link
                    key={sub.id}
                    href={`/tasks/${sub.id}`}
                    className="px-gutter-lg py-2.5 flex items-center justify-between gap-2 hover:bg-surface-subtle"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-mono-sm text-primary">{sub.key}</span>
                      <span className="font-body text-body-sm text-on-surface truncate">{sub.title}</span>
                    </div>
                    <StatusBadge
                      label={TASK_STATUS_LABELS[sub.status ?? 'TODO'] ?? sub.status}
                      category={sub.status}
                    />
                  </Link>
                ))}
              </div>
            )}
          </section>

          {/* Comments & Discussion */}
          <section className="bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-3">
            <h2 className="font-title text-title-md text-on-surface flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-primary" />
              <span>Comments ({comments.length})</span>
            </h2>
            {comments.length === 0 ? (
              <p className="font-body text-body-sm text-text-secondary">No comments yet. Start the discussion below.</p>
            ) : (
              <div className="flex flex-col gap-3">
                {comments.map((c) => (
                  <div key={c.id} className="p-3 rounded border border-border bg-background">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-title text-title-sm text-on-surface">{c.authorName || 'User'}</span>
                      <span className="font-mono text-label-sm text-text-muted">
                        {formatTimestampAddis(c.createdAt)}
                      </span>
                    </div>
                    <p className="font-body text-body-sm text-on-surface whitespace-pre-wrap">{c.body}</p>
                  </div>
                ))}
              </div>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newComment.trim() || addCommentMutation.isPending) return;
                addCommentMutation.mutate(newComment.trim());
              }}
              className="flex items-center gap-2 pt-2"
            >
              <input
                type="text"
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                placeholder="Write a comment..."
                className="flex-1 h-9 px-3 rounded border border-border-strong bg-surface text-body-sm"
              />
              <button
                type="submit"
                disabled={addCommentMutation.isPending || !newComment.trim()}
                className="h-9 px-3.5 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                {addCommentMutation.isPending ? 'Posting...' : 'Post'}
              </button>
            </form>
          </section>

          {/* Recorded Work Logs */}
          <section className="bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-3">
            <h2 className="font-title text-title-md text-on-surface flex items-center gap-2">
              <Clock className="w-4 h-4 text-primary" />
              <span>Recorded Work Logs ({taskWorkLogs.length})</span>
            </h2>
            {taskWorkLogs.length === 0 ? (
              <p className="font-body text-body-sm text-text-secondary">No work logs recorded on this task yet.</p>
            ) : (
              <div className="flex flex-col gap-2">
                {taskWorkLogs.map((wl) => (
                  <div
                    key={wl.id}
                    className="p-3 rounded border border-border bg-surface-subtle/50 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="font-label text-label-md text-on-surface">
                        {wl.userName || 'Assignee'} ·{' '}
                        <span className="font-mono text-mono-sm">{wl.hours ?? 0}h</span>
                        {wl.status ? ` · ${TASK_STATUS_LABELS[wl.status] ?? wl.status}` : ''}
                      </div>
                      <p className="font-body text-body-sm text-text-secondary mt-0.5 whitespace-pre-wrap">
                        {wl.activity}
                      </p>
                      {wl.blockers && (
                        <p className="font-label text-label-sm text-danger mt-1">Blocker: {wl.blockers}</p>
                      )}
                    </div>
                    <span className="font-mono text-label-sm text-text-muted shrink-0">
                      {formatCalendarDate(wl.logDate)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Activity & History */}
          <section className="bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-3">
            <h2 className="font-title text-title-md text-on-surface flex items-center gap-2">
              <History className="w-4 h-4 text-primary" />
              <span>Activity &amp; Audit History</span>
            </h2>
            {activity.length === 0 && history.length === 0 ? (
              <p className="font-body text-body-sm text-text-secondary">No activity recorded yet.</p>
            ) : (
              <div className="flex flex-col divide-y divide-border">
                {activity.slice(0, 10).map((ev, idx) => (
                  <div
                    key={`${ev.createdAt ?? idx}-${idx}`}
                    className="py-2 text-label-sm text-text-secondary flex items-center justify-between gap-3"
                  >
                    <span className="truncate">
                      <strong className="text-on-surface">{ev.actorName || 'System'}</strong> ·{' '}
                      {ev.summary || ev.action}
                    </span>
                    <span className="font-mono text-text-muted shrink-0">
                      {formatTimestampAddis(ev.createdAt)}
                    </span>
                  </div>
                ))}
                {activity.length === 0 &&
                  history.slice(0, 10).map((h) => (
                    <div
                      key={h.id}
                      className="py-2 text-label-sm text-text-secondary flex items-center justify-between gap-3"
                    >
                      <span>{h.action}</span>
                      <span className="font-mono text-text-muted shrink-0">
                        {formatTimestampAddis(h.createdAt)}
                      </span>
                    </div>
                  ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Sidebar Metadata & Per-Assignee Status */}
        <aside className="lg:col-span-4 flex flex-col gap-gutter-md">
          <section className="bg-surface border border-border rounded-md p-gutter-md flex flex-col gap-3">
            <div>
              <span className="block font-label text-label-sm text-text-secondary mb-1">Overall Status</span>
              {canUpdate ? (
                <select
                  aria-label="Overall task status"
                  value={task.status ?? 'TODO'}
                  disabled={updateStatusMutation.isPending}
                  onChange={(e) => updateStatusMutation.mutate(e.target.value)}
                  className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface font-label text-label-md"
                >
                  <option value="TODO">To Do</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="BLOCKED">Blocked</option>
                  <option value="DONE">Done</option>
                </select>
              ) : (
                <StatusBadge
                  label={TASK_STATUS_LABELS[task.status ?? 'TODO'] ?? task.status}
                  category={task.status}
                />
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-border">
              <div>
                <span className="font-label text-label-sm text-text-secondary block">Priority</span>
                <div className="mt-1">
                  <PriorityBadge priority={task.priority} />
                </div>
              </div>
              <div>
                <span className="font-label text-label-sm text-text-secondary block">Progress</span>
                <span className="font-headline text-headline-md text-on-surface tabular-nums mt-0.5 block">
                  {Math.round(task.progress ?? 0)}%
                </span>
              </div>
              <div>
                <span className="font-label text-label-sm text-text-secondary block">Start</span>
                <span className="font-label text-label-md text-on-surface tabular-nums">
                  {formatScheduleDateTimeAddis(task.startAt, task.startDate)}
                </span>
              </div>
              <div>
                <span className="font-label text-label-sm text-text-secondary block">Deadline</span>
                <span className="font-label text-label-md text-on-surface tabular-nums">
                  {formatScheduleDateTimeAddis(task.dueAt, task.dueDate)}
                </span>
              </div>
              <div>
                <span className="font-label text-label-sm text-text-secondary block">Estimate</span>
                <span className="font-mono text-mono-sm text-on-surface tabular-nums">
                  {task.estimateHours ?? 0}h
                </span>
              </div>
              <div>
                <span className="font-label text-label-sm text-text-secondary block">Version</span>
                <span className="font-mono text-mono-sm text-text-muted tabular-nums">v{task.version ?? 1}</span>
              </div>
            </div>
          </section>

          {/* Per-Assignee Status List */}
          <section className="bg-surface border border-border rounded-md p-gutter-md flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <h2 className="font-title text-title-sm text-on-surface">
                Assignees ({activeAssignees.length})
              </h2>
              {canAssign && (
                <Link href={`/tasks/${task.id}/edit`} className="font-label text-label-sm text-primary hover:underline">
                  Change
                </Link>
              )}
            </div>
            {task.assignMode && (
              <div className="px-2.5 py-1.5 rounded bg-primary-tint text-on-primary-tint font-label text-label-sm">
                Mode: {task.assignMode} {task.includeLateJoiners ? '(+late joiners)' : ''}
              </div>
            )}
            <div className="divide-y divide-border">
              {activeAssignees.map((a) => {
                const isMe = Boolean(authUser?.id && a.userId === authUser.id);
                const late = isAssigneeCompletedLate(a, task.dueAt ?? task.dueDate);
                return (
                  <div key={a.userId} className="py-2.5 flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <AvatarCircle initials={getUserInitials(a.fullName)} highlight={isMe} size="sm" />
                        <div className="min-w-0">
                          <div className="font-label text-label-md text-on-surface truncate">
                            {a.fullName || a.email || 'Assignee'}
                            {isMe && <span className="ml-1 text-label-sm text-primary">(You)</span>}
                          </div>
                          <div className="font-label text-label-sm text-text-secondary flex flex-wrap items-center gap-1.5">
                            <span>
                              {(a.status ?? 'NOT_STARTED').replace(/_/g, ' ')} · {Math.round(a.progress ?? 0)}%
                            </span>
                            {late && <CompletedLateBadge />}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono text-label-sm text-text-muted">{a.source}</span>
                    </div>

                    {(isMe || canAssign) && a.userId && (
                      <div className="flex items-center gap-2 pl-9">
                        <select
                          aria-label={`Status for ${a.fullName ?? 'assignee'}`}
                          value={a.status ?? 'NOT_STARTED'}
                          disabled={assigneeStatusMutation.isPending}
                          onChange={(e) => {
                            const nextStatus = e.target.value;
                            const nextProgress =
                              nextStatus === 'DONE' ? 100 : nextStatus === 'NOT_STARTED' ? 0 : a.progress ?? 50;
                            assigneeStatusMutation.mutate({
                              userId: a.userId!,
                              status: nextStatus,
                              progress: nextProgress,
                            });
                          }}
                          className="h-8 px-2 rounded border border-border-strong bg-surface text-label-sm flex-1"
                        >
                          <option value="NOT_STARTED">Not Started</option>
                          <option value="IN_PROGRESS">In Progress</option>
                          <option value="BLOCKED">Blocked</option>
                          <option value="DONE">Done</option>
                        </select>
                      </div>
                    )}
                  </div>
                );
              })}

              {withdrawnAssignees.map((a) => (
                <div key={a.userId} className="py-2 flex items-center justify-between gap-2 opacity-60">
                  <span className="font-body text-body-sm">{a.fullName || a.email}</span>
                  <span className="px-1.5 py-0.5 rounded bg-surface-subtle text-label-sm">Withdrawn</span>
                </div>
              ))}
            </div>
          </section>
        </aside>
      </div>

      {/* Archive confirmation modal */}
      {archiveConfirm && (
        <div
          className="fixed inset-0 z-50 bg-on-background/30 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-3">
            <h3 className="font-title text-title-md text-on-surface">Archive {task.key}?</h3>
            <p className="font-body text-body-sm text-text-secondary">
              This archives &ldquo;{task.title}&rdquo; and removes it from active task lists.
            </p>
            <div className="flex justify-end gap-2 mt-2">
              <button
                type="button"
                onClick={() => setArchiveConfirm(false)}
                className="h-9 px-3 rounded border border-border-strong bg-surface font-label text-label-md"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={archiveMutation.isPending}
                onClick={() => archiveMutation.mutate()}
                className="h-9 px-3 rounded bg-danger text-on-danger font-label text-label-md disabled:opacity-60"
              >
                {archiveMutation.isPending ? 'Archiving...' : 'Confirm archive'}
              </button>
            </div>
          </div>
        </div>
      )}

      <QuickWorkLogModal open={logModalOpen} onClose={() => setLogModalOpen(false)} defaultTaskId={task.id} />
    </AppShell>
  );
}
