'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, ArrowLeft, Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { AppShell } from '@/components/layout/AppShell';
import { ApiClientError, applyApiFieldErrors } from '@/lib/api/client';
import { orgApi } from '@/lib/api/org';
import { projectsApi } from '@/lib/api/projects';
import { queryKeys } from '@/lib/api/queryKeys';
import { useAuthSession } from '@/lib/auth/tokenStore';
import { useFeedbackStore } from '@/lib/feedback/feedbackStore';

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
    teamId: z.string().optional(),
    departmentId: z.string().optional(),
    visibility: z.enum(['PRIVATE', 'TEAM', 'DEPARTMENT', 'COMPANY']),
    completionRule: z.enum(['ALL_ASSIGNEES_DONE', 'ANY_ASSIGNEE_DONE', 'MANUAL']),
    status: z.enum(['PLANNED', 'ACTIVE', 'ON_HOLD']),
    startDate: z.string().optional(),
    endDate: z.string().optional(),
  })
  .refine((v) => !v.startDate || !v.endDate || v.endDate >= v.startDate, {
    message: 'End date must be on or after start date.',
    path: ['endDate'],
  });

type CreateProjectForm = z.infer<typeof createProjectSchema>;

export default function CreateProjectPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const authUser = useAuthSession((s) => s.user);
  const pushToast = useFeedbackStore((s) => s.pushToast);
  const [serverError, setServerError] = useState<string | null>(null);

  const categoriesQuery = useQuery({
    queryKey: queryKeys.projectCategories,
    queryFn: () => projectsApi.listCategories(),
  });
  const teamsQuery = useQuery({
    queryKey: queryKeys.teams({ pageSize: 100 }),
    queryFn: () => orgApi.listTeams({ page: 1, pageSize: 100 }),
  });
  const deptsQuery = useQuery({
    queryKey: queryKeys.departments({ pageSize: 100 }),
    queryFn: () => orgApi.listDepartments({ page: 1, pageSize: 100 }),
  });

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    setError,
    formState: { errors },
  } = useForm<CreateProjectForm>({
    resolver: zodResolver(createProjectSchema),
    defaultValues: {
      key: '',
      name: '',
      description: '',
      categoryId: '',
      teamId: '',
      departmentId: '',
      visibility: 'TEAM',
      completionRule: 'ALL_ASSIGNEES_DONE',
      status: 'ACTIVE',
      startDate: '',
      endDate: '',
    },
  });

  const createMutation = useMutation({
    mutationFn: (vals: CreateProjectForm) =>
      projectsApi.create({
        key: vals.key,
        name: vals.name.trim(),
        description: vals.description?.trim() || undefined,
        categoryId: vals.categoryId || undefined,
        teamId: vals.teamId || undefined,
        departmentId: vals.departmentId || undefined,
        ownerId: authUser?.id,
        visibility: vals.visibility,
        completionRule: vals.completionRule,
        status: vals.status,
        startDate: vals.startDate || undefined,
        endDate: vals.endDate || undefined,
      }),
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
      setServerError(err instanceof ApiClientError ? err.title : 'Failed to create project.');
    },
  });

  const keyVal = watch('key');
  const visibilityVal = watch('visibility');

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
        onSubmit={handleSubmit((vals) => {
          if (!createMutation.isPending) {
            setServerError(null);
            createMutation.mutate(vals);
          }
        })}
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

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block font-label text-label-md text-on-surface mb-1">Category</label>
                <select
                  {...register('categoryId')}
                  disabled={categoriesQuery.isLoading}
                  aria-busy={categoriesQuery.isLoading}
                  className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm disabled:opacity-60"
                >
                  <option value="">
                    {categoriesQuery.isLoading
                      ? 'Loading categories...'
                      : categoriesQuery.error
                        ? 'Unable to load categories'
                        : 'None'}
                  </option>
                  {(categoriesQuery.data?.items ?? []).map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                {categoriesQuery.error && (
                  <p className="mt-1 text-label-sm text-danger">
                    {categoriesQuery.error instanceof ApiClientError
                      ? categoriesQuery.error.title
                      : 'Failed to load project categories.'}
                  </p>
                )}
              </div>
              <div>
                <label className="block font-label text-label-md text-on-surface mb-1">Team</label>
                <select
                  {...register('teamId')}
                  disabled={teamsQuery.isLoading}
                  aria-busy={teamsQuery.isLoading}
                  className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm disabled:opacity-60"
                >
                  <option value="">
                    {teamsQuery.isLoading
                      ? 'Loading teams...'
                      : teamsQuery.error
                        ? 'Unable to load teams'
                        : 'None'}
                  </option>
                  {(teamsQuery.data?.items ?? []).map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
                {teamsQuery.error && (
                  <p className="mt-1 text-label-sm text-danger">
                    {teamsQuery.error instanceof ApiClientError
                      ? teamsQuery.error.title
                      : 'Failed to load teams.'}
                  </p>
                )}
              </div>
              <div>
                <label className="block font-label text-label-md text-on-surface mb-1">Department</label>
                <select
                  {...register('departmentId')}
                  disabled={deptsQuery.isLoading}
                  aria-busy={deptsQuery.isLoading}
                  className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm disabled:opacity-60"
                >
                  <option value="">
                    {deptsQuery.isLoading
                      ? 'Loading departments...'
                      : deptsQuery.error
                        ? 'Unable to load departments'
                        : 'None'}
                  </option>
                  {(deptsQuery.data?.items ?? []).map((d) => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
                {deptsQuery.error && (
                  <p className="mt-1 text-label-sm text-danger">
                    {deptsQuery.error instanceof ApiClientError
                      ? deptsQuery.error.title
                      : 'Failed to load departments.'}
                  </p>
                )}
              </div>
            </div>
          </section>

          <section className="bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-4">
            <h2 className="font-title text-title-md text-on-surface border-b border-border pb-2">Schedule &amp; Rules</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block font-label text-label-md text-on-surface mb-1">Status</label>
                <select {...register('status')} className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm">
                  <option value="ACTIVE">Active</option>
                  <option value="PLANNED">Planned</option>
                  <option value="ON_HOLD">On Hold</option>
                </select>
              </div>
              <div>
                <label className="block font-label text-label-md text-on-surface mb-1">Start Date</label>
                <input type="date" {...register('startDate')} className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm tabular-nums" />
              </div>
              <div>
                <label className="block font-label text-label-md text-on-surface mb-1">End Date</label>
                <input type="date" {...register('endDate')} className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm tabular-nums" />
                {errors.endDate && <p className="mt-1 text-label-sm text-danger">{errors.endDate.message}</p>}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-label text-label-md text-on-surface mb-1">Visibility</label>
                <select {...register('visibility')} className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm">
                  <option value="PRIVATE">Private (members only)</option>
                  <option value="TEAM">Team</option>
                  <option value="DEPARTMENT">Department</option>
                  <option value="COMPANY">Company</option>
                </select>
              </div>
              <div>
                <label className="block font-label text-label-md text-on-surface mb-1">Task Done Rule</label>
                <select {...register('completionRule')} className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm">
                  <option value="ALL_ASSIGNEES_DONE">All assignees done</option>
                  <option value="ANY_ASSIGNEE_DONE">Any assignee done</option>
                  <option value="MANUAL">Manual</option>
                </select>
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
