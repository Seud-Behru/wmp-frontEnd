'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, AlertTriangle, ArrowLeft, RefreshCw, Save, UserMinus } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { ForbiddenState } from '@/components/feedback/ForbiddenState';
import { AppShell } from '@/components/layout/AppShell';
import {
  AssignmentScopePicker,
  createDefaultAssignmentScopeValue,
  getAssignmentScopeError,
  toTaskAssignInput,
  type AssignmentScopePickerHandle,
  type AssignmentScopeValue,
} from '@/components/tasks/AssignmentScopePicker';
import { ApiClientError } from '@/lib/api/client';
import { projectsApi } from '@/lib/api/projects';
import { queryKeys } from '@/lib/api/queryKeys';
import {
  getActiveAssignees,
  tasksApi,
} from '@/lib/api/tasks';
import { canAssignOthers, hasPermission } from '@/lib/auth/permissions';
import { useAuthSession } from '@/lib/auth/tokenStore';
import { useFeedbackStore } from '@/lib/feedback/feedbackStore';
import {
  addisDateTimeToUtcIso,
  formatScheduleDateTimeAddis,
  utcIsoToAddisDateTimeInputs,
} from '@/lib/utils/dates';

function getProjectWindowMs(project?: {
  startAt?: string;
  startDate?: string;
  dueAt?: string;
  endDate?: string;
}): { startMs: number | null; dueMs: number | null } {
  if (!project) return { startMs: null, dueMs: null };
  let startMs: number | null = null;
  if (project.startAt) {
    const ms = new Date(project.startAt).getTime();
    if (!Number.isNaN(ms)) startMs = ms;
  } else if (project.startDate) {
    const iso = addisDateTimeToUtcIso(project.startDate.slice(0, 10), '00:00');
    if (iso) startMs = new Date(iso).getTime();
  }

  let dueMs: number | null = null;
  if (project.dueAt) {
    const ms = new Date(project.dueAt).getTime();
    if (!Number.isNaN(ms)) dueMs = ms;
  } else if (project.endDate) {
    const iso = addisDateTimeToUtcIso(project.endDate.slice(0, 10), '23:59');
    if (iso) dueMs = new Date(iso).getTime() + 59_999;
  }

  return { startMs, dueMs };
}

export default function EditTaskPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const taskId = params.id;
  const queryClient = useQueryClient();
  const permissions = useAuthSession((s) => s.permissions);
  const pushToast = useFeedbackStore((s) => s.pushToast);

  const canUpdate = hasPermission(permissions, 'tasks', 'update');
  const canAssign = canAssignOthers(permissions);

  const taskQuery = useQuery({
    queryKey: queryKeys.task(taskId),
    queryFn: () => tasksApi.getById(taskId),
    enabled: Boolean(taskId) && canUpdate,
  });

  const task = taskQuery.data;

  const projectQuery = useQuery({
    queryKey: queryKeys.project(task?.projectId ?? 'none'),
    queryFn: () => projectsApi.getById(task!.projectId!),
    enabled: Boolean(task?.projectId),
  });

  const milestonesQuery = useQuery({
    queryKey: queryKeys.projectMilestones(task?.projectId ?? 'none'),
    queryFn: () => projectsApi.listMilestones(task!.projectId!),
    enabled: Boolean(task?.projectId),
  });

  const [hydratedVersion, setHydratedVersion] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState('MEDIUM');
  const [status, setStatus] = useState('TODO');
  const [milestoneId, setMilestoneId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [startTime, setStartTime] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [dueTime, setDueTime] = useState('');
  const [startError, setStartError] = useState<string | null>(null);
  const [dueError, setDueError] = useState<string | null>(null);
  const [estimateHours, setEstimateHours] = useState('');
  const assignmentPickerRef = useRef<AssignmentScopePickerHandle>(null);
  const [assignState, setAssignState] = useState<AssignmentScopeValue>(createDefaultAssignmentScopeValue);
  const [assignmentError, setAssignmentError] = useState<string | undefined>(undefined);

  const [error, setError] = useState<string | null>(null);
  const [conflictNotice, setConflictNotice] = useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = useState<{ userId: string; name: string } | null>(null);

  useEffect(() => {
    if (!task) return;
    const stamp = `${task.id}-${task.version ?? 1}-${task.updatedAt ?? ''}`;
    if (hydratedVersion === stamp) return;

    setTitle(task.title ?? '');
    setDescription(task.description ?? '');
    setPriority(task.priority ?? 'MEDIUM');
    setStatus(task.status ?? 'TODO');
    setMilestoneId(task.milestoneId ?? '');
    const hydratedStart = utcIsoToAddisDateTimeInputs(task.startAt, task.startDate, '09:00');
    const hydratedDue = utcIsoToAddisDateTimeInputs(task.dueAt, task.dueDate, '17:00');
    setStartDate(hydratedStart.date);
    setStartTime(hydratedStart.time);
    setDueDate(hydratedDue.date);
    setDueTime(hydratedDue.time);
    setStartError(null);
    setDueError(null);
    setEstimateHours(task.estimateHours !== undefined ? String(task.estimateHours) : '');

    const activeIds = getActiveAssignees(task)
      .map((a) => a.userId)
      .filter((id): id is string => Boolean(id));

    if (task.assignMode === 'TEAM' && task.sourceRefId) {
      setAssignState({
        ...createDefaultAssignmentScopeValue(),
        scope: 'TEAM',
        teamId: task.sourceRefId,
        includeLateJoiners: Boolean(task.includeLateJoiners),
      });
    } else {
      setAssignState({
        ...createDefaultAssignmentScopeValue(),
        scope: 'INDIVIDUAL',
        userIds: activeIds,
      });
    }
    setAssignmentError(undefined);
    setHydratedVersion(stamp);
  }, [task, hydratedVersion]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!task) throw new Error('Task missing');
      const startAt =
        startDate && startTime
          ? addisDateTimeToUtcIso(startDate, startTime) ?? undefined
          : undefined;
      const dueAt =
        dueDate && dueTime
          ? addisDateTimeToUtcIso(dueDate, dueTime) ?? undefined
          : undefined;

      await tasksApi.update(taskId, {
        title: title.trim(),
        description: description.trim() || undefined,
        priority,
        status,
        milestoneId: milestoneId || undefined,
        startAt,
        dueAt,
        startDate: startDate || undefined,
        dueDate: dueDate || undefined,
        estimateHours: estimateHours ? Number(estimateHours) : undefined,
        version: task.version,
      });
      if (canAssign) {
        await tasksApi.assign(taskId, toTaskAssignInput(assignState));
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.task(taskId) });
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['myTasks'] });
      pushToast({ kind: 'success', title: 'Task updated' });
      router.push(`/tasks/${taskId}`);
    },
    onError: (err) => {
      if (err instanceof ApiClientError && err.status === 409) {
        setConflictNotice('This was changed by someone else. Reload?');
      } else {
        if (err instanceof ApiClientError && err.fieldErrors) {
          if (err.fieldErrors.startAt || err.fieldErrors.startDate) {
            setStartError(err.fieldErrors.startAt ?? err.fieldErrors.startDate ?? null);
          }
          if (err.fieldErrors.dueAt || err.fieldErrors.dueDate) {
            setDueError(err.fieldErrors.dueAt ?? err.fieldErrors.dueDate ?? null);
          }
        }
        setError(err instanceof ApiClientError ? err.title : 'Failed to update task.');
      }
    },
  });

  const removeAssigneeMutation = useMutation({
    mutationFn: (userId: string) => tasksApi.removeAssignee(taskId, userId),
    onSuccess: () => {
      setRemoveTarget(null);
      setHydratedVersion(null);
      queryClient.invalidateQueries({ queryKey: queryKeys.task(taskId) });
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      pushToast({ kind: 'success', title: 'Assignee removed' });
    },
    onError: (err) => {
      setRemoveTarget(null);
      setError(err instanceof ApiClientError ? err.title : 'Could not remove assignee.');
    },
  });

  if (permissions && !canUpdate) {
    return (
      <AppShell breadcrumb={['Tasks', 'Edit']}>
        <ForbiddenState backHref={`/tasks/${taskId}`} backLabel="Back to task" />
      </AppShell>
    );
  }

  if (taskQuery.isLoading) {
    return (
      <AppShell breadcrumb={['Tasks', 'Edit']}>
        <LoadingState message="Loading task..." />
      </AppShell>
    );
  }

  if (taskQuery.isError || !task) {
    return (
      <AppShell breadcrumb={['Tasks', 'Edit']}>
        <EmptyState
          title="Task not found"
          description={taskQuery.error instanceof ApiClientError ? taskQuery.error.title : 'Could not load task.'}
          action={
            <Link href="/my-tasks" className="h-9 px-4 rounded bg-primary text-on-primary font-label text-label-md inline-flex items-center">
              Return to My Tasks
            </Link>
          }
        />
      </AppShell>
    );
  }

  const activeAssignees = getActiveAssignees(task);
  const milestones = milestonesQuery.data?.items ?? [];
  const project = projectQuery.data;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStartError(null);
    setDueError(null);
    setAssignmentError(undefined);
    setConflictNotice(null);

    if (title.trim().length < 3) {
      setError('Task title must be at least 3 characters.');
      return;
    }

    let hasScheduleError = false;
    if (Boolean(startDate) !== Boolean(startTime)) {
      setStartError('Provide both start date and start time.');
      hasScheduleError = true;
    }
    if (Boolean(dueDate) !== Boolean(dueTime)) {
      setDueError('Provide both deadline date and time.');
      hasScheduleError = true;
    }

    const startIso = startDate && startTime ? addisDateTimeToUtcIso(startDate, startTime) : null;
    const dueIso = dueDate && dueTime ? addisDateTimeToUtcIso(dueDate, dueTime) : null;
    const startMs = startIso ? new Date(startIso).getTime() : null;
    const dueMs = dueIso ? new Date(dueIso).getTime() : null;

    if (startMs !== null && dueMs !== null && dueMs <= startMs) {
      setDueError('Deadline must be after start time.');
      hasScheduleError = true;
    }

    const { startMs: projStartMs, dueMs: projDueMs } = getProjectWindowMs(project);
    if (startMs !== null) {
      if ((projStartMs !== null && startMs < projStartMs) || (projDueMs !== null && startMs > projDueMs)) {
        setStartError('Task start must fall inside the project window.');
        hasScheduleError = true;
      }
    }
    if (dueMs !== null) {
      if ((projStartMs !== null && dueMs < projStartMs) || (projDueMs !== null && dueMs > projDueMs)) {
        setDueError('Task deadline must fall inside the project window.');
        hasScheduleError = true;
      }
    }

    if (hasScheduleError) return;

    if (canAssign) {
      const scopeError = getAssignmentScopeError(assignState, { resolveDepartmentMembers: true });
      if (scopeError) {
        setAssignmentError(scopeError);
        assignmentPickerRef.current?.focus();
        return;
      }
    }
    if (saveMutation.isPending) return;
    saveMutation.mutate();
  };

  return (
    <AppShell breadcrumb={[task.key ?? 'Task', 'Edit task']}>
      <div>
        <Link
          href={`/tasks/${task.id}`}
          className="inline-flex items-center gap-1 font-label text-label-md text-text-secondary hover:text-on-surface mb-1"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to {task.key}
        </Link>
        <h1 className="font-headline text-headline-lg text-on-surface">
          Edit {task.key} <span className="font-mono text-label-md text-text-muted">(v{task.version ?? 1})</span>
        </h1>
      </div>

      {conflictNotice && (
        <div
          role="alert"
          className="p-3 rounded-md border border-warning bg-warning-tint text-on-warning-tint font-label text-label-md flex flex-wrap items-center justify-between gap-3 max-w-[960px]"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{conflictNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setConflictNotice(null);
              setHydratedVersion(null);
              taskQuery.refetch();
            }}
            className="h-8 px-3 rounded bg-surface border border-border-strong font-label text-label-sm text-on-surface inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Reload
          </button>
        </div>
      )}

      <form onSubmit={handleSave} className="flex flex-col gap-gutter-lg max-w-[960px]">
        {error && (
          <div
            role="alert"
            className="p-3 rounded-md border border-danger bg-danger-tint text-on-danger-tint font-label text-label-md flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <section className="bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
            <h2 className="font-title text-title-md text-on-surface">
              Basic information
            </h2>
            {project && (project.startAt || project.startDate || project.dueAt || project.endDate) && (
              <span className="font-label text-label-sm text-text-secondary">
                Project window: {formatScheduleDateTimeAddis(project.startAt, project.startDate)} →{' '}
                {formatScheduleDateTimeAddis(project.dueAt, project.endDate)}
              </span>
            )}
          </div>
          <div>
            <label htmlFor="edit-title" className="block font-label text-label-md text-on-surface mb-1">
              Title
            </label>
            <input
              id="edit-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full h-9 px-3 rounded border border-border-strong bg-surface text-body-sm"
            />
          </div>
          <div>
            <label htmlFor="edit-desc" className="block font-label text-label-md text-on-surface mb-1">
              Description
            </label>
            <textarea
              id="edit-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full p-3 rounded border border-border-strong bg-surface text-body-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="edit-status" className="block font-label text-label-md text-on-surface mb-1">
                Status
              </label>
              <select
                id="edit-status"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
              >
                <option value="TODO">To Do</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="BLOCKED">Blocked</option>
                <option value="DONE">Done</option>
              </select>
            </div>
            <div>
              <label htmlFor="edit-priority" className="block font-label text-label-md text-on-surface mb-1">
                Priority
              </label>
              <select
                id="edit-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
              >
                <option value="CRITICAL">Critical</option>
                <option value="HIGH">High</option>
                <option value="MEDIUM">Medium</option>
                <option value="LOW">Low</option>
              </select>
            </div>
            <div>
              <label htmlFor="edit-estimate" className="block font-label text-label-md text-on-surface mb-1">
                Estimate (h)
              </label>
              <input
                id="edit-estimate"
                type="number"
                step="0.5"
                value={estimateHours}
                onChange={(e) => setEstimateHours(e.target.value)}
                className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface font-mono text-mono-sm tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="edit-start" className="block font-label text-label-md text-on-surface mb-1">
                Start (EAT)
              </label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  id="edit-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    setStartError(null);
                  }}
                  className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm tabular-nums"
                />
                <input
                  id="edit-start-time"
                  type="time"
                  aria-label="Start time (EAT)"
                  value={startTime}
                  onChange={(e) => {
                    setStartTime(e.target.value);
                    setStartError(null);
                  }}
                  className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm tabular-nums"
                />
              </div>
              {startError && <p className="mt-1 text-label-sm text-danger">{startError}</p>}
            </div>
            <div>
              <label htmlFor="edit-due" className="block font-label text-label-md text-on-surface mb-1">
                Deadline (EAT)
              </label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  id="edit-due"
                  type="date"
                  value={dueDate}
                  onChange={(e) => {
                    setDueDate(e.target.value);
                    setDueError(null);
                  }}
                  className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm tabular-nums"
                />
                <input
                  id="edit-due-time"
                  type="time"
                  aria-label="Deadline time (EAT)"
                  value={dueTime}
                  onChange={(e) => {
                    setDueTime(e.target.value);
                    setDueError(null);
                  }}
                  className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm tabular-nums"
                />
              </div>
              {dueError && <p className="mt-1 text-label-sm text-danger">{dueError}</p>}
            </div>
          </div>

          {milestones.length > 0 && (
            <div>
              <label htmlFor="edit-milestone" className="block font-label text-label-md text-on-surface mb-1">
                Milestone
              </label>
              <select
                id="edit-milestone"
                value={milestoneId}
                onChange={(e) => setMilestoneId(e.target.value)}
                className="w-full max-w-md h-9 px-3 rounded border border-border-strong bg-surface text-body-sm"
              >
                <option value="">No milestone</option>
                {milestones.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </section>

        {canAssign && activeAssignees.length > 0 && (
          <section className="bg-surface border border-border rounded-md p-gutter-md flex flex-col gap-2">
            <h2 className="font-title text-title-sm text-on-surface">
              Current active assignees ({activeAssignees.length})
            </h2>
            <div className="flex flex-wrap gap-2">
              {activeAssignees.map((a) => (
                <span
                  key={a.userId}
                  className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-surface-subtle border border-border text-label-sm text-on-surface"
                >
                  <span>{a.fullName || a.email || a.userId}</span>
                  {activeAssignees.length > 1 && a.userId && (
                    <button
                      type="button"
                      aria-label={`Remove ${a.fullName ?? 'assignee'}`}
                      onClick={() =>
                        setRemoveTarget({ userId: a.userId!, name: a.fullName || a.email || 'this assignee' })
                      }
                      className="text-text-muted hover:text-danger"
                    >
                      <UserMinus className="w-3.5 h-3.5" />
                    </button>
                  )}
                </span>
              ))}
            </div>
          </section>
        )}

        {canAssign && (
          <section className="flex flex-col gap-2">
            <h2 className="font-title text-title-md text-on-surface">Reassign / Update Assignment</h2>
            <AssignmentScopePicker
              ref={assignmentPickerRef}
              value={assignState}
              onChange={setAssignState}
              error={assignmentError}
              onClearError={() => setAssignmentError(undefined)}
              allowMultipleUsers
              resolveDepartmentMembers
              showLateJoinersOption
            />
          </section>
        )}

        <div className="flex items-center justify-end gap-2">
          <Link
            href={`/tasks/${task.id}`}
            className="h-9 px-4 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-md inline-flex items-center"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={saveMutation.isPending}
            className="h-9 px-4 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md inline-flex items-center gap-1.5 disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {saveMutation.isPending ? 'Saving...' : 'Save changes'}
          </button>
        </div>
      </form>

      {removeTarget && (
        <div
          className="fixed inset-0 z-50 bg-on-background/30 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-3">
            <h3 className="font-title text-title-md text-on-surface">Remove assignee?</h3>
            <p className="font-body text-body-sm text-text-secondary">
              Remove <strong>{removeTarget.name}</strong> from {task.key}? If they have logged work or history on this task, the server will preserve historical attribution cleanly.
            </p>
            <div className="flex justify-end gap-2 mt-2">
              <button
                type="button"
                onClick={() => setRemoveTarget(null)}
                className="h-9 px-3 rounded border border-border-strong bg-surface font-label text-label-md"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={removeAssigneeMutation.isPending}
                onClick={() => removeAssigneeMutation.mutate(removeTarget.userId)}
                className="h-9 px-3 rounded bg-danger text-on-danger font-label text-label-md disabled:opacity-60"
              >
                {removeAssigneeMutation.isPending ? 'Removing...' : 'Remove'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
