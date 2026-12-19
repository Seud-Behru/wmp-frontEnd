'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, ArrowLeft, Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Controller, type FieldErrors, useForm } from 'react-hook-form';
import { z } from 'zod';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { ForbiddenState } from '@/components/feedback/ForbiddenState';
import { AppShell } from '@/components/layout/AppShell';
import {
  AssignmentScopePicker,
  createDefaultAssignmentScopeValue,
  getAssignmentScopeError,
  toTaskAssignInput,
  type AssignmentScopePickerHandle,
} from '@/components/tasks/AssignmentScopePicker';
import { ApiClientError, applyApiFieldErrors } from '@/lib/api/client';
import { projectsApi } from '@/lib/api/projects';
import { queryKeys } from '@/lib/api/queryKeys';
import { tasksApi } from '@/lib/api/tasks';
import { canAssignOthers, canCreateProject, canCreateTask } from '@/lib/auth/permissions';
import { useAuthSession } from '@/lib/auth/tokenStore';
import { useFeedbackStore } from '@/lib/feedback/feedbackStore';
import {
  addisDateTimeToUtcIso,
  formatScheduleDateTimeAddis,
  getDefaultEndOfWorkdayAddis,
  getDefaultStartAddis,
} from '@/lib/utils/dates';

const assignmentScopeSchema = z.object({
  scope: z.enum(['INDIVIDUAL', 'TEAM', 'DEPARTMENT']),
  userIds: z.array(z.string()),
  teamId: z.string().optional(),
  departmentId: z.string().optional(),
  resolvedMembers: z
    .array(
      z.object({
        userId: z.string(),
        fullName: z.string().optional(),
        email: z.string().optional(),
      })
    )
    .optional(),
  membersLoading: z.boolean().optional(),
  membersError: z.boolean().optional(),
  includeLateJoiners: z.boolean().optional(),
});

const createTaskSchema = z
  .object({
    projectId: z.string().min(1, 'Select a project.'),
    milestoneId: z.string().optional(),
    title: z.string().trim().min(3, 'Task title must be at least 3 characters.'),
    description: z.string().trim().optional(),
    priority: z.enum(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']),
    status: z.enum(['TODO', 'IN_PROGRESS', 'BLOCKED', 'DONE']),
    startDate: z.string().optional(),
    startTime: z.string().optional(),
    dueDate: z.string().optional(),
    dueTime: z.string().optional(),
    estimateHours: z.coerce.number().min(0, 'Estimate cannot be negative.').max(2000).optional(),
    assignment: assignmentScopeSchema,
  })
  .superRefine((vals, ctx) => {
    const hasStartDate = Boolean(vals.startDate);
    const hasStartTime = Boolean(vals.startTime);
    if (hasStartDate !== hasStartTime) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Provide both start date and start time.',
        path: ['startDate'],
      });
    }
    const hasDueDate = Boolean(vals.dueDate);
    const hasDueTime = Boolean(vals.dueTime);
    if (hasDueDate !== hasDueTime) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Provide both deadline date and time.',
        path: ['dueDate'],
      });
    }
    if (vals.startDate && vals.startTime && vals.dueDate && vals.dueTime) {
      const startIso = addisDateTimeToUtcIso(vals.startDate, vals.startTime);
      const dueIso = addisDateTimeToUtcIso(vals.dueDate, vals.dueTime);
      if (startIso && dueIso && new Date(dueIso).getTime() <= new Date(startIso).getTime()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Deadline must be after start time.',
          path: ['dueDate'],
        });
      }
    }
    const err = getAssignmentScopeError(vals.assignment, { resolveDepartmentMembers: true });
    if (err) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: err,
        path: ['assignment'],
      });
    }
  });

type CreateTaskForm = z.infer<typeof createTaskSchema>;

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

function CreateTaskInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialProjectId = searchParams.get('projectId') ?? '';
  const queryClient = useQueryClient();
  const authUser = useAuthSession((s) => s.user);
  const permissions = useAuthSession((s) => s.permissions);
  const pushToast = useFeedbackStore((s) => s.pushToast);

  const canCreate = canCreateTask(permissions);
  const canAssign = canAssignOthers(permissions);

  const projectsQuery = useQuery({
    queryKey: queryKeys.projects({ page: 1, pageSize: 100, status: 'ACTIVE' }),
    queryFn: () => projectsApi.list({ page: 1, pageSize: 100, status: 'ACTIVE' }),
    enabled: canCreate,
  });

  const projects = useMemo(() => projectsQuery.data?.items ?? [], [projectsQuery.data]);
  const defaultSchedule = useMemo(() => {
    const start = getDefaultStartAddis();
    const due = getDefaultEndOfWorkdayAddis(start.date, start.time);
    return { start, due };
  }, []);

  const assignmentPickerRef = useRef<AssignmentScopePickerHandle>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    watch,
    setValue,
    setError,
    clearErrors,
    formState: { errors },
  } = useForm<CreateTaskForm>({
    resolver: zodResolver(createTaskSchema),
    defaultValues: {
      projectId: initialProjectId,
      milestoneId: '',
      priority: 'MEDIUM',
      status: 'TODO',
      startDate: defaultSchedule.start.date,
      startTime: defaultSchedule.start.time,
      dueDate: defaultSchedule.due.date,
      dueTime: defaultSchedule.due.time,
      estimateHours: 8,
      assignment: {
        ...createDefaultAssignmentScopeValue(),
        userIds: !canAssign && authUser?.id ? [authUser.id] : [],
      },
    },
  });

  const selectedProjectId = watch('projectId');
  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId),
    [projects, selectedProjectId]
  );

  useEffect(() => {
    if (!selectedProjectId && projects.length > 0) {
      const preferred =
        (initialProjectId && projects.find((p) => p.id === initialProjectId)?.id) ||
        projects[0]?.id ||
        '';
      if (preferred) {
        setValue('projectId', preferred, { shouldValidate: true });
      }
    }
  }, [projects, selectedProjectId, initialProjectId, setValue]);

  const milestonesQuery = useQuery({
    queryKey: queryKeys.projectMilestones(selectedProjectId || 'none'),
    queryFn: () => projectsApi.listMilestones(selectedProjectId),
    enabled: Boolean(selectedProjectId),
  });

  const milestones = milestonesQuery.data?.items ?? [];

  const createMutation = useMutation({
    mutationFn: (values: CreateTaskForm) => {
      const startAt =
        values.startDate && values.startTime
          ? addisDateTimeToUtcIso(values.startDate, values.startTime) ?? undefined
          : undefined;
      const dueAt =
        values.dueDate && values.dueTime
          ? addisDateTimeToUtcIso(values.dueDate, values.dueTime) ?? undefined
          : undefined;

      return tasksApi.create({
        projectId: values.projectId,
        milestoneId: values.milestoneId || undefined,
        title: values.title,
        description: values.description?.trim() || undefined,
        priority: values.priority,
        status: values.status,
        startAt,
        dueAt,
        startDate: values.startDate || undefined,
        dueDate: values.dueDate || undefined,
        estimateHours:
          values.estimateHours !== undefined && !Number.isNaN(values.estimateHours) && values.estimateHours > 0
            ? values.estimateHours
            : undefined,
        assign: canAssign
          ? toTaskAssignInput(values.assignment)
          : { mode: 'ONE', userId: authUser?.id, includeLateJoiners: false },
      });
    },
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['me', 'tasks'] });
      pushToast({ kind: 'success', title: `Task ${created.key ?? ''} created` });
      router.push(`/tasks/${created.id}`);
    },
    onError: (err) => {
      applyApiFieldErrors(err, setError, [
        'projectId',
        'milestoneId',
        'title',
        'description',
        'priority',
        'status',
        'startDate',
        'dueDate',
        'estimateHours',
      ]);
      if (err instanceof ApiClientError && err.fieldErrors) {
        if (err.fieldErrors.startAt) {
          setError('startDate', { type: 'server', message: err.fieldErrors.startAt });
        }
        if (err.fieldErrors.dueAt) {
          setError('dueDate', { type: 'server', message: err.fieldErrors.dueAt });
        }
      }
      setFormError(err instanceof ApiClientError ? err.title : 'Could not create task.');
    },
  });

  if (permissions && !canCreate) {
    return (
      <AppShell breadcrumb={['Tasks', 'Create task']}>
        <ForbiddenState backHref="/my-tasks" backLabel="Back to My Tasks" />
      </AppShell>
    );
  }

  const onSubmit = (values: CreateTaskForm) => {
    setFormError(null);
    clearErrors(['startDate', 'dueDate']);

    const startIso =
      values.startDate && values.startTime
        ? addisDateTimeToUtcIso(values.startDate, values.startTime)
        : null;
    const dueIso =
      values.dueDate && values.dueTime
        ? addisDateTimeToUtcIso(values.dueDate, values.dueTime)
        : null;
    const startMs = startIso ? new Date(startIso).getTime() : null;
    const dueMs = dueIso ? new Date(dueIso).getTime() : null;

    if (startMs !== null && dueMs !== null && dueMs <= startMs) {
      setError('dueDate', { type: 'manual', message: 'Deadline must be after start time.' });
      return;
    }

    const { startMs: projStartMs, dueMs: projDueMs } = getProjectWindowMs(selectedProject);
    let hasWindowError = false;
    if (startMs !== null) {
      if ((projStartMs !== null && startMs < projStartMs) || (projDueMs !== null && startMs > projDueMs)) {
        setError('startDate', {
          type: 'manual',
          message: 'Task start must fall inside the project window.',
        });
        hasWindowError = true;
      }
    }
    if (dueMs !== null) {
      if ((projStartMs !== null && dueMs < projStartMs) || (projDueMs !== null && dueMs > projDueMs)) {
        setError('dueDate', {
          type: 'manual',
          message: 'Task deadline must fall inside the project window.',
        });
        hasWindowError = true;
      }
    }
    if (hasWindowError) return;

    if (createMutation.isPending) return;
    createMutation.mutate(values);
  };

  const onInvalid = (invalidErrors: FieldErrors<CreateTaskForm>) => {
    if (!invalidErrors.projectId && !invalidErrors.title && invalidErrors.assignment) {
      assignmentPickerRef.current?.focus();
    }
  };

  return (
    <AppShell breadcrumb={['Tasks', 'Create task']}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <Link
            href={selectedProjectId ? `/projects/${selectedProjectId}/list` : '/my-tasks'}
            className="inline-flex items-center gap-1 font-label text-label-md text-text-secondary hover:text-on-surface mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to tasks
          </Link>
          <h1 className="font-headline text-headline-lg text-on-surface">Create task</h1>
          <p className="font-body text-body-sm text-text-secondary mt-0.5">
            Assign this task to individuals, a team, or a department.
          </p>
        </div>
      </div>

      {projectsQuery.isLoading ? (
        <LoadingState message="Loading projects..." />
      ) : projects.length === 0 ? (
        <EmptyState
          title="No active projects available"
          description="Create or activate a project before creating tasks."
          action={
            canCreateProject(permissions) ? (
              <Link
                href="/projects/new"
                className="h-9 px-4 rounded bg-primary text-on-primary font-label text-label-md inline-flex items-center"
              >
                Create project
              </Link>
            ) : undefined
          }
        />
      ) : (
        <form onSubmit={handleSubmit(onSubmit, onInvalid)} className="flex flex-col gap-gutter-lg max-w-[960px]">
          {formError && (
            <div
              role="alert"
              className="p-3 rounded-md border border-danger bg-danger-tint text-on-danger-tint font-label text-label-md flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* Basic Information */}
          <section className="bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-4">
            <h2 className="font-title text-title-md text-on-surface border-b border-border pb-2">
              Basic information
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label htmlFor="task-project" className="block font-label text-label-md text-on-surface mb-1">
                  Project
                </label>
                <select
                  id="task-project"
                  {...register('projectId')}
                  className="w-full h-9 px-3 rounded border border-border-strong bg-surface text-body-sm"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.key} · {p.name}
                    </option>
                  ))}
                </select>
                {errors.projectId && <p className="mt-1 text-label-sm text-danger">{errors.projectId.message}</p>}
              </div>
              <div className="md:col-span-2">
                <label htmlFor="task-title" className="block font-label text-label-md text-on-surface mb-1">
                  Task Title
                </label>
                <input
                  id="task-title"
                  type="text"
                  {...register('title')}
                  placeholder="e.g., Prepare procurement UAT checklist"
                  className="w-full h-9 px-3 rounded border border-border-strong bg-surface text-body-sm"
                />
                {errors.title && <p className="mt-1 text-label-sm text-danger">{errors.title.message}</p>}
              </div>
            </div>

            <div>
              <label htmlFor="task-desc" className="block font-label text-label-md text-on-surface mb-1">
                Description
              </label>
              <textarea
                id="task-desc"
                rows={4}
                {...register('description')}
                placeholder="Acceptance criteria, context, and deliverables..."
                className="w-full p-3 rounded border border-border-strong bg-surface text-body-sm"
              />
              {errors.description && <p className="mt-1 text-label-sm text-danger">{errors.description.message}</p>}
            </div>
          </section>

          {/* Assignment */}
          <section className="flex flex-col gap-2">
            <h2 className="font-title text-title-md text-on-surface">Assignment</h2>
            {canAssign ? (
              <Controller
                name="assignment"
                control={control}
                render={({ field, fieldState }) => (
                  <AssignmentScopePicker
                    ref={assignmentPickerRef}
                    value={field.value}
                    onChange={field.onChange}
                    error={fieldState.error?.message}
                    onClearError={() => clearErrors('assignment')}
                    allowMultipleUsers
                    resolveDepartmentMembers
                    showLateJoinersOption
                  />
                )}
              />
            ) : (
              <p className="rounded border border-border bg-surface p-3 font-body text-body-sm text-text-secondary">
                This task will be assigned to you. Only department heads and team leads can assign tasks to other members.
              </p>
            )}
          </section>

          {/* Scheduling & Organization */}
          <section className="bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
              <h2 className="font-title text-title-md text-on-surface">
                Scheduling &amp; Organization
              </h2>
              {selectedProject && (selectedProject.startAt || selectedProject.startDate || selectedProject.dueAt || selectedProject.endDate) && (
                <span className="font-label text-label-sm text-text-secondary">
                  Project window: {formatScheduleDateTimeAddis(selectedProject.startAt, selectedProject.startDate)} →{' '}
                  {formatScheduleDateTimeAddis(selectedProject.dueAt, selectedProject.endDate)}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="task-status" className="block font-label text-label-md text-on-surface mb-1">
                  Initial Status
                </label>
                <select
                  id="task-status"
                  {...register('status')}
                  className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
                >
                  <option value="TODO">To Do</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="BLOCKED">Blocked</option>
                  <option value="DONE">Done</option>
                </select>
              </div>
              <div>
                <label htmlFor="task-priority" className="block font-label text-label-md text-on-surface mb-1">
                  Priority
                </label>
                <select
                  id="task-priority"
                  {...register('priority')}
                  className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
                >
                  <option value="CRITICAL">Critical</option>
                  <option value="HIGH">High</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="LOW">Low</option>
                </select>
              </div>
              <div>
                <label htmlFor="task-estimate" className="block font-label text-label-md text-on-surface mb-1">
                  Estimate (hours)
                </label>
                <input
                  id="task-estimate"
                  type="number"
                  step="0.5"
                  {...register('estimateHours')}
                  className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface font-mono text-mono-sm tabular-nums"
                />
                {errors.estimateHours && (
                  <p className="mt-1 text-label-sm text-danger">{errors.estimateHours.message}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="task-start" className="block font-label text-label-md text-on-surface mb-1">
                  Start (EAT)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    id="task-start"
                    type="date"
                    {...register('startDate')}
                    className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm tabular-nums"
                  />
                  <input
                    id="task-start-time"
                    type="time"
                    aria-label="Start time (EAT)"
                    {...register('startTime')}
                    className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm tabular-nums"
                  />
                </div>
                {errors.startDate && <p className="mt-1 text-label-sm text-danger">{errors.startDate.message}</p>}
              </div>
              <div>
                <label htmlFor="task-due" className="block font-label text-label-md text-on-surface mb-1">
                  Deadline (EAT)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    id="task-due"
                    type="date"
                    {...register('dueDate')}
                    className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm tabular-nums"
                  />
                  <input
                    id="task-due-time"
                    type="time"
                    aria-label="Deadline time (EAT)"
                    {...register('dueTime')}
                    className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm tabular-nums"
                  />
                </div>
                {errors.dueDate && <p className="mt-1 text-label-sm text-danger">{errors.dueDate.message}</p>}
              </div>
            </div>

            {milestones.length > 0 && (
              <div>
                <label htmlFor="task-milestone" className="block font-label text-label-md text-on-surface mb-1">
                  Milestone (optional)
                </label>
                <select
                  id="task-milestone"
                  {...register('milestoneId')}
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

          <div className="flex items-center justify-end gap-2">
            <Link
              href={selectedProjectId ? `/projects/${selectedProjectId}/list` : '/my-tasks'}
              className="h-9 px-4 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-md inline-flex items-center"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="h-9 px-4 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              <Plus className="w-4 h-4" />
              {createMutation.isPending ? 'Creating...' : 'Create task'}
            </button>
          </div>
        </form>
      )}
    </AppShell>
  );
}

export default function CreateTaskPage() {
  return (
    <Suspense fallback={<AppShell breadcrumb={['Tasks', 'Create task']}><LoadingState message="Loading task form..." /></AppShell>}>
      <CreateTaskInner />
    </Suspense>
  );
}
