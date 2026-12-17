'use client';

import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { Flag, Plus, Tag } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { AppShell } from '@/components/layout/AppShell';
import { ApiClientError } from '@/lib/api/client';
import { projectsApi } from '@/lib/api/projects';
import { queryKeys } from '@/lib/api/queryKeys';
import { hasPermission } from '@/lib/auth/permissions';
import { useAuthSession } from '@/lib/auth/tokenStore';
import { useFeedbackStore } from '@/lib/feedback/feedbackStore';
import { formatCalendarDate } from '@/lib/utils/dates';

export default function MilestonesAndCategoriesPage() {
  const queryClient = useQueryClient();
  const permissions = useAuthSession((s) => s.permissions);
  const pushToast = useFeedbackStore((s) => s.pushToast);

  const canCreateCategory = hasPermission(permissions, 'projects', 'create');
  const canUpdateMilestone = hasPermission(permissions, 'projects', 'update');
  const [catName, setCatName] = useState('');

  const projectsQuery = useQuery({
    queryKey: queryKeys.projects({ page: 1, pageSize: 20 }),
    queryFn: () => projectsApi.list({ page: 1, pageSize: 20 }),
  });

  const categoriesQuery = useQuery({
    queryKey: queryKeys.projectCategories,
    queryFn: () => projectsApi.listCategories(),
  });

  const projects = projectsQuery.data?.items ?? [];

  const milestoneQueries = useQueries({
    queries: projects.map((p) => ({
      queryKey: queryKeys.projectMilestones(p.id!),
      queryFn: () => projectsApi.listMilestones(p.id!),
      enabled: Boolean(p.id),
    })),
  });

  const createCategoryMutation = useMutation({
    mutationFn: () => projectsApi.createCategory({ name: catName.trim() }),
    onSuccess: () => {
      setCatName('');
      queryClient.invalidateQueries({ queryKey: queryKeys.projectCategories });
      pushToast({ kind: 'success', title: 'Category created' });
    },
    onError: (err) => {
      pushToast({ kind: 'error', title: err instanceof ApiClientError ? err.title : 'Failed to create category' });
    },
  });

  const updateMilestoneStatusMutation = useMutation({
    mutationFn: ({ projectId, milestoneId, status }: { projectId: string; milestoneId: string; status: string }) =>
      projectsApi.updateMilestone(projectId, milestoneId, { status }),
    onSuccess: (_updated, vars) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.projectMilestones(vars.projectId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.project(vars.projectId) });
      pushToast({ kind: 'success', title: 'Milestone status updated' });
    },
    onError: (err) => {
      pushToast({
        kind: 'error',
        title: err instanceof ApiClientError ? err.title : 'Failed to update milestone',
      });
    },
  });

  const allMilestones = projects.flatMap((p, idx) =>
    (milestoneQueries[idx]?.data?.items ?? []).map((m) => ({ ...m, projectName: p.name, projectKey: p.key }))
  );

  const categories = categoriesQuery.data?.items ?? [];

  return (
    <AppShell breadcrumb={['Milestones & Categories']}>
      <div>
        <h1 className="font-headline text-headline-lg text-on-surface">Milestones &amp; Project Categories</h1>
        <p className="font-body text-body-sm text-text-secondary mt-0.5">
          Milestones across your accessible projects and configurable project categories (FR-PRJ-02, FR-PRJ-05).
        </p>
      </div>

      {/* Milestones */}
      <section className="bg-surface border border-border rounded-md overflow-hidden">
        <div className="px-gutter-lg py-3 border-b border-border">
          <h2 className="font-title text-title-md text-on-surface">Active Milestones ({allMilestones.length})</h2>
        </div>
        {projectsQuery.isLoading ? (
          <div className="p-4"><LoadingState message="Loading milestones..." /></div>
        ) : allMilestones.length === 0 ? (
          <div className="p-4"><EmptyState title="No milestones yet" description="Open any project Overview page to add milestones." /></div>
        ) : (
          <div className="divide-y divide-border">
            {allMilestones.map((m) => (
              <div key={m.id} className="px-gutter-lg py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Flag className="w-4 h-4 text-primary shrink-0" />
                  <div>
                    <Link href={`/projects/${m.projectId}`} className="font-title text-title-sm text-on-surface hover:text-primary">
                      {m.name}
                    </Link>
                    <div className="font-body text-body-sm text-text-secondary tabular-nums">
                      <span className="font-mono text-primary mr-1.5">{m.projectKey}</span>
                      {m.projectName} · Due {formatCalendarDate(m.dueDate)} · {m.completedTaskCount ?? 0}/{m.taskCount ?? 0} tasks
                    </div>
                  </div>
                </div>
                {canUpdateMilestone && m.projectId && m.id ? (
                  <select
                    aria-label={`Status for milestone ${m.name ?? ''}`}
                    value={m.status ?? 'PLANNED'}
                    disabled={updateMilestoneStatusMutation.isPending}
                    onChange={(e) =>
                      updateMilestoneStatusMutation.mutate({
                        projectId: m.projectId!,
                        milestoneId: m.id!,
                        status: e.target.value,
                      })
                    }
                    className="h-8 px-2 rounded border border-border-strong bg-surface font-label text-label-sm"
                  >
                    <option value="PLANNED">Planned</option>
                    <option value="IN_PROGRESS">In Progress</option>
                    <option value="AT_RISK">At Risk</option>
                    <option value="COMPLETED">Completed</option>
                  </select>
                ) : (
                  <span className="px-2 py-0.5 rounded bg-surface-subtle font-label text-label-sm">
                    {m.status}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Project Categories */}
      <section className="bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-title text-title-md text-on-surface flex items-center gap-2">
            <Tag className="w-4 h-4 text-primary" />
            <span>Project Categories ({categories.length})</span>
          </h2>
          {canCreateCategory && (
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="New category (e.g., Odoo)..."
                className="h-9 px-3 rounded border border-border-strong bg-surface text-body-sm"
              />
              <button
                type="button"
                disabled={!catName.trim() || createCategoryMutation.isPending}
                onClick={() => createCategoryMutation.mutate()}
                className="h-9 px-3 rounded bg-primary text-on-primary disabled:opacity-50 font-label text-label-sm inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>
          )}
        </div>

        {categories.length === 0 ? (
          <p className="text-body-sm text-text-secondary">No project categories created yet.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {categories.map((c) => (
              <span key={c.id} className="px-3 py-1.5 rounded bg-surface-subtle border border-border font-label text-label-md text-on-surface">
                {c.name}
              </span>
            ))}
          </div>
        )}
      </section>
    </AppShell>
  );
}
