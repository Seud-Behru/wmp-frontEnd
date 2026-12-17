'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Search, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { AppShell } from '@/components/layout/AppShell';
import { AvatarCircle } from '@/components/ui/Badges';
import { UserCombobox, type UserComboboxOption } from '@/components/ui/UserCombobox';
import { ApiClientError } from '@/lib/api/client';
import { orgApi, type Department, type Team } from '@/lib/api/org';
import { queryKeys } from '@/lib/api/queryKeys';
import { usersApi } from '@/lib/api/users';
import { canAssignTeamLead, hasPermission } from '@/lib/auth/permissions';
import { useAuthSession } from '@/lib/auth/tokenStore';
import { useFeedbackStore } from '@/lib/feedback/feedbackStore';

function toInitials(name?: string): string {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function TeamCard({
  team,
  department,
  canAssign,
  isPending,
  onRequestAssign,
}: {
  team: Team;
  department?: Department;
  canAssign: boolean;
  isPending: boolean;
  onRequestAssign: (payload: {
    teamId: string;
    teamName: string;
    currentLeadName?: string;
    candidate: UserComboboxOption;
  }) => void;
}) {
  const deptMembersQuery = useQuery({
    queryKey: team.departmentId
      ? queryKeys.unitMembers('departments', team.departmentId)
      : ['org-members', 'departments', 'none'],
    queryFn: () => orgApi.listUnitMembers('departments', team.departmentId!),
    enabled: Boolean(canAssign && team.departmentId),
  });

  const activeDepartmentMembers = useMemo<UserComboboxOption[]>(
    () =>
      (deptMembersQuery.data?.items ?? [])
        .filter((m) => Boolean(m.userId) && (m.status ?? '').toUpperCase() === 'ACTIVE')
        .map((m) => ({
          id: m.userId!,
          fullName: m.fullName || m.email || 'Unnamed member',
          email: m.email,
          subtitle: m.jobTitle,
        })),
    [deptMembersQuery.data]
  );

  const resolvedCurrentLeadName =
    team.leadName ||
    activeDepartmentMembers.find((m) => m.id === team.leadId)?.fullName;

  return (
    <div className="bg-surface border border-border rounded-md p-4 flex flex-col gap-3 justify-between">
      <div className="flex flex-col gap-1.5">
        <div className="flex items-start justify-between gap-2">
          <div className="font-title text-title-sm text-on-surface">{team.name}</div>
          <span className="inline-flex items-center gap-1 font-mono text-mono-sm text-primary tabular-nums shrink-0">
            <Users className="w-3.5 h-3.5" aria-hidden="true" />
            {team.memberCount ?? 0}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-label text-label-sm text-text-secondary">
          <span className="inline-flex items-center gap-1">
            <Building2 className="w-3.5 h-3.5 text-text-muted" aria-hidden="true" />
            {department?.name || 'Cross-department'}
          </span>
        </div>

        <p className="font-body text-body-sm text-text-secondary line-clamp-2">
          {team.description || 'Team'}
        </p>

        <div className="font-body text-body-sm text-text-secondary pt-1">
          Current leader:{' '}
          <strong className="text-on-surface font-medium">
            {resolvedCurrentLeadName || 'Unassigned'}
          </strong>
        </div>
      </div>

      {canAssign && team.id && (
        <div className="pt-3 border-t border-border">
          {team.departmentId ? (
            <UserCombobox
              id={`assign-team-lead-${team.id}`}
              label="Assign team leader"
              placeholder="Search department members..."
              options={activeDepartmentMembers}
              selectedUserId={team.leadId}
              currentPersonName={resolvedCurrentLeadName}
              loading={deptMembersQuery.isLoading}
              disabled={isPending}
              emptyMessage="No active members in this team's department."
              helperText={`Only active members of ${department?.name ?? 'this department'}.`}
              onSelectCandidate={(candidate) =>
                onRequestAssign({
                  teamId: team.id!,
                  teamName: team.name ?? 'this team',
                  currentLeadName: resolvedCurrentLeadName,
                  candidate,
                })
              }
            />
          ) : (
            <p className="font-body text-label-sm text-text-secondary">
              Assign this team to a department in Organization settings before selecting a team leader.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export default function TeamsAndDirectoryPage() {
  const queryClient = useQueryClient();
  const authUser = useAuthSession((s) => s.user);
  const permissions = useAuthSession((s) => s.permissions);
  const pushToast = useFeedbackStore((s) => s.pushToast);

  const canReadUsers = hasPermission(permissions, 'users', 'read');
  const [search, setSearch] = useState('');
  const [assignLeadTarget, setAssignLeadTarget] = useState<{
    teamId: string;
    teamName: string;
    currentLeadName?: string;
    candidate: UserComboboxOption;
  } | null>(null);

  const teamsQuery = useQuery({
    queryKey: queryKeys.teams({ pageSize: 100 }),
    queryFn: () => orgApi.listTeams({ page: 1, pageSize: 100 }),
  });

  const departmentsQuery = useQuery({
    queryKey: queryKeys.departments({ pageSize: 100 }),
    queryFn: () => orgApi.listDepartments({ page: 1, pageSize: 100 }),
  });

  const usersQuery = useQuery({
    queryKey: queryKeys.users({ pageSize: 50, q: search }),
    queryFn: () => usersApi.list({ page: 1, pageSize: 50, q: search.trim() || undefined }),
    enabled: canReadUsers,
  });

  const setTeamLeadMutation = useMutation({
    mutationFn: ({ teamId, userId }: { teamId: string; userId: string }) =>
      orgApi.setTeamLead(teamId, { userId }),
    onSuccess: (updated) => {
      setAssignLeadTarget(null);
      queryClient.invalidateQueries({ queryKey: ['teams'] });
      queryClient.invalidateQueries({ queryKey: ['departments'] });
      if (updated.id) {
        queryClient.invalidateQueries({ queryKey: queryKeys.unitMembers('teams', updated.id) });
      }
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.myPermissions });
      pushToast({
        kind: 'success',
        title: `Team leader updated${updated.leadName ? `: ${updated.leadName}` : ''}`,
      });
    },
    onError: (err) => {
      pushToast({
        kind: 'error',
        title: err instanceof ApiClientError ? err.title : 'Failed to assign team leader',
        description: err instanceof ApiClientError && err.fieldErrors ? Object.values(err.fieldErrors)[0] : undefined,
      });
    },
  });

  const teams = useMemo(
    () => (teamsQuery.data?.items ?? []).filter((t) => !t.archivedAt),
    [teamsQuery.data]
  );
  const departmentsById = useMemo(() => {
    const map = new Map<string, Department>();
    for (const d of departmentsQuery.data?.items ?? []) {
      if (d.id) map.set(d.id, d);
    }
    return map;
  }, [departmentsQuery.data]);
  const directory = usersQuery.data?.items ?? [];

  const usersForbidden =
    !canReadUsers || (usersQuery.error instanceof ApiClientError && usersQuery.error.status === 403);

  return (
    <AppShell breadcrumb={['Teams & Directory']}>
      <div>
        <h1 className="font-headline text-headline-lg text-on-surface">Teams &amp; People Directory</h1>
        <p className="font-body text-body-sm text-text-secondary mt-0.5">
          Teams, team leaders, and searchable people directory from the WMP API.
        </p>
      </div>

      {teamsQuery.isLoading ? (
        <LoadingState message="Loading teams..." />
      ) : teamsQuery.isError ? (
        <EmptyState
          title="Could not load teams"
          description={
            teamsQuery.error instanceof ApiClientError
              ? teamsQuery.error.title
              : 'An error occurred while loading teams.'
          }
        />
      ) : teams.length === 0 ? (
        <EmptyState title="No teams yet" description="Teams created in Organization administration appear here." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-md">
          {teams.map((tm) => {
            const dept = tm.departmentId ? departmentsById.get(tm.departmentId) : undefined;
            const canAssign = canAssignTeamLead(permissions, tm.departmentId, dept?.headId, authUser?.id);
            return (
              <TeamCard
                key={tm.id}
                team={tm}
                department={dept}
                canAssign={canAssign}
                isPending={setTeamLeadMutation.isPending}
                onRequestAssign={setAssignLeadTarget}
              />
            );
          })}
        </div>
      )}

      {usersForbidden ? (
        <EmptyState
          title="People Directory Restricted"
          description="Your current role cannot browse the company people directory."
        />
      ) : (
        <section className="bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-title text-title-md text-on-surface">
              People Directory ({usersQuery.data?.total ?? directory.length})
            </h2>
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, email, or job title..."
                className="w-full h-9 pl-9 pr-3 rounded border border-border-strong bg-surface text-body-sm"
              />
            </div>
          </div>

          {usersQuery.isLoading ? (
            <LoadingState message="Loading directory..." />
          ) : directory.length === 0 ? (
            <EmptyState title="No matching people" description="Try another search term." />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {directory.map((u) => (
                <div key={u.id} className="p-3 rounded border border-border flex items-start gap-3">
                  <AvatarCircle initials={toInitials(u.fullName)} />
                  <div className="min-w-0">
                    <div className="font-title text-title-sm text-on-surface truncate">{u.fullName}</div>
                    <div className="font-body text-body-sm text-text-secondary truncate">{u.jobTitle || 'Team Member'}</div>
                    <div className="font-label text-label-sm text-text-muted truncate">{u.email}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {assignLeadTarget && (
        <div className="fixed inset-0 z-50 bg-on-background/30 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-3">
            <h2 className="font-headline text-headline-md text-on-surface">Assign team leader?</h2>
            <p className="font-body text-body-sm text-text-secondary">
              Assign <strong>{assignLeadTarget.candidate.fullName}</strong> as the leader of{' '}
              <strong>{assignLeadTarget.teamName}</strong>
              {assignLeadTarget.currentLeadName ? ` (replacing ${assignLeadTarget.currentLeadName})` : ''}?
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={setTeamLeadMutation.isPending}
                onClick={() => setAssignLeadTarget(null)}
                className="h-9 px-3 rounded border border-border-strong"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={setTeamLeadMutation.isPending}
                onClick={() =>
                  setTeamLeadMutation.mutate({
                    teamId: assignLeadTarget.teamId,
                    userId: assignLeadTarget.candidate.id,
                  })
                }
                className="h-9 px-4 rounded bg-primary text-on-primary disabled:opacity-50 font-label text-label-md"
              >
                {setTeamLeadMutation.isPending ? 'Assigning...' : 'Confirm Assign'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
