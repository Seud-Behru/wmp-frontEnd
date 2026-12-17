'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, ArrowLeft, Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useMemo, useState } from 'react';
import { Controller, type FieldErrors, useForm } from 'react-hook-form';
import { z } from 'zod';
import { ForbiddenState } from '@/components/feedback/ForbiddenState';
import { AppShell } from '@/components/layout/AppShell';
import {
  AssignmentScopePicker,
  createDefaultAssignmentScopeValue,
  getAssignmentScopeError,
  type AssignmentScopePickerHandle,
} from '@/components/tasks/AssignmentScopePicker';
import { ApiClientError, applyApiFieldErrors } from '@/lib/api/client';
import { projectsApi } from '@/lib/api/projects';
import { queryKeys } from '@/lib/api/queryKeys';
import { canCreateProject } from '@/lib/auth/permissions';
import { useAuthSession } from '@/lib/auth/tokenStore';
import { useFeedbackStore } from '@/lib/feedback/feedbackStore';
import {
  addisDateTimeToUtcIso,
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

const createProjectSchema = z
  .object({
    key: z
      .string()
      .min(2, 'Key must be 2–10 characters.')
      .max(10, 'Key must be 2–10 characters.')
      .regex(/^[A-Z0-9]+$/, 'Key must be uppercase letters/numbers only.'),
    name: z.string().min(2, 'Project name is required.'),
    description: z.string().optional(),
    categoryId: z.string().optional(),
    assignment: assignmentScopeSchema,
    visibility: z.enum(['PRIVATE', 'TEAM', 'DEPARTMENT', 'COMPANY']),
    completionRule: z.enum(['ALL_ASSIGNEES_DONE', 'ANY_ASSIGNEE_DONE', 'MANUAL']),
    status: z.enum(['PLANNED', 'ACTIVE', 'ON_HOLD']),
    startDate: z.string().optional(),
    startTime: z.string().optional(),
    endDate: z.string().optional(),
    endTime: z.string().optional(),
  })
  .superRefine((v, ctx) => {
    if (Boolean(v.startDate) !== Boolean(v.startTime)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Provide both start date and start time.',
        path: ['startDate'],
      });
    }
    if (Boolean(v.endDate) !== Boolean(v.endTime)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Provide both deadline date and time.',
        path: ['endDate'],
      });
    }
    if (v.startDate && v.startTime && v.endDate && v.endTime) {
      const startIso = addisDateTimeToUtcIso(v.startDate, v.startTime);
      const dueIso = addisDateTimeToUtcIso(v.endDate, v.endTime);
      if (startIso && dueIso && new Date(dueIso).getTime() <= new Date(startIso).getTime()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Deadline must be after start time.',
          path: ['endDate'],
        });
      }
    }
    const err = getAssignmentScopeError(v.assignment);
    if (err) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: err,
        path: ['assignment'],
      });
    }
  });

type CreateProjectForm = z.infer<typeof createProjectSchema>;

export default function CreateProjectPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const authUser = useAuthSession((s) => s.user);
  const permissions = useAuthSession((s) => s.permissions);
  const canCreate = canCreateProject(permissions);
  const pushToast = useFeedbackStore((s) => s.pushToast);
  const assignmentPickerRef = useRef<AssignmentScopePickerHandle>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const defaultSchedule = useMemo(() => {
    const start = getDefaultStartAddis();
    const due = getDefaultEndOfWorkdayAddis(start.date, start.time);
    return { start, due };
  }, []);

  const categoriesQuery = useQuery({
    queryKey: queryKeys.projectCategories,
    queryFn: () => projectsApi.listCategories(),
    enabled: canCreate,
  });

  const {
    register,
    control,
    handleSubmit,
    watch,
    setValue,
    setError,
    clearErrors,
    formState: { errors },
  } = useForm<CreateProjectForm>({
    resolver: zodResolver(createProjectSchema),
    defaultValues: {
      key: '',
      name: '',
      description: '',
      categoryId: '',
      assignment: createDefaultAssignmentScopeValue(),
      visibility: 'TEAM',
      completionRule: 'ALL_ASSIGNEES_DONE',
      status: 'ACTIVE',
      startDate: defaultSchedule.start.date,
      startTime: defaultSchedule.start.time,
      endDate: defaultSchedule.due.date,
      endTime: defaultSchedule.due.time,
    },
  });

  const createMutation = useMutation({
    mutationFn: (vals: CreateProjectForm) => {
      const startAt =
        vals.startDate && vals.startTime
          ? addisDateTimeToUtcIso(vals.startDate, vals.startTime) ?? undefined
          : undefined;
      const dueAt =
        vals.endDate && vals.endTime
          ? addisDateTimeToUtcIso(vals.endDate, vals.endTime) ?? undefined
          : undefined;

      return projectsApi.create({
        key: vals.key,
        name: vals.name.trim(),
        description: vals.description?.trim() || undefined,
        categoryId: vals.categoryId || undefined,
        teamId: vals.assignment.scope === 'TEAM' ? vals.assignment.teamId : undefined,
        departmentId: vals.assignment.scope === 'DEPARTMENT' ? vals.assignment.departmentId : undefined,
        ownerId: vals.assignment.scope === 'INDIVIDUAL' ? vals.assignment.userIds[0] : authUser?.id,
        visibility: vals.visibility,
        completionRule: vals.completionRule,
        status: vals.status,
        startAt,
        dueAt,
        startDate: vals.startDate || undefined,
        endDate: vals.endDate || undefined,
      });
    },
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      pushToast({ kind: 'success', title: `Created project ${created.key ?? ''}` });
      router.push(`/projects/${created.id}`);
    },
    onError: (err) => {
      applyApiFieldErrors(err, setError, [
        'key',
        'name',
        'description',
        'visibility',
        'completionRule',
        'status',
        'startDate',
        'endDate',
      ]);
      if (err instanceof ApiClientError && err.fieldErrors) {
        if (err.fieldErrors.startAt) {
          setError('startDate', { type: 'server', message: err.fieldErrors.startAt });
        }
        if (err.fieldErrors.dueAt) {
          setError('endDate', { type: 'server', message: err.fieldErrors.dueAt });
        }
      }
      setServerError(err instanceof ApiClientError ? err.title : 'Failed to create project.');
    },
  });

  const keyVal = watch('key');
  const visibilityVal = watch('visibility');

  const onInvalid = (invalidErrors: FieldErrors<CreateProjectForm>) => {
    if (!invalidErrors.key && !invalidErrors.name && invalidErrors.assignment) {
      assignmentPickerRef.current?.focus();
    }
  };

  if (permissions && !canCreate) {
    return (
      <AppShell breadcrumb={['Projects', 'Create project']}>
        <ForbiddenState backHref="/projects" backLabel="Back to Projects" />
      </AppShell>
    );
  }

  return (
    <AppShell breadcrumb={['Projects', 'Create project']}>
      <div>
        <Link href="/projects" className="inline-flex items-center gap-1 font-label text-label-md text-text-secondary hover:text-on-surface mb-1">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to projects
        </Link>
        <h1 className="font-headline text-headline-lg text-on-surface">Create project</h1>
      </div>

      {serverError && (
        <div role="alert" className="p-3 rounded-md border border-danger bg-danger-tint text-on-danger-tint font-label text-label-md flex items-center gap-2 max-w-4xl">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{serverError}</span>
        </div>
      )}

      <form
        onSubmit={handleSubmit(
          (vals) => {
            if (!createMutation.isPending) {
              setServerError(null);
              createMutation.mutate(vals);
            }
          },
          onInvalid
        )}
        className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start"
      >
        <div className="lg:col-span-8 flex flex-col gap-gutter-md">
          <section className="bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-4">
            <h2 className="font-title text-title-md text-on-surface border-b border-border pb-2">Basic information</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="prj-key" className="block font-label text-label-md text-on-surface mb-1">Project Key</label>
                <input
                  id="prj-key"
                  type="text"
                  maxLength={10}
                  {...register('key')}
                  onChange={(e) => setValue('key', e.target.value.toUpperCase(), { shouldValidate: true })}
                  placeholder="ERP"
                  className="w-full h-9 px-3 rounded border border-border-strong bg-surface font-mono text-mono-sm uppercase"
                />
                {errors.key && <p className="mt-1 text-label-sm text-danger">{errors.key.message}</p>}
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="prj-name" className="block font-label text-label-md text-on-surface mb-1">Project Name</label>
                <input
                  id="prj-name"
                  type="text"
                  {...register('name')}
                  placeholder="e.g., ERP Implementation"
                  className="w-full h-9 px-3 rounded border border-border-strong bg-surface text-body-sm"
                />
                {errors.name && <p className="mt-1 text-label-sm text-danger">{errors.name.message}</p>}
              </div>
            </div>

            <div>
              <label htmlFor="prj-desc" className="block font-label text-label-md text-on-surface mb-1">Description</label>
              <textarea
                id="prj-desc"
                rows={3}
                {...register('description')}
                className="w-full p-3 rounded border border-border-strong bg-surface text-body-sm"
              />
            </div>

            <div className="max-w-sm">
              <label htmlFor="prj-category" className="block font-label text-label-md text-on-surface mb-1">Category</label>
              <select id="prj-category" {...register('categoryId')} className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm">
                <option value="">None</option>
                {(categoriesQuery.data?.items ?? []).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="font-title text-title-md text-on-surface">Assignment</h2>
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
                  allowMultipleUsers={false}
                  resolveDepartmentMembers={false}
                  showLateJoinersOption={false}
                />
              )}
            />
          </section>

          <section className="bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-4">
            <h2 className="font-title text-title-md text-on-surface border-b border-border pb-2">Schedule &amp; Rules</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="prj-status" className="block font-label text-label-md text-on-surface mb-1">Status</label>
                <select id="prj-status" {...register('status')} className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm">
                  <option value="ACTIVE">Active</option>
                  <option value="PLANNED">Planned</option>
                  <option value="ON_HOLD">On Hold</option>
                </select>
              </div>
              <div>
                <label htmlFor="prj-visibility" className="block font-label text-label-md text-on-surface mb-1">Visibility</label>
                <select id="prj-visibility" {...register('visibility')} className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm">
                  <option value="PRIVATE">Private (members only)</option>
                  <option value="TEAM">Team</option>
                  <option value="DEPARTMENT">Department</option>
                  <option value="COMPANY">Company</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="prj-start-date" className="block font-label text-label-md text-on-surface mb-1">Start (EAT)</label>
                <div className="grid grid-cols-2 gap-2">
                  <input id="prj-start-date" type="date" {...register('startDate')} className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm tabular-nums" />
                  <input id="prj-start-time" type="time" aria-label="Start time (EAT)" {...register('startTime')} className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm tabular-nums" />
                </div>
                {errors.startDate && <p className="mt-1 text-label-sm text-danger">{errors.startDate.message}</p>}
              </div>
              <div>
                <label htmlFor="prj-end-date" className="block font-label text-label-md text-on-surface mb-1">Deadline (EAT)</label>
                <div className="grid grid-cols-2 gap-2">
                  <input id="prj-end-date" type="date" {...register('endDate')} className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm tabular-nums" />
                  <input id="prj-end-time" type="time" aria-label="Deadline time (EAT)" {...register('endTime')} className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm tabular-nums" />
                </div>
                {errors.endDate && <p className="mt-1 text-label-sm text-danger">{errors.endDate.message}</p>}
              </div>
            </div>
          </section>
        </div>

        <aside className="lg:col-span-4 bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-3">
          <h2 className="font-title text-title-md text-on-surface">Project Summary</h2>
          <div className="text-body-sm text-text-secondary flex flex-col gap-2">
            <div>Key: <span className="font-mono text-primary">{keyVal || '—'}</span></div>
            <div>Visibility: <strong className="text-on-surface">{visibilityVal}</strong></div>
          </div>
          <button
            type="submit"
            disabled={createMutation.isPending}
            className="mt-2 h-10 rounded bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-60 font-label text-label-lg inline-flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>{createMutation.isPending ? 'Creating...' : 'Create project'}</span>
          </button>
        </aside>
      </form>
    </AppShell>
  );
}
