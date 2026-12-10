'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Flag, Plus } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { AppShell } from '@/components/layout/AppShell';
import { ProjectTabsHeader } from '@/components/projects/ProjectTabsHeader';
import { AvatarCircle } from '@/components/ui/Badges';
import { ApiClientError } from '@/lib/api/client';
import { projectsApi } from '@/lib/api/projects';
import { queryKeys } from '@/lib/api/queryKeys';
import { hasPermission } from '@/lib/auth/permissions';
import { useAuthSession } from '@/lib/auth/tokenStore';
import { useFeedbackStore } from '@/lib/feedback/feedbackStore';
import { formatCalendarDate } from '@/lib/utils/dates';

function toInitials(name?: string): string {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function ProjectOverviewPage() {
  const params = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const permissions = useAuthSession((s) => s.permissions);
  const pushToast = useFeedbackStore((s) => s.pushToast);

  const canManageMilestones = hasPermission(permissions, 'projects', 'update');

  const [msName, setMsName] = useState('');
  const [msDueDate, setMsDueDate] = useState('');

  const projectQuery = useQuery({
    queryKey: queryKeys.project(params.id),
    queryFn: () => projectsApi.getById(params.id),
    enabled: Boolean(params.id),
  });
  const categoriesQuery = useQuery({
    queryKey: queryKeys.projectCategories,
    queryFn: () => projectsApi.listCategories(),
  });
  const milestonesQuery = useQuery({
    queryKey: queryKeys.projectMilestones(params.id),
    queryFn: () => projectsApi.listMilestones(params.id),
    enabled: Boolean(params.id),
  });
  const membersQuery = useQuery({
    queryKey: queryKeys.projectMembers(params.id),
    queryFn: () => projectsApi.listMembers(params.id),
    enabled: Boolean(params.id),
  });
  const kpisQuery = useQuery({
    queryKey: queryKeys.projectKpis(params.id),
    queryFn: () => projectsApi.getKpis(params.id),
    enabled: Boolean(params.id),
  });

  const createMilestoneMutation = useMutation({
    mutationFn: () =>
      projectsApi.createMilestone(params.id, {
        name: msName.trim(),
        dueDate: msDueDate || undefined,
        status: 'PLANNED',
      }),
    onSuccess: () => {
      setMsName('');
      setMsDueDate('');
      queryClient.invalidateQueries({ queryKey: queryKeys.projectMilestones(params.id) });
      pushToast({ kind: 'success', title: 'Milestone created' });
    },
    onError: (err) => {
      pushToast({ kind: 'error', title: err instanceof ApiClientError ? err.title : 'Failed to create milestone' });
    },
  });

  if (projectQuery.isLoading) {
    return (
      <AppShell breadcrumb={['Projects', 'Loading...']}>
        <LoadingState message="Loading project..." />
      </AppShell>
    );
  }

  if (projectQuery.isError || !projectQuery.data) {
    return (
      <AppShell breadcrumb={['Projects', 'Unavailable']}>
        <div role="alert" className="p-4 rounded border border-danger bg-danger-tint text-on-danger-tint font-label text-label-md">
          {projectQuery.error instanceof ApiClientError ? projectQuery.error.title : 'Project not found.'}
        </div>
      </AppShell>
    );
  }

  const project = projectQuery.data;
  const categoryName = categoriesQuery.data?.items?.find((c) => c.id === project.categoryId)?.name;
  const pct = Math.round(project.percentComplete ?? 0);
  const milestones = milestonesQuery.data?.items ?? [];
  const members = membersQuery.data?.items ?? [];
  const kpis = kpisQuery.data;

  return (
    <AppShell breadcrumb={['Projects', project.name ?? 'Project']}>
      <ProjectTabsHeader project={{ ...project, categoryName }} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <div className="lg:col-span-8 flex flex-col gap-gutter-md">
          {/* Progress & KPIs */}
          <section className="bg-surface border border-border rounded-md p-gutter-lg">
            <div className="flex items-center justify-between mb-2">
              <h2 className="font-title text-title-md text-on-surface">Project Progress &amp; KPIs</h2>
              <span className="font-headline text-headline-md text-primary tabular-nums">{pct}%</span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-surface-subtle overflow-hidden">
              <div className="h-full bg-primary rounded-full" style={{ width: `${Math.min(100, pct)}%` }} />
            </div>
            <p className="font-body text-body-sm text-text-secondary mt-3">
              {project.description || 'No description provided.'}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-4 pt-4 border-t border-border text-body-sm">
              <div>
                <span className="text-text-secondary block">Tasks Done</span>
                <span className="font-title text-title-md text-on-surface tabular-nums">
                  {project.completedTaskCount ?? 0} / {project.taskCount ?? 0}
                </span>
              </div>
              <div>
                <span className="text-text-secondary block">On-Time Rate</span>
                <span className="font-title text-title-md text-on-surface tabular-nums">
                  {kpis?.onTimeDeliveryRate !== undefined ? `${Math.round(kpis.onTimeDeliveryRate * 100)}%` : '—'}
                </span>
              </div>
              <div>
                <span className="text-text-secondary block">Overdue / Blocked</span>
                <span className="font-title text-title-md text-on-surface tabular-nums">
                  {kpis?.overdueTasks ?? 0} / {kpis?.blockedTasks ?? 0}
                </span>
              </div>
              <div>
                <span className="text-text-secondary block">Schedule</span>
                <span className="font-title text-title-sm text-on-surface tabular-nums">
                  {formatCalendarDate(project.startDate)} → {formatCalendarDate(project.endDate)}
                </span>
              </div>
            </div>
          </section>

          {/* Milestones */}
          <section className="bg-surface border border-border rounded-md overflow-hidden">
            <div className="px-gutter-lg py-3 border-b border-border flex items-center justify-between">
              <h2 className="font-title text-title-md text-on-surface flex items-center gap-2">
                <Flag className="w-4 h-4 text-primary" />
                <span>Milestones ({milestones.length})</span>
              </h2>
              <Link href="/milestones" className="font-label text-label-md text-primary hover:underline">
                All milestones
              </Link>
            </div>

            {canManageMilestones && (
              <div className="p-3 bg-surface-subtle border-b border-border flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={msName}
                  onChange={(e) => setMsName(e.target.value)}
                  placeholder="New milestone name..."
                  className="flex-1 min-w-[180px] h-9 px-3 rounded border border-border-strong bg-surface text-body-sm"
                />
                <input
                  type="date"
                  value={msDueDate}
                  onChange={(e) => setMsDueDate(e.target.value)}
                  className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm tabular-nums"
                />
                <button
                  type="button"
                  disabled={!msName.trim() || createMilestoneMutation.isPending}
                  onClick={() => createMilestoneMutation.mutate()}
                  className="h-9 px-3 rounded bg-primary text-on-primary disabled:opacity-50 font-label text-label-sm inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </div>
            )}

            {milestones.length === 0 ? (
              <div className="p-4">
                <EmptyState title="No milestones yet" description="Add a milestone to group project deliverables by target date." />
              </div>
            ) : (
              <div className="divide-y divide-border">
                {milestones.map((m) => (
                  <div key={m.id} className="px-gutter-lg py-3 flex items-center justify-between gap-3">
                    <div>
                      <div className="font-title text-title-sm text-on-surface">{m.name}</div>
                      <div className="font-body text-body-sm text-text-secondary tabular-nums">
                        Due {formatCalendarDate(m.dueDate)} · {m.completedTaskCount ?? 0}/{m.taskCount ?? 0} tasks (
                        {Math.round(m.percentComplete ?? 0)}%)
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-surface-subtle font-label text-label-sm text-on-surface">
                      {m.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right: Members */}
        <aside className="lg:col-span-4 bg-surface border border-border rounded-md p-gutter-md flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h2 className="font-title text-title-md text-on-surface">Project Team ({members.length})</h2>
            <Link href={`/projects/${project.id}/settings`} className="font-label text-label-sm text-primary hover:underline">
              Manage
            </Link>
          </div>
          {members.length === 0 ? (
            <p className="text-body-sm text-text-secondary py-2">No explicit project members added.</p>
          ) : (
            <div className="divide-y divide-border">
              {members.map((m) => (
                <div key={m.userId} className="py-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <AvatarCircle initials={toInitials(m.fullName)} size="sm" />
                    <span className="font-label text-label-md text-on-surface truncate">{m.fullName}</span>
                  </div>
                  <span className="font-label text-label-sm text-text-secondary">{m.roleName ?? 'Member'}</span>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>
    </AppShell>
  );
}
