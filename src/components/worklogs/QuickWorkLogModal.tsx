'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, CheckCircle2, Clock, X } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useCurrentUser } from '@/components/hooks/useCurrentUser';
import { useWmpStore } from '@/lib/store/wmpStore';
import type { AssigneeStatus } from '@/lib/types/wmp';
import { TODAY_ISO } from '@/lib/utils/format';

const workLogSchema = z.object({
  taskId: z.string().min(1, 'Select an assigned task.'),
  logDate: z
    .string()
    .min(1)
    .refine((d) => d <= TODAY_ISO, 'Future dates are not allowed (FR-LOG-02).'),
  hours: z.coerce
    .number()
    .min(0.25, 'Minimum 0.25 hours.')
    .max(24, 'Cannot exceed 24 hours.')
    .refine((v) => Math.round(v * 4) === v * 4, 'Hours must be in 0.25 increments.'),
  statusUpdate: z.enum(['NOT_STARTED', 'IN_PROGRESS', 'IN_REVIEW', 'BLOCKED', 'DONE']),
  activity: z.string().min(20, 'Please enter at least 20 characters describing what you worked on.'),
  blockers: z.string().optional(),
});

type WorkLogFormValues = z.infer<typeof workLogSchema>;

export function QuickWorkLogModal({
  open,
  onClose,
  defaultTaskId,
}: {
  open: boolean;
  onClose: () => void;
  defaultTaskId?: string;
}) {
  const { user } = useCurrentUser();
  const tasks = useWmpStore((s) => s.tasks);
  const createWorkLog = useWmpStore((s) => s.createWorkLog);
  const [serverError, setServerError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // BR-05: Only tasks the user is assigned to
  const assignedTasks = tasks.filter(
    (t) => !t.archived && t.assignees.some((a) => a.userId === user.id && a.status !== 'WITHDRAWN')
  );

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors },
  } = useForm<WorkLogFormValues>({
    resolver: zodResolver(workLogSchema),
    defaultValues: {
      taskId: defaultTaskId ?? assignedTasks[0]?.id ?? '',
      logDate: TODAY_ISO,
      hours: 2,
      statusUpdate: 'IN_PROGRESS',
      activity: '',
      blockers: '',
    },
  });

  const watchedStatus = watch('statusUpdate');

  if (!open) return null;

  const onSubmit = (values: WorkLogFormValues) => {
    setServerError(null);
    setSuccessMsg(null);
    const res = createWorkLog({
      taskId: values.taskId,
      userId: user.id,
      logDate: values.logDate,
      activity: values.activity,
      hours: values.hours,
      statusUpdate: values.statusUpdate as AssigneeStatus,
      blockers: values.blockers || undefined,
      channel: 'web',
    });

    if (!res.ok) {
      setServerError(res.error.title);
      return;
    }

    setSuccessMsg('Work log recorded and audit logged.');
    setTimeout(() => {
      reset();
      setSuccessMsg(null);
      onClose();
    }, 650);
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
            <div role="alert" className="p-3 rounded-md border border-danger bg-danger-tint text-on-danger-tint font-label text-label-md flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{serverError}</span>
            </div>
          )}

          {successMsg && (
            <div role="status" className="p-3 rounded-md border border-success bg-success-tint text-on-success-tint font-label text-label-md flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {assignedTasks.length === 0 ? (
            <div className="p-4 rounded border border-border bg-surface-subtle text-body-sm text-text-secondary">
              You have no assigned tasks yet. Per BR-05, work logs can only be recorded on tasks you are assigned to.
            </div>
          ) : (
            <>
              <div>
                <label className="block font-label text-label-md text-on-surface mb-1">
                  Assigned Task
                </label>
                <select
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
                  <label className="block font-label text-label-md text-on-surface mb-1">Date</label>
                  <input
                    type="date"
                    max={TODAY_ISO}
                    {...register('logDate')}
                    className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm tabular-nums"
                  />
                  {errors.logDate && <p className="mt-1 text-label-sm text-danger">{errors.logDate.message}</p>}
                </div>

                <div>
                  <label className="block font-label text-label-md text-on-surface mb-1">Hours (0.25 step)</label>
                  <input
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
                  <label className="block font-label text-label-md text-on-surface mb-1">My Status</label>
                  <select
                    {...register('statusUpdate')}
                    className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
                  >
                    <option value="IN_PROGRESS">In Progress</option>
                    <option value="IN_REVIEW">In Review</option>
                    <option value="BLOCKED">Blocked</option>
                    <option value="DONE">Done</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-label text-label-md text-on-surface mb-1">
                  What did you work on? (min 20 chars)
                </label>
                <textarea
                  rows={3}
                  {...register('activity')}
                  placeholder="Describe completed deliverables, PRs, or verification..."
                  className="w-full p-2.5 rounded border border-border-strong bg-surface text-body-sm"
                />
                {errors.activity && <p className="mt-1 text-label-sm text-danger">{errors.activity.message}</p>}
              </div>

              {watchedStatus === 'BLOCKED' && (
                <div className="p-3 rounded-md border border-warning bg-warning-tint/40">
                  <label className="block font-label text-label-md text-on-warning-tint mb-1">
                    Blocker details (alerts Team Lead per FR-LOG-07)
                  </label>
                  <input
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
                  className="h-9 px-4 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md"
                >
                  Save work log
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
}
