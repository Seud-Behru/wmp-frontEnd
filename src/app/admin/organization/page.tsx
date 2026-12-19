'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, Building2, Layers, Plus, Trash2, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { ForbiddenState } from '@/components/feedback/ForbiddenState';
import { AppShell } from '@/components/layout/AppShell';
import { UserCombobox, type UserComboboxOption } from '@/components/ui/UserCombobox';
import { ApiClientError } from '@/lib/api/client';
import { orgApi, type Department, type OrgUnitKind, type Team } from '@/lib/api/org';
import { queryKeys } from '@/lib/api/queryKeys';
import { usersApi } from '@/lib/api/users';
import { canAssignDepartmentHead, canAssignTeamLead, canCreateDepartments, canManageOrganization, hasPermission } from '@/lib/auth/permissions';
import { useAuthSession } from '@/lib/auth/tokenStore';
import { useFeedbackStore } from '@/lib/feedback/feedbackStore';
import { formatCalendarDate } from '@/lib/utils/dates';

type SelectedUnit = { kind: OrgUnitKind; id: string } | null;

export default function AdminOrganizationPage() {
  const queryClient = useQueryClient();
  const authUser = useAuthSession((s) => s.user);
  const permissions = useAuthSession((s) => s.permissions);
  const pushToast = useFeedbackStore((s) => s.pushToast);

  const canAccessOrg = canManageOrganization(permissions);
  const canManageOrg = canAccessOrg;
  const canCreateDept = canCreateDepartments(permissions);
  const canReadUsers = hasPermission(permissions, 'users', 'read');
  const canAssignHead = canAssignDepartmentHead(permissions);

  const [selected, setSelected] = useState<SelectedUnit>(null);
  const [addMemberId, setAddMemberId] = useState('');
  const [createKind, setCreateKind] = useState<OrgUnitKind | null>(null);
  const [formName, setFormName] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formStartDate, setFormStartDate] = useState('');
  const [formEndDate, setFormEndDate] = useState('');
  const [formDeptId, setFormDeptId] = useState('');
  const [removeMemberTarget, setRemoveMemberTarget] = useState<{ kind: OrgUnitKind; id: string; userId: string; name: string } | null>(null);
  const [archiveUnitTarget, setArchiveUnitTarget] = useState<{ kind: OrgUnitKind; id: string; name: string } | null>(null);
  const [assignHeadTarget, setAssignHeadTarget] = useState<{
    deptId: string;
    deptName: string;
    currentHeadName?: string;
    candidate: UserComboboxOption;
  } | null>(null);
  const [assignLeadTarget, setAssignLeadTarget] = useState<{
    teamId: string;
    teamName: string;
    currentLeadName?: string;
    candidate: UserComboboxOption;
  } | null>(null);

  const deptsQuery = useQuery({
    queryKey: queryKeys.departments({ pageSize: 100 }),
    queryFn: () => orgApi.listDepartments({ page: 1, pageSize: 100 }),
    enabled: canAccessOrg,
  });
  const teamsQuery = useQuery({
    queryKey: queryKeys.teams({ pageSize: 100 }),
    queryFn: () => orgApi.listTeams({ page: 1, pageSize: 100 }),
    enabled: canAccessOrg,
  });
  const groupsQuery = useQuery({
    queryKey: queryKeys.groups({ pageSize: 100 }),
    queryFn: () => orgApi.listGroups({ page: 1, pageSize: 100 }),
    enabled: canAccessOrg,
  });
  const programsQuery = useQuery({
    queryKey: queryKeys.programs({ pageSize: 100 }),
    queryFn: () => orgApi.listPrograms({ page: 1, pageSize: 100 }),
    enabled: canAccessOrg,
  });
  const usersQuery = useQuery({
    queryKey: queryKeys.users({ pageSize: 100, status: 'ACTIVE' }),
    queryFn: () => usersApi.list({ page: 1, pageSize: 100, status: 'ACTIVE' }),
    enabled: canAccessOrg && canReadUsers,
  });

  const departments = useMemo(() => deptsQuery.data?.items ?? [], [deptsQuery.data]);
  const teams = useMemo(() => teamsQuery.data?.items ?? [], [teamsQuery.data]);
  const groups = useMemo(() => groupsQuery.data?.items ?? [], [groupsQuery.data]);
  const programs = useMemo(() => programsQuery.data?.items ?? [], [programsQuery.data]);
  const users = useMemo(() => usersQuery.data?.items ?? [], [usersQuery.data]);

  const activeUnit: SelectedUnit =
    selected ??
    (departments[0]?.id
      ? { kind: 'departments', id: departments[0].id }
      : teams[0]?.id
      ? { kind: 'teams', id: teams[0].id }
      : null);

  const membersQuery = useQuery({
    queryKey: activeUnit ? queryKeys.unitMembers(activeUnit.kind, activeUnit.id) : ['org-members', 'none'],
    queryFn: () => orgApi.listUnitMembers(activeUnit!.kind, activeUnit!.id),
    enabled: Boolean(activeUnit),
  });

  const selectedTeamEntity: Team | undefined =
    activeUnit?.kind === 'teams' ? teams.find((t) => t.id === activeUnit.id) : undefined;
  const selectedTeamDepartment: Department | undefined =
    selectedTeamEntity?.departmentId
      ? departments.find((d) => d.id === selectedTeamEntity.departmentId)
      : undefined;
  const canAssignSelectedTeamLead =
    activeUnit?.kind === 'teams' &&
    canAssignTeamLead(
      permissions,
      selectedTeamEntity?.departmentId,
      selectedTeamDepartment?.headId,
      authUser?.id
    );

  const selectedTeamDeptMembersQuery = useQuery({
    queryKey: selectedTeamEntity?.departmentId
      ? queryKeys.unitMembers('departments', selectedTeamEntity.departmentId)
      : ['org-members', 'departments', 'none'],
    queryFn: () => orgApi.listUnitMembers('departments', selectedTeamEntity!.departmentId!),
    enabled: Boolean(canAssignSelectedTeamLead && selectedTeamEntity?.departmentId),
  });

  const invalidateAllOrg = () => {
    queryClient.invalidateQueries({ queryKey: ['departments'] });
    queryClient.invalidateQueries({ queryKey: ['teams'] });
    queryClient.invalidateQueries({ queryKey: ['groups'] });
    queryClient.invalidateQueries({ queryKey: ['programs'] });
    if (activeUnit) {
      queryClient.invalidateQueries({ queryKey: queryKeys.unitMembers(activeUnit.kind, activeUnit.id) });
    }
  };

  const addMemberMutation = useMutation({
    mutationFn: ({ kind, id, userId }: { kind: OrgUnitKind; id: string; userId: string }) =>
      orgApi.addUnitMember(kind, id, userId),
    onSuccess: () => {
      setAddMemberId('');
      invalidateAllOrg();
      pushToast({ kind: 'success', title: 'Member added' });
    },
    onError: (err) => {
      pushToast({ kind: 'error', title: err instanceof ApiClientError ? err.title : 'Failed to add member' });
    },
  });

  const removeMemberMutation = useMutation({
    mutationFn: ({ kind, id, userId }: { kind: OrgUnitKind; id: string; userId: string }) =>
      orgApi.removeUnitMember(kind, id, userId),
    onSuccess: () => {
      invalidateAllOrg();
      pushToast({ kind: 'success', title: 'Member removed' });
    },
    onError: (err) => {
      pushToast({ kind: 'error', title: err instanceof ApiClientError ? err.title : 'Failed to remove member' });
    },
  });

  const createUnitMutation = useMutation({
    mutationFn: async () => {
      if (!createKind) return;
      if (createKind === 'departments') {
        if (!canCreateDept) throw new Error('Only an owner or admin can create departments.');
        return orgApi.createDepartment({ name: formName.trim() });
      }
      if (createKind === 'teams') {
        return orgApi.createTeam({
          name: formName.trim(),
          description: formDesc.trim() || undefined,
          departmentId: formDeptId || undefined,
        });
      }
      if (createKind === 'groups') {
        return orgApi.createGroup({ name: formName.trim(), description: formDesc.trim() || undefined });
      }
      return orgApi.createProgram({
        name: formName.trim(),
        description: formDesc.trim() || undefined,
        startDate: formStartDate || undefined,
        endDate: formEndDate || undefined,
        status: 'ACTIVE',
      });
    },
    onSuccess: () => {
      setCreateKind(null);
      setFormName('');
      setFormDesc('');
      setFormStartDate('');
      setFormEndDate('');
      setFormDeptId('');
      invalidateAllOrg();
      pushToast({ kind: 'success', title: 'Organization unit created' });
    },
    onError: (err) => {
      pushToast({ kind: 'error', title: err instanceof ApiClientError ? err.title : 'Failed to create unit' });
    },
  });

  const archiveUnitMutation = useMutation({
    mutationFn: async (unit: { kind: OrgUnitKind; id: string }) => {
      if (unit.kind === 'departments') return orgApi.updateDepartment(unit.id, { archive: true });
      if (unit.kind === 'teams') return orgApi.updateTeam(unit.id, { archive: true });
      if (unit.kind === 'groups') return orgApi.updateGroup(unit.id, { archive: true });
      return orgApi.updateProgram(unit.id, { archive: true });
    },
    onSuccess: () => {
      setSelected(null);
      invalidateAllOrg();
      pushToast({ kind: 'success', title: 'Unit archived' });
    },
    onError: (err) => {
      pushToast({ kind: 'error', title: err instanceof ApiClientError ? err.title : 'Unable to archive unit' });
    },
  });

  const setDepartmentHeadMutation = useMutation({
    mutationFn: ({ deptId, userId }: { deptId: string; userId: string }) =>
      orgApi.setDepartmentHead(deptId, { userId }),
    onSuccess: (updated) => {
      setAssignHeadTarget(null);
      invalidateAllOrg();
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.myPermissions });
      pushToast({
        kind: 'success',
        title: `Department head updated${updated.headName ? `: ${updated.headName}` : ''}`,
      });
    },
    onError: (err) => {
      pushToast({
        kind: 'error',
        title: err instanceof ApiClientError ? err.title : 'Failed to assign department head',
        description: err instanceof ApiClientError && err.fieldErrors ? Object.values(err.fieldErrors)[0] : undefined,
      });
    },
  });

  const setTeamLeadMutation = useMutation({
    mutationFn: ({ teamId, userId }: { teamId: string; userId: string }) =>
      orgApi.setTeamLead(teamId, { userId }),
    onSuccess: (updated) => {
      setAssignLeadTarget(null);
      invalidateAllOrg();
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

  const isLoading = deptsQuery.isLoading || teamsQuery.isLoading || groupsQuery.isLoading || programsQuery.isLoading;

  const selectedEntity = activeUnit
    ? activeUnit.kind === 'departments'
      ? departments.find((d) => d.id === activeUnit.id)
      : activeUnit.kind === 'teams'
      ? teams.find((t) => t.id === activeUnit.id)
      : activeUnit.kind === 'groups'
      ? groups.find((g) => g.id === activeUnit.id)
      : programs.find((p) => p.id === activeUnit.id)
    : undefined;

  const selectedDepartmentEntity: Department | undefined =
    activeUnit?.kind === 'departments' ? (selectedEntity as Department | undefined) : undefined;

  const currentMembers = membersQuery.data?.items ?? [];
  const availableToAdd = users.filter((u) => u.id && !currentMembers.some((m) => m.userId === u.id));

  const departmentHeadOptions = useMemo<UserComboboxOption[]>(
    () =>
      users
        .filter((u) => Boolean(u.id) && (u.status ?? 'ACTIVE').toUpperCase() === 'ACTIVE')
        .map((u) => ({
          id: u.id!,
          fullName: u.fullName || u.email || 'Unnamed user',
          email: u.email,
          subtitle: u.jobTitle,
        })),
    [users]
  );

  const teamLeadOptions = useMemo<UserComboboxOption[]>(
    () =>
      (selectedTeamDeptMembersQuery.data?.items ?? [])
        .filter((m) => Boolean(m.userId) && (m.status ?? '').toUpperCase() === 'ACTIVE')
        .map((m) => ({
          id: m.userId!,
          fullName: m.fullName || m.email || 'Unnamed member',
          email: m.email,
          subtitle: m.jobTitle,
        })),
    [selectedTeamDeptMembersQuery.data]
  );

  const currentDeptHeadName =
    selectedDepartmentEntity?.headName ||
    users.find((u) => u.id === selectedDepartmentEntity?.headId)?.fullName ||
    currentMembers.find((m) => m.userId === selectedDepartmentEntity?.headId)?.fullName;

  const currentTeamLeadName =
    selectedTeamEntity?.leadName ||
    users.find((u) => u.id === selectedTeamEntity?.leadId)?.fullName ||
    currentMembers.find((m) => m.userId === selectedTeamEntity?.leadId)?.fullName;

  if (permissions && !canAccessOrg) {
    return (
      <AppShell breadcrumb={['Administration', 'Organization']}>
        <ForbiddenState />
      </AppShell>
    );
  }

  return (
    <AppShell breadcrumb={['Administration', 'Organization']}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Organization</h1>
          <p className="font-body text-body-sm text-text-secondary mt-0.5">
            Departments, teams, groups, and programs from the WMP API.
          </p>
        </div>

        {canManageOrg && (
          <div className="flex flex-wrap gap-1.5">
            {(['departments', 'teams', 'groups', 'programs'] as OrgUnitKind[]).filter((k) => k !== 'departments' || canCreateDept).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setCreateKind(k)}
                className="h-9 px-3 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-sm inline-flex items-center gap-1 capitalize"
              >
                <Plus className="w-3.5 h-3.5 text-primary" /> {k.slice(0, -1)}
              </button>
            ))}
          </div>
        )}
      </div>

      {isLoading ? (
        <LoadingState message="Loading organization units..." />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
          {/* Left Tree */}
          <section className="lg:col-span-5 bg-surface border border-border rounded-md p-4 flex flex-col gap-3">
            <div className="pb-2 border-b border-border flex items-center justify-between">
              <span className="font-title text-title-sm text-on-surface">Units</span>
              <span className="font-mono text-mono-sm text-text-secondary tabular-nums">
                {departments.length} depts · {teams.length} teams
              </span>
            </div>

            <div>
              <div className="px-2 pb-1 font-label text-label-sm text-text-muted uppercase">Departments &amp; Teams</div>
              {departments.length === 0 && teams.length === 0 ? (
                <p className="px-2 text-body-sm text-text-secondary">No departments or teams yet.</p>
              ) : (
                <div className="flex flex-col gap-1">
                  {departments.map((d) => {
                    const dTeams = teams.filter((t) => t.departmentId === d.id);
                    return (
                      <div key={d.id} className="flex flex-col gap-0.5">
                        <button
                          type="button"
                          onClick={() => d.id && setSelected({ kind: 'departments', id: d.id })}
                          className={`w-full px-2.5 py-2 rounded text-left flex items-center justify-between ${
                            activeUnit?.kind === 'departments' && activeUnit.id === d.id
                              ? 'bg-primary-tint text-on-primary-tint'
                              : 'hover:bg-surface-subtle'
                          }`}
                        >
                          <span className="flex items-center gap-2 font-label text-label-md">
                            <Building2 className="w-4 h-4 text-primary" /> {d.name}
                          </span>
                          <span className="font-mono text-label-sm tabular-nums">{d.memberCount ?? 0}</span>
                        </button>
                        <div className="pl-6 flex flex-col gap-0.5">
                          {dTeams.map((tm) => (
                            <button
                              key={tm.id}
                              type="button"
                              onClick={() => tm.id && setSelected({ kind: 'teams', id: tm.id })}
                              className={`w-full px-2.5 py-1.5 rounded text-left flex items-center justify-between text-body-sm ${
                                activeUnit?.kind === 'teams' && activeUnit.id === tm.id
                                  ? 'bg-primary-tint text-on-primary-tint font-medium'
                                  : 'hover:bg-surface-subtle'
                              }`}
                            >
                              <span>{tm.name}</span>
                              <span className="font-mono text-label-sm tabular-nums">{tm.memberCount ?? 0}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}

                  {teams
                    .filter((t) => !t.departmentId)
                    .map((tm) => (
                      <button
                        key={tm.id}
                        type="button"
                        onClick={() => tm.id && setSelected({ kind: 'teams', id: tm.id })}
                        className={`w-full px-2.5 py-1.5 rounded text-left flex items-center justify-between text-body-sm ${
                          activeUnit?.kind === 'teams' && activeUnit.id === tm.id
                            ? 'bg-primary-tint text-on-primary-tint font-medium'
                            : 'hover:bg-surface-subtle'
                        }`}
                      >
                        <span>{tm.name}</span>
                        <span className="font-mono text-label-sm tabular-nums">{tm.memberCount ?? 0}</span>
                      </button>
                    ))}
                </div>
              )}
            </div>

            <div className="pt-2 border-t border-border">
              <div className="px-2 pb-1 font-label text-label-sm text-text-muted uppercase">Groups</div>
              {groups.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => g.id && setSelected({ kind: 'groups', id: g.id })}
                  className={`w-full px-2.5 py-1.5 rounded text-left flex items-center justify-between text-body-sm ${
                    activeUnit?.kind === 'groups' && activeUnit.id === g.id
                      ? 'bg-primary-tint text-on-primary-tint font-medium'
                      : 'hover:bg-surface-subtle'
                  }`}
                >
                  <span className="flex items-center gap-1.5"><Users className="w-3.5 h-3.5" /> {g.name}</span>
                  <span className="font-mono text-label-sm tabular-nums">{g.memberCount ?? 0}</span>
                </button>
              ))}
            </div>

            <div className="pt-2 border-t border-border">
              <div className="px-2 pb-1 font-label text-label-sm text-text-muted uppercase">Programs</div>
              {programs.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => p.id && setSelected({ kind: 'programs', id: p.id })}
                  className={`w-full px-2.5 py-1.5 rounded text-left flex items-center justify-between text-body-sm ${
                    activeUnit?.kind === 'programs' && activeUnit.id === p.id
                      ? 'bg-primary-tint text-on-primary-tint font-medium'
                      : 'hover:bg-surface-subtle'
                  }`}
                >
                  <span className="flex items-center gap-1.5 truncate"><Layers className="w-3.5 h-3.5 shrink-0" /> {p.name}</span>
                  <span className="font-mono text-label-sm tabular-nums">{p.memberCount ?? 0}</span>
                </button>
              ))}
            </div>
          </section>

          {/* Right Unit Details & Members */}
          <section className="lg:col-span-7 bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-4">
            {!activeUnit || !selectedEntity ? (
              <EmptyState title="Select a unit" description="Choose a department, team, group, or program to view its members." />
            ) : (
              <>
                <div className="border-b border-border pb-3 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-headline text-headline-md text-on-surface">{selectedEntity.name}</h2>
                    {activeUnit.kind === 'departments' && (
                      <p className="font-body text-body-sm text-text-secondary mt-0.5">
                        Department head:{' '}
                        <strong className="text-on-surface font-medium">
                          {currentDeptHeadName || 'Unassigned'}
                        </strong>
                      </p>
                    )}
                    {activeUnit.kind === 'teams' && (
                      <p className="font-body text-body-sm text-text-secondary mt-0.5">
                        {selectedTeamDepartment ? `${selectedTeamDepartment.name} · ` : ''}
                        Team leader:{' '}
                        <strong className="text-on-surface font-medium">
                          {currentTeamLeadName || 'Unassigned'}
                        </strong>
                      </p>
                    )}
                    {'description' in selectedEntity && selectedEntity.description && (
                      <p className="font-body text-body-sm text-text-secondary mt-0.5">{selectedEntity.description}</p>
                    )}
                    {activeUnit.kind === 'programs' && 'startDate' in selectedEntity && (
                      <p className="font-mono text-label-sm text-text-muted mt-1 tabular-nums">
                        {formatCalendarDate(typeof selectedEntity.startDate === 'string' ? selectedEntity.startDate : undefined)} →{' '}
                        {formatCalendarDate(typeof (selectedEntity as { endDate?: unknown }).endDate === 'string' ? (selectedEntity as { endDate?: string }).endDate : undefined)}
                      </p>
                    )}
                  </div>
                  {canManageOrg && (
                    <button
                      type="button"
                      disabled={archiveUnitMutation.isPending}
                      onClick={() =>
                        setArchiveUnitTarget({
                          kind: activeUnit.kind,
                          id: activeUnit.id,
                          name: selectedEntity.name ?? 'this unit',
                        })
                      }
                      className="h-8 px-2.5 rounded border border-border-strong hover:border-danger hover:text-danger font-label text-label-sm inline-flex items-center gap-1"
                    >
                      <Archive className="w-3.5 h-3.5" /> Archive
                    </button>
                  )}
                </div>

                {activeUnit.kind === 'departments' && canAssignHead && selectedDepartmentEntity?.id && (
                  <div className="p-3 rounded border border-border bg-surface-subtle">
                    <UserCombobox
                      id="assign-department-head"
                      label="Assign department head"
                      placeholder="Search active users..."
                      options={departmentHeadOptions}
                      selectedUserId={selectedDepartmentEntity.headId}
                      currentPersonName={currentDeptHeadName}
                      loading={usersQuery.isLoading}
                      disabled={setDepartmentHeadMutation.isPending}
                      emptyMessage="No active users found."
                      onSelectCandidate={(candidate) =>
                        setAssignHeadTarget({
                          deptId: selectedDepartmentEntity.id!,
                          deptName: selectedDepartmentEntity.name ?? 'this department',
                          currentHeadName: currentDeptHeadName,
                          candidate,
                        })
                      }
                    />
                  </div>
                )}

                {activeUnit.kind === 'teams' && canAssignSelectedTeamLead && selectedTeamEntity?.id && (
                  <div className="p-3 rounded border border-border bg-surface-subtle">
                    <UserCombobox
                      id="assign-team-lead-org"
                      label="Assign team leader"
                      placeholder="Search active department members..."
                      options={teamLeadOptions}
                      selectedUserId={selectedTeamEntity.leadId}
                      currentPersonName={currentTeamLeadName}
                      loading={selectedTeamDeptMembersQuery.isLoading}
                      disabled={!selectedTeamEntity.departmentId || setTeamLeadMutation.isPending}
                      emptyMessage="No active members in this team's department."
                      helperText={
                        selectedTeamEntity.departmentId
                          ? `Showing active members of ${selectedTeamDepartment?.name ?? 'this department'}.`
                          : 'Link this team to a department before assigning a team leader.'
                      }
                      onSelectCandidate={(candidate) =>
                        setAssignLeadTarget({
                          teamId: selectedTeamEntity.id!,
                          teamName: selectedTeamEntity.name ?? 'this team',
                          currentLeadName: currentTeamLeadName,
                          candidate,
                        })
                      }
                    />
                  </div>
                )}

                {canManageOrg && (
                  <div className="p-3 rounded border border-border bg-surface-subtle flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Select member to add"
                      value={addMemberId}
                      onChange={(e) => setAddMemberId(e.target.value)}
                      className="flex-1 h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
                    >
                      <option value="">Add member...</option>
                      {availableToAdd.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.fullName} ({u.email})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!addMemberId || addMemberMutation.isPending}
                      onClick={() => {
                        if (addMemberId) {
                          addMemberMutation.mutate({ kind: activeUnit.kind, id: activeUnit.id, userId: addMemberId });
                        }
                      }}
                      className="h-9 px-3.5 rounded bg-primary text-on-primary disabled:opacity-50 font-label text-label-sm inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add
                    </button>
                  </div>
                )}

                {membersQuery.isLoading ? (
                  <LoadingState message="Loading members..." />
                ) : currentMembers.length === 0 ? (
                  <EmptyState title="No members yet" description="Add organization members to this unit." />
                ) : (
                  <div className="divide-y divide-border">
                    {currentMembers.map((m) => (
                      <div key={m.userId} className="py-2.5 flex items-center justify-between gap-2">
                        <div>
                          <div className="font-title text-title-sm text-on-surface">{m.fullName}</div>
                          <div className="font-body text-body-sm text-text-secondary">
                            {m.jobTitle || 'Member'} · {m.email}
                          </div>
                        </div>
                        {canManageOrg && m.userId && (
                          <button
                            type="button"
                            disabled={removeMemberMutation.isPending}
                            onClick={() =>
                              setRemoveMemberTarget({
                                kind: activeUnit.kind,
                                id: activeUnit.id,
                                userId: m.userId!,
                                name: m.fullName || m.email || 'this member',
                              })
                            }
                            aria-label={`Remove ${m.fullName}`}
                            className="p-1.5 rounded text-text-muted hover:text-danger hover:bg-danger-tint/40"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      )}

      {/* Create Unit Modal */}
      {createKind && (
        <div className="fixed inset-0 z-50 bg-on-background/30 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-3">
            <h2 className="font-headline text-headline-md text-on-surface capitalize">
              Create {createKind.slice(0, -1)}
            </h2>
            <input
              type="text"
              placeholder="Name"
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              className="h-9 px-3 rounded border border-border-strong text-body-sm"
            />
            {createKind !== 'departments' && (
              <textarea
                rows={2}
                placeholder="Description (optional)"
                value={formDesc}
                onChange={(e) => setFormDesc(e.target.value)}
                className="p-2.5 rounded border border-border-strong text-body-sm"
              />
            )}
            {createKind === 'teams' && (
              <select
                value={formDeptId}
                onChange={(e) => setFormDeptId(e.target.value)}
                className="h-9 px-2.5 rounded border border-border-strong text-body-sm"
              >
                <option value="">No department (cross-department)</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            )}
            {createKind === 'programs' && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-label-sm text-text-secondary mb-1">Start Date</label>
                  <input type="date" value={formStartDate} onChange={(e) => setFormStartDate(e.target.value)} className="w-full h-9 px-2 rounded border border-border-strong text-body-sm" />
                </div>
                <div>
                  <label className="block text-label-sm text-text-secondary mb-1">End Date</label>
                  <input type="date" value={formEndDate} onChange={(e) => setFormEndDate(e.target.value)} className="w-full h-9 px-2 rounded border border-border-strong text-body-sm" />
                </div>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCreateKind(null)} className="h-9 px-3 rounded border border-border-strong">
                Cancel
              </button>
              <button
                type="button"
                disabled={!formName.trim() || createUnitMutation.isPending}
                onClick={() => createUnitMutation.mutate()}
                className="h-9 px-4 rounded bg-primary text-on-primary disabled:opacity-50 font-label text-label-md"
              >
                {createUnitMutation.isPending ? 'Creating...' : 'Create'}
              </button>
            </div>
          </div>
        </div>
      )}

      {removeMemberTarget && (
        <div className="fixed inset-0 z-50 bg-on-background/30 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-3">
            <h2 className="font-headline text-headline-md text-on-surface">Remove member?</h2>
            <p className="font-body text-body-sm text-text-secondary">
              Remove <strong>{removeMemberTarget.name}</strong> from this unit?
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setRemoveMemberTarget(null)} className="h-9 px-3 rounded border border-border-strong">
                Cancel
              </button>
              <button
                type="button"
                disabled={removeMemberMutation.isPending}
                onClick={() => {
                  removeMemberMutation.mutate({
                    kind: removeMemberTarget.kind,
                    id: removeMemberTarget.id,
                    userId: removeMemberTarget.userId,
                  });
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

      {archiveUnitTarget && (
        <div className="fixed inset-0 z-50 bg-on-background/30 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-3">
            <h2 className="font-headline text-headline-md text-on-surface">Archive {archiveUnitTarget.name}?</h2>
            <p className="font-body text-body-sm text-text-secondary">
              Historical assignments and records linked to this unit remain preserved.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setArchiveUnitTarget(null)} className="h-9 px-3 rounded border border-border-strong">
                Cancel
              </button>
              <button
                type="button"
                disabled={archiveUnitMutation.isPending}
                onClick={() => {
                  archiveUnitMutation.mutate({ kind: archiveUnitTarget.kind, id: archiveUnitTarget.id });
                  setArchiveUnitTarget(null);
                }}
                className="h-9 px-4 rounded bg-danger text-on-danger disabled:opacity-50 font-label text-label-md"
              >
                Confirm Archive
              </button>
            </div>
          </div>
        </div>
      )}
      {assignHeadTarget && (
        <div className="fixed inset-0 z-50 bg-on-background/30 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-3">
            <h2 className="font-headline text-headline-md text-on-surface">Assign department head?</h2>
            <p className="font-body text-body-sm text-text-secondary">
              Assign <strong>{assignHeadTarget.candidate.fullName}</strong> as the head of{' '}
              <strong>{assignHeadTarget.deptName}</strong>
              {assignHeadTarget.currentHeadName ? ` (replacing ${assignHeadTarget.currentHeadName})` : ''}?
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={setDepartmentHeadMutation.isPending}
                onClick={() => setAssignHeadTarget(null)}
                className="h-9 px-3 rounded border border-border-strong"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={setDepartmentHeadMutation.isPending}
                onClick={() =>
                  setDepartmentHeadMutation.mutate({
                    deptId: assignHeadTarget.deptId,
                    userId: assignHeadTarget.candidate.id,
                  })
                }
                className="h-9 px-4 rounded bg-primary text-on-primary disabled:opacity-50 font-label text-label-md"
              >
                {setDepartmentHeadMutation.isPending ? 'Assigning...' : 'Confirm Assign'}
              </button>
            </div>
          </div>
        </div>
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
