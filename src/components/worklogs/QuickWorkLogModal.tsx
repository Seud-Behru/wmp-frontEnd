'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Clock, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { LoadingState } from '@/components/feedback/States';
import { WorkLogApprovalBadge } from '@/components/ui/Badges';
import { ApiClientError, applyApiFieldErrors } from '@/lib/api/client';
import { queryKeys } from '@/lib/api/queryKeys';
import { tasksApi } from '@/lib/api/tasks';
import { worklogsApi } from '@/lib/api/worklogs';
import { requiresWorkLogApproval } from '@/lib/auth/permissions';
import { useAuthSession } from '@/lib/auth/tokenStore';
import { useFeedbackStore } from '@/lib/feedback/feedbackStore';
import { getTodayAddisIso } from '@/lib/utils/dates';

export function QuickWorkLogModal({
  open,
  onClose,
  defaultTaskId,
  defaultLogDate,
  defaultHours,
}: {
  open: boolean;
  onClose: () => void;
  defaultTaskId?: string;
  defaultLogDate?: string;
  defaultHours?: number;
}) {
  const queryClient = useQueryClient();
  const permissions = useAuthSession((s) => s.permissions);
  const requiresApproval = requiresWorkLogApproval(permissions);
  const pushToast = useFeedbackStore((s) => s.pushToast);
  const todayIso = getTodayAddisIso();
  const [serverError, setServerError] = useState<string | null>(null);

  const workLogSchema = useMemo(
    () =>
      z.object({
        taskId: z.string().min(1, 'Select an assigned task.'),
        logDate: z
          .string()
          .min(1, 'Select a date.')
          .refine((d) => d <= todayIso, 'Future dates are not allowed.'),
        hours: z.coerce
          .number()
          .min(0.25, 'Minimum 0.25 hours.')
          .max(24, 'Cannot exceed 24 hours per day.')
          .refine((v) => Math.round(v * 4) === v * 4, 'Hours must be in 0.25 increments.'),
        status: z.enum(['NOT_STARTED', 'IN_PROGRESS', 'BLOCKED', 'DONE']),
        activity: z
          .string()
          .trim()
          .min(20, 'Please enter at least 20 characters describing what you worked on.'),
        blockers: z.string().optional(),
      }),
    [todayIso]
  );

  type WorkLogFormValues = z.infer<typeof workLogSchema>;

  const myTasksQuery = useQuery({
    queryKey: queryKeys.myTasks({ view: 'all', page: 1, pageSize: 100 }),
    queryFn: () => tasksApi.listMyTasks({ view: 'all', page: 1, pageSize: 100 }),
    enabled: open,
  });

  const assignedTasks = useMemo(
    () => (myTasksQuery.data?.items ?? []).filter((t) => !t.archivedAt),
    [myTasksQuery.data]
  );

  const {
    register,
    handleSubmit,
    watch,
    reset,
    setValue,
    setError,
    formState: { errors },
  } = useForm<WorkLogFormValues>({
    resolver: zodResolver(workLogSchema),
    defaultValues: {
      taskId: defaultTaskId ?? '',
      logDate: defaultLogDate ?? todayIso,
      hours: defaultHours ?? 2,
      status: 'IN_PROGRESS',
      activity: '',
      blockers: '',
    },
  });

  useEffect(() => {
    if (!open) return;
    setServerError(null);
    setValue('logDate', defaultLogDate ?? todayIso);
    if (defaultHours !== undefined) setValue('hours', defaultHours);
    if (defaultTaskId && assignedTasks.some((t) => t.id === defaultTaskId)) {
      setValue('taskId', defaultTaskId);
    } else if (!watch('taskId') && assignedTasks[0]?.id) {
      setValue('taskId', assignedTasks[0].id);
    }
  }, [open, defaultTaskId, defaultLogDate, defaultHours, assignedTasks, todayIso, setValue, watch]);

  const watchedStatus = watch('status');

  const createMutation = useMutation({
    mutationFn: (values: WorkLogFormValues) =>
      worklogsApi.create({
        taskId: values.taskId,
        logDate: values.logDate,
        hours: values.hours,
        status: values.status,
        activity: values.activity,
        blockers: values.blockers?.trim() || undefined,
      }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['work-logs'] });
      queryClient.invalidateQueries({ queryKey: ['me', 'work-logs'] });
      queryClient.invalidateQueries({ queryKey: ['me', 'missing-logs'] });
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['me', 'tasks'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboardMe });
      pushToast({
        kind: 'success',
        title: `Logged ${created.hours ?? ''}h work`,
      });
      reset({
        taskId: defaultTaskId ?? assignedTasks[0]?.id ?? '',
        logDate: todayIso,
        hours: 2,
        status: 'IN_PROGRESS',
        activity: '',
        blockers: '',
      });
      onClose();
    },
    onError: (err) => {
      applyApiFieldErrors(err, setError, [
        'taskId',
        'logDate',
        'hours',
        'status',
        'activity',
        'blockers',
      ]);
      if (err instanceof ApiClientError) {
        if (err.code === 'NOT_ASSIGNED') {
          setServerError(
            err.title || 'You cannot log work on a task you are not assigned to.'
          );
          return;
        }
        setServerError(err.title);
      } else {
        setServerError('Could not save work log.');
      }
    },
  });

  if (!open) return null;

  const isDefaultNotAssigned =
    Boolean(defaultTaskId) &&
    myTasksQuery.isSuccess &&
    !assignedTasks.some((t) => t.id === defaultTaskId);

  const onSubmit = (values: WorkLogFormValues) => {
    setServerError(null);
    if (createMutation.isPending) return;
    createMutation.mutate(values);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-on-background/30 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-log-title"
        className="w-full max-w-[540px] bg-surface border border-border rounded-lg shadow-lg overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-gutter-lg py-gutter-md border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-primary" />
            <h2 id="quick-log-title" className="font-headline text-headline-md text-on-surface">
              Log Daily Work
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded text-text-muted hover:bg-surface-subtle"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="p-gutter-lg flex flex-col gap-gutter-md">
          {serverError && (
            <div
              role="alert"
              className="p-3 rounded-md border border-danger bg-danger-tint text-on-danger-tint font-label text-label-md flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{serverError}</span>
            </div>
          )}

          {requiresApproval && (
            <div className="p-2.5 rounded-md border border-border bg-surface-subtle flex flex-wrap items-center gap-2 text-body-sm text-text-secondary">
              <WorkLogApprovalBadge approvalStatus="PENDING_REVIEW" />
              <span>Submitted intern logs require reviewer approval before counting toward approved hours.</span>
            </div>
          )}

          {isDefaultNotAssigned && (
            <div
              role="status"
              className="p-3 rounded-md border border-warning bg-warning-tint text-on-warning-tint font-label text-label-sm"
            >
              Only active assignees can log work on a task. Choose one of your assigned tasks below.
            </div>
          )}

          {myTasksQuery.isLoading ? (
            <LoadingState message="Loading your assigned tasks..." />
          ) : assignedTasks.length === 0 ? (
            <div className="p-4 rounded border border-border bg-surface-subtle text-body-sm text-text-secondary">
              You have no assigned tasks yet. Work logs can only be recorded on tasks you are assigned to.
            </div>
          ) : (
            <>
              <div>
                <label htmlFor="wl-task" className="block font-label text-label-md text-on-surface mb-1">
                  Assigned Task
                </label>
                <select
                  id="wl-task"
                  {...register('taskId')}
                  className="w-full h-9 px-3 rounded border border-border-strong bg-surface text-body-sm text-on-surface"
                >
                  {assignedTasks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.key} — {t.title}
                    </option>
                  ))}
                </select>
                {errors.taskId && <p className="mt-1 text-label-sm text-danger">{errors.taskId.message}</p>}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="wl-date" className="block font-label text-label-md text-on-surface mb-1">
                    Date
                  </label>
                  <input
                    id="wl-date"
                    type="date"
                    max={todayIso}
                    {...register('logDate')}
                    className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm tabular-nums"
                  />
                  {errors.logDate && <p className="mt-1 text-label-sm text-danger">{errors.logDate.message}</p>}
                </div>

                <div>
                  <label htmlFor="wl-hours" className="block font-label text-label-md text-on-surface mb-1">
                    Hours (0.25 step)
                  </label>
                  <input
                    id="wl-hours"
                    type="number"
                    step="0.25"
                    min="0.25"
                    max="24"
                    {...register('hours')}
                    className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface font-mono text-mono-sm tabular-nums"
                  />
                  {errors.hours && <p className="mt-1 text-label-sm text-danger">{errors.hours.message}</p>}
                </div>

                <div>
                  <label htmlFor="wl-status" className="block font-label text-label-md text-on-surface mb-1">
                    My Status
                  </label>
                  <select
                    id="wl-status"
                    {...register('status')}
                    className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
                  >
                    <option value="NOT_STARTED">Not Started</option>
                    <option value="IN_PROGRESS">In Progress</option>
                    <option value="BLOCKED">Blocked</option>
                    <option value="DONE">Done</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="wl-activity" className="block font-label text-label-md text-on-surface mb-1">
                  What did you work on? (min 20 chars)
                </label>
                <textarea
                  id="wl-activity"
                  rows={3}
                  {...register('activity')}
                  placeholder="Describe completed deliverables, PRs, or verification..."
                  className="w-full p-2.5 rounded border border-border-strong bg-surface text-body-sm"
                />
                {errors.activity && <p className="mt-1 text-label-sm text-danger">{errors.activity.message}</p>}
              </div>

              {watchedStatus === 'BLOCKED' && (
                <div className="p-3 rounded-md border border-warning bg-warning-tint/40">
                  <label htmlFor="wl-blockers" className="block font-label text-label-md text-on-warning-tint mb-1">
                    Blocker details
                  </label>
                  <input
                    id="wl-blockers"
                    type="text"
                    {...register('blockers')}
                    placeholder="What is blocking progress?"
                    className="w-full h-9 px-3 rounded border border-border-strong bg-surface text-body-sm"
                  />
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-9 px-3.5 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-md text-on-surface"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isPending}
                  className="h-9 px-4 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md disabled:opacity-60"
                >
                  {createMutation.isPending ? 'Saving...' : 'Save work log'}
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
}
