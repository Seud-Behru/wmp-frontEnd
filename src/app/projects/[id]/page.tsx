'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Flag, Pencil, Plus } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { AppShell } from '@/components/layout/AppShell';
import { ProjectTabsHeader } from '@/components/projects/ProjectTabsHeader';
import { AvatarCircle } from '@/components/ui/Badges';
import { ApiClientError } from '@/lib/api/client';
import { projectsApi, type Milestone } from '@/lib/api/projects';
import { queryKeys } from '@/lib/api/queryKeys';
import { hasPermission } from '@/lib/auth/permissions';
import { useAuthSession } from '@/lib/auth/tokenStore';
import { useFeedbackStore } from '@/lib/feedback/feedbackStore';
import { formatCalendarDate, formatScheduleDateTimeAddis } from '@/lib/utils/dates';

const MILESTONE_STATUSES = [
  { value: 'PLANNED', label: 'Planned' },
  { value: 'IN_PROGRESS', label: 'In Progress' },
  { value: 'AT_RISK', label: 'At Risk' },
  { value: 'COMPLETED', label: 'Completed' },
] as const;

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
  const [editingMilestone, setEditingMilestone] = useState<Milestone | null>(null);
  const [editMsName, setEditMsName] = useState('');
  const [editMsDescription, setEditMsDescription] = useState('');
  const [editMsDueDate, setEditMsDueDate] = useState('');
  const [editMsStatus, setEditMsStatus] = useState('PLANNED');
  const [editMsError, setEditMsError] = useState<string | null>(null);

  useEffect(() => {
    if (!editingMilestone) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setEditingMilestone(null);
        setEditMsError(null);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [editingMilestone]);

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

  const updateMilestoneMutation = useMutation({
    mutationFn: (input: { milestoneId: string; name: string; description?: string; dueDate?: string; status: string }) =>
      projectsApi.updateMilestone(params.id, input.milestoneId, {
        name: input.name,
        description: input.description,
        dueDate: input.dueDate,
        status: input.status,
      }),
    onSuccess: () => {
      setEditingMilestone(null);
      setEditMsError(null);
      queryClient.invalidateQueries({ queryKey: queryKeys.projectMilestones(params.id) });
      queryClient.invalidateQueries({ queryKey: queryKeys.project(params.id) });
      pushToast({ kind: 'success', title: 'Milestone updated' });
    },
    onError: (err) => {
      const msg = err instanceof ApiClientError ? err.title : 'Failed to update milestone';
      setEditMsError(msg);
      pushToast({ kind: 'error', title: msg });
    },
  });

  const openEditMilestone = (m: Milestone) => {
    setEditingMilestone(m);
    setEditMsName(m.name ?? '');
    setEditMsDescription(m.description ?? '');
    setEditMsDueDate(m.dueDate ? m.dueDate.slice(0, 10) : '');
    setEditMsStatus(m.status ?? 'PLANNED');
    setEditMsError(null);
  };

  const handleSaveMilestone = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMilestone?.id) return;
    const trimmedName = editMsName.trim();
    if (!trimmedName) {
      setEditMsError('Milestone name is required.');
      return;
    }
    setEditMsError(null);
    updateMilestoneMutation.mutate({
      milestoneId: editingMilestone.id,
      name: trimmedName,
      description: editMsDescription.trim() || undefined,
      dueDate: editMsDueDate || undefined,
      status: editMsStatus,
    });
  };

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
                <span className="text-text-secondary block">Schedule (EAT)</span>
                <span className="font-title text-title-sm text-on-surface tabular-nums">
                  {formatScheduleDateTimeAddis(project.startAt, project.startDate)} → {formatScheduleDateTimeAddis(project.dueAt, project.endDate)}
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
                    <div className="min-w-0">
                      <div className="font-title text-title-sm text-on-surface">{m.name}</div>
                      {m.description && (
                        <p className="font-body text-body-sm text-text-secondary truncate">{m.description}</p>
                      )}
                      <div className="font-body text-body-sm text-text-secondary tabular-nums">
                        Due {formatCalendarDate(m.dueDate)} · {m.completedTaskCount ?? 0}/{m.taskCount ?? 0} tasks (
                        {Math.round(m.percentComplete ?? 0)}%)
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="px-2 py-0.5 rounded bg-surface-subtle font-label text-label-sm text-on-surface">
                        {m.status}
                      </span>
                      {canManageMilestones && m.id && (
                        <button
                          type="button"
                          onClick={() => openEditMilestone(m)}
                          aria-label={`Edit milestone ${m.name ?? ''}`}
                          className="h-8 px-2.5 rounded border border-border-strong hover:bg-surface-subtle font-label text-label-sm inline-flex items-center gap-1"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Edit
                        </button>
                      )}
                    </div>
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
            {canManageMilestones && (
              <Link href={`/projects/${project.id}/settings`} className="font-label text-label-sm text-primary hover:underline">
                Manage
              </Link>
            )}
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

      {editingMilestone && (
        <div
          className="fixed inset-0 z-50 bg-on-background/30 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-milestone-title"
          onClick={() => {
            setEditingMilestone(null);
            setEditMsError(null);
          }}
        >
          <form
            onSubmit={handleSaveMilestone}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-3"
          >
            <h2 id="edit-milestone-title" className="font-headline text-headline-md text-on-surface">
              Edit Milestone
            </h2>

            {editMsError && (
              <div role="alert" className="p-2.5 rounded border border-danger bg-danger-tint text-on-danger-tint font-label text-label-sm">
                {editMsError}
              </div>
            )}

            <div>
              <label htmlFor="edit-milestone-name" className="block font-label text-label-sm text-on-surface mb-1">
                Name <span className="text-danger">*</span>
              </label>
              <input
                id="edit-milestone-name"
                type="text"
                autoFocus
                value={editMsName}
                onChange={(e) => {
                  setEditMsName(e.target.value);
                  if (editMsError) setEditMsError(null);
                }}
                className="w-full h-9 px-3 rounded border border-border-strong bg-surface text-body-sm"
              />
            </div>

            <div>
              <label htmlFor="edit-milestone-desc" className="block font-label text-label-sm text-on-surface mb-1">
                Description
              </label>
              <textarea
                id="edit-milestone-desc"
                rows={2}
                value={editMsDescription}
                onChange={(e) => setEditMsDescription(e.target.value)}
                className="w-full p-2.5 rounded border border-border-strong bg-surface text-body-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="edit-milestone-due" className="block font-label text-label-sm text-on-surface mb-1">
                  Due Date
                </label>
                <input
                  id="edit-milestone-due"
                  type="date"
                  value={editMsDueDate}
                  onChange={(e) => setEditMsDueDate(e.target.value)}
                  className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="edit-milestone-status" className="block font-label text-label-sm text-on-surface mb-1">
                  Status
                </label>
                <select
                  id="edit-milestone-status"
                  value={editMsStatus}
                  onChange={(e) => setEditMsStatus(e.target.value)}
                  className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
                >
                  {MILESTONE_STATUSES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                  {!MILESTONE_STATUSES.some((s) => s.value === editMsStatus) && editMsStatus && (
                    <option value={editMsStatus}>{editMsStatus}</option>
                  )}
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setEditingMilestone(null);
                  setEditMsError(null);
                }}
                className="h-9 px-3 rounded border border-border-strong font-label text-label-md"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!editMsName.trim() || updateMilestoneMutation.isPending}
                className="h-9 px-4 rounded bg-primary text-on-primary disabled:opacity-50 font-label text-label-md"
              >
                {updateMilestoneMutation.isPending ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
