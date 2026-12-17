'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Trash2 } from 'lucide-react';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { LoadingState } from '@/components/feedback/States';
import { AppShell } from '@/components/layout/AppShell';
import { ProjectTabsHeader } from '@/components/projects/ProjectTabsHeader';
import { AvatarCircle } from '@/components/ui/Badges';
import { ApiClientError } from '@/lib/api/client';
import { projectsApi } from '@/lib/api/projects';
import { queryKeys } from '@/lib/api/queryKeys';
import { rolesApi, usersApi } from '@/lib/api/users';
import { hasPermission } from '@/lib/auth/permissions';
import { useAuthSession } from '@/lib/auth/tokenStore';
import { useFeedbackStore } from '@/lib/feedback/feedbackStore';
import { addisDateTimeToUtcIso, utcIsoToAddisDateTimeInputs } from '@/lib/utils/dates';

function toInitials(name?: string): string {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function ProjectMembersSettingsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const permissions = useAuthSession((s) => s.permissions);
  const pushToast = useFeedbackStore((s) => s.pushToast);

  const canUpdateProject = hasPermission(permissions, 'projects', 'update');

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState('TEAM');
  const [completionRule, setCompletionRule] = useState('ALL_ASSIGNEES_DONE');
  const [status, setStatus] = useState('ACTIVE');
  const [startDate, setStartDate] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endDate, setEndDate] = useState('');
  const [endTime, setEndTime] = useState('');
  const [startError, setStartError] = useState<string | null>(null);
  const [dueError, setDueError] = useState<string | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [conflictMsg, setConflictMsg] = useState<string | null>(null);
  const [newMemberId, setNewMemberId] = useState('');
  const [newRoleId, setNewRoleId] = useState('');
  const [removeMemberTarget, setRemoveMemberTarget] = useState<{ userId: string; name: string } | null>(null);
  const [archiveConfirm, setArchiveConfirm] = useState(false);

  const projectQuery = useQuery({
    queryKey: queryKeys.project(params.id),
    queryFn: () => projectsApi.getById(params.id),
    enabled: Boolean(params.id),
  });
  const membersQuery = useQuery({
    queryKey: queryKeys.projectMembers(params.id),
    queryFn: () => projectsApi.listMembers(params.id),
    enabled: Boolean(params.id),
  });
  const usersQuery = useQuery({
    queryKey: queryKeys.users({ pageSize: 100, status: 'ACTIVE' }),
    queryFn: () => usersApi.list({ page: 1, pageSize: 100, status: 'ACTIVE' }),
    enabled: canUpdateProject,
  });
  const rolesQuery = useQuery({
    queryKey: queryKeys.roles,
    queryFn: () => rolesApi.list(),
    enabled: canUpdateProject,
  });

  useEffect(() => {
    const p = projectQuery.data;
    if (p) {
      setName(p.name ?? '');
      setDescription(p.description ?? '');
      setVisibility(p.visibility ?? 'TEAM');
      setCompletionRule(p.completionRule ?? 'ALL_ASSIGNEES_DONE');
      setStatus(p.status ?? 'ACTIVE');
      const hydratedStart = utcIsoToAddisDateTimeInputs(p.startAt, p.startDate, '09:00');
      const hydratedEnd = utcIsoToAddisDateTimeInputs(p.dueAt, p.endDate, '17:00');
      setStartDate(hydratedStart.date);
      setStartTime(hydratedStart.time);
      setEndDate(hydratedEnd.date);
      setEndTime(hydratedEnd.time);
      setStartError(null);
      setDueError(null);
      setSettingsError(null);
    }
  }, [projectQuery.data]);

  const updateProjectMutation = useMutation({
    mutationFn: () => {
      const startAt =
        startDate && startTime
          ? addisDateTimeToUtcIso(startDate, startTime) ?? undefined
          : undefined;
      const dueAt =
        endDate && endTime
          ? addisDateTimeToUtcIso(endDate, endTime) ?? undefined
          : undefined;

      return projectsApi.update(params.id, {
        name: name.trim(),
        description: description.trim() || undefined,
        visibility,
        completionRule,
        status,
        startAt,
        dueAt,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        version: projectQuery.data?.version,
      });
    },
    onSuccess: (updated) => {
      setConflictMsg(null);
      setSettingsError(null);
      queryClient.setQueryData(queryKeys.project(params.id), updated);
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      pushToast({ kind: 'success', title: 'Project settings updated' });
    },
    onError: (err) => {
      if (err instanceof ApiClientError && err.status === 409) {
        setConflictMsg('This was changed by someone else. Reload?');
        return;
      }
      if (err instanceof ApiClientError && err.fieldErrors) {
        if (err.fieldErrors.startAt || err.fieldErrors.startDate) {
          setStartError(err.fieldErrors.startAt ?? err.fieldErrors.startDate ?? null);
        }
        if (err.fieldErrors.dueAt || err.fieldErrors.endDate) {
          setDueError(err.fieldErrors.dueAt ?? err.fieldErrors.endDate ?? null);
        }
      }
      const message = err instanceof ApiClientError ? err.title : 'Failed to update project';
      setSettingsError(message);
      pushToast({ kind: 'error', title: message });
    },
  });

  const archiveMutation = useMutation({
    mutationFn: () => projectsApi.archiveOrDelete(params.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      pushToast({ kind: 'success', title: 'Project archived' });
      router.push('/projects');
    },
    onError: (err) => {
      pushToast({ kind: 'error', title: err instanceof ApiClientError ? err.title : 'Failed to archive project' });
    },
  });

  const addMemberMutation = useMutation({
    mutationFn: () =>
      projectsApi.addMember(params.id, {
        userId: newMemberId,
        roleId: newRoleId || undefined,
      }),
    onSuccess: () => {
      setNewMemberId('');
      queryClient.invalidateQueries({ queryKey: queryKeys.projectMembers(params.id) });
      pushToast({ kind: 'success', title: 'Member added to project' });
    },
    onError: (err) => {
      pushToast({ kind: 'error', title: err instanceof ApiClientError ? err.title : 'Failed to add member' });
    },
  });

  const updateMemberMutation = useMutation({
    mutationFn: ({ userId, roleId }: { userId: string; roleId: string }) =>
      projectsApi.updateMember(params.id, userId, { roleId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.projectMembers(params.id) });
      pushToast({ kind: 'success', title: 'Member role updated' });
    },
    onError: (err) => {
      pushToast({ kind: 'error', title: err instanceof ApiClientError ? err.title : 'Failed to update member role' });
    },
  });

  const removeMemberMutation = useMutation({
    mutationFn: (userId: string) => projectsApi.removeMember(params.id, userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.projectMembers(params.id) });
      pushToast({ kind: 'success', title: 'Member removed' });
    },
    onError: (err) => {
      pushToast({ kind: 'error', title: err instanceof ApiClientError ? err.title : 'Failed to remove member' });
    },
  });

  if (projectQuery.isLoading) {
    return (
      <AppShell breadcrumb={['Projects', 'Settings']}>
        <LoadingState message="Loading project settings..." />
      </AppShell>
    );
  }

  if (projectQuery.isError || !projectQuery.data) {
    return (
      <AppShell breadcrumb={['Projects', 'Settings']}>
        <div role="alert" className="p-4 rounded border border-danger bg-danger-tint text-on-danger-tint font-label text-label-md">
          {projectQuery.error instanceof ApiClientError ? projectQuery.error.title : 'Project not found.'}
        </div>
      </AppShell>
    );
  }

  const project = projectQuery.data;
  const members = membersQuery.data?.items ?? [];
  const roles = rolesQuery.data?.items ?? [];
  const nonMembers = (usersQuery.data?.items ?? []).filter(
    (u) => u.id && !members.some((m) => m.userId === u.id)
  );

  return (
    <AppShell breadcrumb={['Projects', project.name ?? 'Project', 'Settings']}>
      <ProjectTabsHeader project={project} />

      {conflictMsg && (
        <div role="alert" className="p-3 rounded border border-warning bg-warning-tint text-on-warning-tint flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 font-label text-label-md">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {conflictMsg}
          </span>
          <button
            type="button"
            onClick={() => {
              setConflictMsg(null);
              projectQuery.refetch();
            }}
            className="h-8 px-3 rounded bg-surface border border-warning font-label text-label-sm text-on-surface"
          >
            Reload
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <section className="lg:col-span-7 bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-4">
          <h2 className="font-title text-title-md text-on-surface">Project Members ({members.length})</h2>
          <div className="divide-y divide-border">
            {members.map((m) => (
              <div key={m.userId} className="py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <AvatarCircle initials={toInitials(m.fullName)} />
                  <div className="min-w-0">
                    <div className="font-title text-title-sm text-on-surface truncate">{m.fullName}</div>
                    <div className="font-body text-body-sm text-text-secondary truncate">{m.email}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {canUpdateProject && roles.length > 0 ? (
                    <select
                      aria-label={`Role for ${m.fullName}`}
                      value={m.roleId ?? ''}
                      onChange={(e) =>
                        m.userId && updateMemberMutation.mutate({ userId: m.userId, roleId: e.target.value })
                      }
                      className="h-8 px-2 rounded border border-border-strong bg-surface text-label-sm"
                    >
                      {roles.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="font-label text-label-sm text-text-secondary">{m.roleName}</span>
                  )}
                  {canUpdateProject && m.userId && (
                    <button
                      type="button"
                      onClick={() => setRemoveMemberTarget({ userId: m.userId!, name: m.fullName || m.email || 'this member' })}
                      aria-label={`Remove ${m.fullName}`}
                      className="p-1.5 rounded text-text-muted hover:text-danger"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {canUpdateProject && nonMembers.length > 0 && (
            <div className="pt-3 border-t border-border flex flex-wrap items-center gap-2">
              <select
                value={newMemberId}
                onChange={(e) => setNewMemberId(e.target.value)}
                className="flex-1 h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
              >
                <option value="">Add member to project...</option>
                {nonMembers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName} ({u.email})
                  </option>
                ))}
              </select>
              <select
                value={newRoleId}
                onChange={(e) => setNewRoleId(e.target.value)}
                className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
              >
                <option value="">Default role</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!newMemberId || addMemberMutation.isPending}
                onClick={() => addMemberMutation.mutate()}
                className="h-9 px-3.5 rounded bg-primary text-on-primary disabled:opacity-50 font-label text-label-md"
              >
                Add
              </button>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-4">
          <h2 className="font-title text-title-md text-on-surface">Settings &amp; Visibility</h2>
          {settingsError && (
            <div role="alert" className="p-2.5 rounded border border-danger bg-danger-tint text-on-danger-tint font-label text-label-sm flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{settingsError}</span>
            </div>
          )}
          <div>
            <label className="block font-label text-label-md text-on-surface mb-1">Project Name</label>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} disabled={!canUpdateProject} className="w-full h-9 px-3 rounded border border-border-strong bg-surface text-body-sm disabled:bg-surface-subtle" />
          </div>
          <div>
            <label className="block font-label text-label-md text-on-surface mb-1">Description</label>
            <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} disabled={!canUpdateProject} className="w-full p-2.5 rounded border border-border-strong bg-surface text-body-sm disabled:bg-surface-subtle" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="settings-start-date" className="block font-label text-label-md text-on-surface mb-1">Start (EAT)</label>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  id="settings-start-date"
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    setStartError(null);
                  }}
                  disabled={!canUpdateProject}
                  className="w-full h-9 px-2 rounded border border-border-strong bg-surface text-body-sm tabular-nums disabled:bg-surface-subtle"
                />
                <input
                  id="settings-start-time"
                  type="time"
                  aria-label="Start time (EAT)"
                  value={startTime}
                  onChange={(e) => {
                    setStartTime(e.target.value);
                    setStartError(null);
                  }}
                  disabled={!canUpdateProject}
                  className="w-full h-9 px-2 rounded border border-border-strong bg-surface text-body-sm tabular-nums disabled:bg-surface-subtle"
                />
              </div>
              {startError && <p className="mt-1 text-label-sm text-danger">{startError}</p>}
            </div>
            <div>
              <label htmlFor="settings-end-date" className="block font-label text-label-md text-on-surface mb-1">Deadline (EAT)</label>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  id="settings-end-date"
                  type="date"
                  value={endDate}
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    setDueError(null);
                  }}
                  disabled={!canUpdateProject}
                  className="w-full h-9 px-2 rounded border border-border-strong bg-surface text-body-sm tabular-nums disabled:bg-surface-subtle"
                />
                <input
                  id="settings-end-time"
                  type="time"
                  aria-label="Deadline time (EAT)"
                  value={endTime}
                  onChange={(e) => {
                    setEndTime(e.target.value);
                    setDueError(null);
                  }}
                  disabled={!canUpdateProject}
                  className="w-full h-9 px-2 rounded border border-border-strong bg-surface text-body-sm tabular-nums disabled:bg-surface-subtle"
                />
              </div>
              {dueError && <p className="mt-1 text-label-sm text-danger">{dueError}</p>}
            </div>
          </div>
          <div>
            <label className="block font-label text-label-md text-on-surface mb-1">Visibility</label>
            <select value={visibility} onChange={(e) => setVisibility(e.target.value)} disabled={!canUpdateProject} className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm">
              <option value="PRIVATE">Private (members only)</option>
              <option value="TEAM">Team</option>
              <option value="DEPARTMENT">Department</option>
              <option value="COMPANY">Company</option>
            </select>
          </div>
          <div>
            <label className="block font-label text-label-md text-on-surface mb-1">Task Completion Rule</label>
            <select value={completionRule} onChange={(e) => setCompletionRule(e.target.value)} disabled={!canUpdateProject} className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm">
              <option value="ALL_ASSIGNEES_DONE">All assignees done</option>
              <option value="ANY_ASSIGNEE_DONE">Any assignee done</option>
              <option value="MANUAL">Manual</option>
            </select>
          </div>
          <div>
            <label className="block font-label text-label-md text-on-surface mb-1">Status</label>
            <select value={status} onChange={(e) => setStatus(e.target.value)} disabled={!canUpdateProject} className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm">
              <option value="PLANNED">Planned</option>
              <option value="ACTIVE">Active</option>
              <option value="ON_HOLD">On Hold</option>
              <option value="COMPLETED">Completed</option>
            </select>
          </div>

          {canUpdateProject && (
            <div className="pt-2 border-t border-border flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={archiveMutation.isPending}
                onClick={() => setArchiveConfirm(true)}
                className="h-9 px-3 rounded border border-danger text-danger hover:bg-danger-tint font-label text-label-sm"
              >
                Archive Project
              </button>
              <button
                type="button"
                disabled={updateProjectMutation.isPending}
                onClick={() => {
                  setStartError(null);
                  setDueError(null);
                  setSettingsError(null);
                  let invalid = false;
                  if (Boolean(startDate) !== Boolean(startTime)) {
                    setStartError('Provide both start date and start time.');
                    invalid = true;
                  }
                  if (Boolean(endDate) !== Boolean(endTime)) {
                    setDueError('Provide both deadline date and time.');
                    invalid = true;
                  }
                  const startIso = startDate && startTime ? addisDateTimeToUtcIso(startDate, startTime) : null;
                  const dueIso = endDate && endTime ? addisDateTimeToUtcIso(endDate, endTime) : null;
                  if (startIso && dueIso && new Date(dueIso).getTime() <= new Date(startIso).getTime()) {
                    setDueError('Deadline must be after start time.');
                    invalid = true;
                  }
                  if (!invalid) {
                    updateProjectMutation.mutate();
                  }
                }}
                className="h-9 px-4 rounded bg-primary text-on-primary disabled:opacity-50 font-label text-label-md"
              >
                {updateProjectMutation.isPending ? 'Saving...' : 'Save changes'}
              </button>
            </div>
          )}
        </section>
      </div>

      {removeMemberTarget && (
        <div className="fixed inset-0 z-50 bg-on-background/30 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-3">
            <h2 className="font-headline text-headline-md text-on-surface">Remove project member?</h2>
            <p className="font-body text-body-sm text-text-secondary">
              Remove <strong>{removeMemberTarget.name}</strong> from {project.name}?
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setRemoveMemberTarget(null)} className="h-9 px-3 rounded border border-border-strong">
                Cancel
              </button>
              <button
                type="button"
                disabled={removeMemberMutation.isPending}
                onClick={() => {
                  removeMemberMutation.mutate(removeMemberTarget.userId);
                  setRemoveMemberTarget(null);
                }}
                className="h-9 px-4 rounded bg-danger text-on-danger disabled:opacity-50 font-label text-label-md"
              >
                Confirm Remove
              </button>
            </div>
          </div>
        </div>
      )}

      {archiveConfirm && (
        <div className="fixed inset-0 z-50 bg-on-background/30 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-3">
            <h2 className="font-headline text-headline-md text-on-surface">Archive {project.name}?</h2>
            <p className="font-body text-body-sm text-text-secondary">
              Archiving removes this project from active lists while preserving historical tasks and logs.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setArchiveConfirm(false)} className="h-9 px-3 rounded border border-border-strong">
                Cancel
              </button>
              <button
                type="button"
                disabled={archiveMutation.isPending}
                onClick={() => {
                  setArchiveConfirm(false);
                  archiveMutation.mutate();
                }}
                className="h-9 px-4 rounded bg-danger text-on-danger disabled:opacity-50 font-label text-label-md"
              >
                Confirm Archive
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
