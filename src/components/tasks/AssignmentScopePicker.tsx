'use client';

import { useQuery } from '@tanstack/react-query';
import { AlertCircle, Building2, Check, RefreshCw, Search, Users, X } from 'lucide-react';
import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MutableRefObject,
} from 'react';
import { LoadingState } from '@/components/feedback/States';
import { AvatarCircle } from '@/components/ui/Badges';
import { ApiClientError } from '@/lib/api/client';
import { orgApi } from '@/lib/api/org';
import { queryKeys } from '@/lib/api/queryKeys';
import type { AssignTaskInput } from '@/lib/api/tasks';
import { usersApi } from '@/lib/api/users';

export type AssignmentScope = 'INDIVIDUAL' | 'TEAM' | 'DEPARTMENT';

export interface ResolvedMember {
  userId: string;
  fullName?: string;
  email?: string;
}

export interface AssignmentScopeValue {
  scope: AssignmentScope;
  userIds: string[];
  teamId?: string;
  departmentId?: string;
  resolvedMembers?: ResolvedMember[];
  membersLoading?: boolean;
  membersError?: boolean;
  includeLateJoiners?: boolean;
}

export interface AssignmentScopePickerHandle {
  focus: () => void;
}

export interface AssignmentScopePickerProps {
  value: AssignmentScopeValue;
  onChange: (next: AssignmentScopeValue) => void;
  error?: string;
  onClearError?: () => void;
  allowMultipleUsers?: boolean;
  resolveDepartmentMembers?: boolean;
  showLateJoinersOption?: boolean;
  label?: string;
}

const SCOPE_OPTIONS: ReadonlyArray<{ id: AssignmentScope; label: string }> = [
  { id: 'INDIVIDUAL', label: 'Individual' },
  { id: 'TEAM', label: 'Team' },
  { id: 'DEPARTMENT', label: 'Department' },
];

export function createDefaultAssignmentScopeValue(): AssignmentScopeValue {
  return {
    scope: 'INDIVIDUAL',
    userIds: [],
    teamId: undefined,
    departmentId: undefined,
    resolvedMembers: [],
    membersLoading: false,
    membersError: false,
    includeLateJoiners: false,
  };
}

export function getAssignmentScopeError(
  value: AssignmentScopeValue,
  options: { resolveDepartmentMembers?: boolean } = {}
): string | null {
  if (value.scope === 'INDIVIDUAL') {
    return value.userIds.length > 0 ? null : 'Select at least one person.';
  }
  if (value.scope === 'TEAM') {
    return value.teamId ? null : 'Select a team.';
  }
  if (!value.departmentId) {
    return 'Select a department.';
  }
  if (options.resolveDepartmentMembers) {
    if (value.membersLoading) {
      return 'Wait for department members to finish loading.';
    }
    if (value.membersError) {
      return 'Could not load department members. Retry before submitting.';
    }
    if ((value.resolvedMembers?.length ?? 0) === 0) {
      return 'Selected department has no members to assign.';
    }
  }
  return null;
}

export function toTaskAssignInput(value: AssignmentScopeValue): AssignTaskInput {
  if (value.scope === 'INDIVIDUAL') {
    if (value.userIds.length === 1) {
      return {
        mode: 'ONE',
        userId: value.userIds[0],
        includeLateJoiners: false,
      };
    }
    return {
      mode: 'SELECTED',
      userIds: value.userIds,
      includeLateJoiners: false,
    };
  }
  if (value.scope === 'TEAM') {
    return {
      mode: 'TEAM',
      targetId: value.teamId,
      includeLateJoiners: Boolean(value.includeLateJoiners),
    };
  }
  return {
    mode: 'SELECTED',
    userIds: (value.resolvedMembers ?? []).map((m) => m.userId),
    includeLateJoiners: false,
  };
}

function toInitials(name?: string): string {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

interface SubPickerProps {
  uid: string;
  value: AssignmentScopeValue;
  onChange: (next: AssignmentScopeValue) => void;
  onClearError?: () => void;
  primaryFieldRef: MutableRefObject<HTMLElement | null>;
  errorId?: string;
}

function IndividualPicker({
  uid,
  value,
  onChange,
  onClearError,
  primaryFieldRef,
  errorId,
  allowMultipleUsers,
}: SubPickerProps & { allowMultipleUsers: boolean }) {
  const [search, setSearch] = useState('');

  const usersQuery = useQuery({
    queryKey: queryKeys.users({ page: 1, pageSize: 100, status: 'ACTIVE' }),
    queryFn: () => usersApi.list({ page: 1, pageSize: 100, status: 'ACTIVE' }),
    enabled: value.scope === 'INDIVIDUAL',
  });

  const users = useMemo(() => usersQuery.data?.items ?? [], [usersQuery.data]);
  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        (u.fullName ?? '').toLowerCase().includes(q) ||
        (u.email ?? '').toLowerCase().includes(q) ||
        (u.jobTitle ?? '').toLowerCase().includes(q)
    );
  }, [users, search]);

  const toggleUser = (userId: string) => {
    onClearError?.();
    if (!allowMultipleUsers) {
      onChange({
        ...createDefaultAssignmentScopeValue(),
        scope: 'INDIVIDUAL',
        userIds: [userId],
      });
      return;
    }
    const exists = value.userIds.includes(userId);
    const nextIds = exists ? value.userIds.filter((id) => id !== userId) : [...value.userIds, userId];
    onChange({
      ...createDefaultAssignmentScopeValue(),
      scope: 'INDIVIDUAL',
      userIds: nextIds,
    });
  };

  if (usersQuery.isLoading) {
    return (
      <div className="p-4 min-h-[296px] flex flex-col justify-center">
        <LoadingState message="Loading people..." />
      </div>
    );
  }

  if (usersQuery.isError) {
    return (
      <div className="p-4 min-h-[296px] flex flex-col items-center justify-center gap-3 text-center">
        <div
          role="alert"
          className="p-3 rounded-md border border-danger bg-danger-tint text-on-danger-tint font-label text-label-md inline-flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>
            {usersQuery.error instanceof ApiClientError ? usersQuery.error.title : 'Could not load people.'}
          </span>
        </div>
        <button
          ref={(el) => {
            primaryFieldRef.current = el;
          }}
          type="button"
          onClick={() => usersQuery.refetch()}
          className="h-9 px-3 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-md inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Retry
        </button>
      </div>
    );
  }

  if (users.length === 0) {
    return (
      <div className="p-4 min-h-[296px] flex flex-col items-center justify-center text-center">
        <p className="font-title text-title-sm text-on-surface">No people yet</p>
        <p className="font-body text-body-sm text-text-secondary mt-1">
          Add active users in your organization before assigning individuals.
        </p>
      </div>
    );
  }

  return (
    <div className="p-4 min-h-[296px] flex flex-col gap-3">
      <div className="relative">
        <label htmlFor={`${uid}-user-search`} className="sr-only">
          Search people
        </label>
        <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          ref={(el) => {
            primaryFieldRef.current = el;
          }}
          id={`${uid}-user-search`}
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-describedby={errorId}
          placeholder="Search people by name, email, or job title..."
          className="w-full h-9 pl-9 pr-3 rounded border border-border-strong bg-surface text-body-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        />
      </div>

      {allowMultipleUsers && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-label-sm">
          <button
            type="button"
            onClick={() => {
              onClearError?.();
              onChange({
                ...createDefaultAssignmentScopeValue(),
                scope: 'INDIVIDUAL',
                userIds: Array.from(new Set([...value.userIds, ...filteredUsers.map((u) => u.id!).filter(Boolean)])),
              });
            }}
            className="text-primary font-label text-label-md hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
          >
            Select all ({filteredUsers.length})
          </button>
          <button
            type="button"
            onClick={() => {
              onClearError?.();
              onChange({
                ...createDefaultAssignmentScopeValue(),
                scope: 'INDIVIDUAL',
                userIds: [],
              });
            }}
            className="text-text-secondary font-label text-label-md hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
          >
            Clear selection
          </button>
        </div>
      )}

      <div className="border border-border rounded divide-y divide-border h-[180px] overflow-y-auto">
        {filteredUsers.length === 0 ? (
          <p className="p-3 text-body-sm text-text-secondary">No matching people.</p>
        ) : (
          filteredUsers.map((u) => {
            if (!u.id) return null;
            const checked = value.userIds.includes(u.id);
            return (
              <label
                key={u.id}
                className={`px-3 py-2.5 flex items-center gap-3 hover:bg-surface-subtle cursor-pointer ${
                  checked ? 'bg-primary-tint/30' : ''
                }`}
              >
                <input
                  type={allowMultipleUsers ? 'checkbox' : 'radio'}
                  name={`${uid}-individual-user`}
                  checked={checked}
                  onChange={() => toggleUser(u.id!)}
                  className="w-4 h-4 border-border-strong text-primary focus:ring-primary"
                />
                <AvatarCircle initials={toInitials(u.fullName)} highlight={checked} size="sm" />
                <div className="min-w-0 flex-1">
                  <span className="font-title text-title-sm text-on-surface block truncate">{u.fullName}</span>
                  <span className="font-body text-body-sm text-text-secondary block truncate">
                    {u.jobTitle || 'Team Member'} · {u.email}
                  </span>
                </div>
              </label>
            );
          })
        )}
      </div>

      <div className="min-h-[28px] flex flex-wrap items-center gap-1.5">
        {value.userIds.length === 0 ? (
          <span className="font-label text-label-sm text-text-secondary">
            {allowMultipleUsers ? 'Choose one or more people.' : 'Choose one person.'}
          </span>
        ) : (
          value.userIds.map((userId) => {
            const u = users.find((x) => x.id === userId);
            return (
              <span
                key={userId}
                className="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-0.5 rounded-full bg-primary-tint text-on-primary-tint font-label text-label-sm"
              >
                <span>{u?.fullName ?? userId.slice(0, 8)}</span>
                <button
                  type="button"
                  onClick={() => {
                    onClearError?.();
                    onChange({
                      ...createDefaultAssignmentScopeValue(),
                      scope: 'INDIVIDUAL',
                      userIds: value.userIds.filter((id) => id !== userId),
                    });
                  }}
                  aria-label={`Remove ${u?.fullName ?? userId}`}
                  className="rounded-full p-0.5 hover:bg-primary/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            );
          })
        )}
      </div>
    </div>
  );
}

function TeamPicker({
  uid,
  value,
  onChange,
  onClearError,
  primaryFieldRef,
  errorId,
  showLateJoinersOption,
}: SubPickerProps & { showLateJoinersOption: boolean }) {
  const [search, setSearch] = useState('');

  const teamsQuery = useQuery({
    queryKey: queryKeys.teams({ page: 1, pageSize: 100 }),
    queryFn: () => orgApi.listTeams({ page: 1, pageSize: 100 }),
    enabled: value.scope === 'TEAM',
  });

  const teams = useMemo(() => teamsQuery.data?.items ?? [], [teamsQuery.data]);
  const filteredTeams = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return teams;
    return teams.filter(
      (t) => (t.name ?? '').toLowerCase().includes(q) || (t.description ?? '').toLowerCase().includes(q)
    );
  }, [teams, search]);

  if (teamsQuery.isLoading) {
    return (
      <div className="p-4 min-h-[296px] flex flex-col justify-center">
        <LoadingState message="Loading teams..." />
      </div>
    );
  }

  if (teamsQuery.isError) {
    return (
      <div className="p-4 min-h-[296px] flex flex-col items-center justify-center gap-3 text-center">
        <div
          role="alert"
          className="p-3 rounded-md border border-danger bg-danger-tint text-on-danger-tint font-label text-label-md inline-flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>
            {teamsQuery.error instanceof ApiClientError ? teamsQuery.error.title : 'Could not load teams.'}
          </span>
        </div>
        <button
          ref={(el) => {
            primaryFieldRef.current = el;
          }}
          type="button"
          onClick={() => teamsQuery.refetch()}
          className="h-9 px-3 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-md inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Retry
        </button>
      </div>
    );
  }

  if (teams.length === 0) {
    return (
      <div className="p-4 min-h-[296px] flex flex-col items-center justify-center text-center">
        <p className="font-title text-title-sm text-on-surface">No teams yet</p>
        <p className="font-body text-body-sm text-text-secondary mt-1">
          Create a team in organization settings to assign by team.
        </p>
      </div>
    );
  }

  return (
    <div className="p-4 min-h-[296px] flex flex-col gap-3">
      <div className="relative">
        <label htmlFor={`${uid}-team-search`} className="sr-only">
          Search teams
        </label>
        <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          ref={(el) => {
            primaryFieldRef.current = el;
          }}
          id={`${uid}-team-search`}
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-describedby={errorId}
          placeholder="Search teams by name..."
          className="w-full h-9 pl-9 pr-3 rounded border border-border-strong bg-surface text-body-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        />
      </div>

      <div className="border border-border rounded divide-y divide-border h-[180px] overflow-y-auto">
        {filteredTeams.length === 0 ? (
          <p className="p-3 text-body-sm text-text-secondary">No matching teams.</p>
        ) : (
          filteredTeams.map((team) => {
            if (!team.id) return null;
            const selected = value.teamId === team.id;
            return (
              <label
                key={team.id}
                className={`px-3 py-2.5 flex items-center justify-between gap-2 hover:bg-surface-subtle cursor-pointer ${
                  selected ? 'bg-primary-tint/40' : ''
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <input
                    type="radio"
                    name={`${uid}-team-select`}
                    checked={selected}
                    onChange={() => {
                      onClearError?.();
                      onChange({
                        ...createDefaultAssignmentScopeValue(),
                        scope: 'TEAM',
                        teamId: team.id,
                        includeLateJoiners: Boolean(value.includeLateJoiners),
                      });
                    }}
                    className="w-4 h-4 border-border-strong text-primary focus:ring-primary"
                  />
                  <Users className="w-4 h-4 text-primary shrink-0" />
                  <span className="font-title text-title-sm text-on-surface truncate">{team.name}</span>
                  {typeof team.memberCount === 'number' && (
                    <span className="font-mono text-label-sm text-text-secondary tabular-nums shrink-0">
                      ({team.memberCount} {team.memberCount === 1 ? 'member' : 'members'})
                    </span>
                  )}
                </div>
                {selected && <Check className="w-4 h-4 text-primary shrink-0" />}
              </label>
            );
          })
        )}
      </div>

      <div className="min-h-[28px] flex items-center">
        {showLateJoinersOption ? (
          <label className="flex items-center gap-2 font-label text-label-md text-on-surface cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(value.includeLateJoiners)}
              onChange={(e) =>
                onChange({
                  ...value,
                  includeLateJoiners: e.target.checked,
                })
              }
              className="w-4 h-4 rounded-sm border-border-strong text-primary focus:ring-primary"
            />
            <span>Include later joiners automatically</span>
          </label>
        ) : (
          <span className="font-label text-label-sm text-text-secondary">
            Choose one team for this assignment.
          </span>
        )}
      </div>
    </div>
  );
}

function DepartmentPicker({
  uid,
  value,
  onChange,
  onClearError,
  primaryFieldRef,
  errorId,
  resolveDepartmentMembers,
}: SubPickerProps & { resolveDepartmentMembers: boolean }) {
  const [search, setSearch] = useState('');

  const departmentsQuery = useQuery({
    queryKey: queryKeys.departments({ page: 1, pageSize: 100 }),
    queryFn: () => orgApi.listDepartments({ page: 1, pageSize: 100 }),
    enabled: value.scope === 'DEPARTMENT',
  });

  const deptMembersQuery = useQuery({
    queryKey: queryKeys.unitMembers('departments', value.departmentId ?? ''),
    queryFn: () => orgApi.listUnitMembers('departments', value.departmentId!),
    enabled: value.scope === 'DEPARTMENT' && resolveDepartmentMembers && Boolean(value.departmentId),
  });

  const resolved = useMemo<ResolvedMember[]>(() => {
    const items = deptMembersQuery.data?.items ?? [];
    const seen = new Set<string>();
    const out: ResolvedMember[] = [];
    for (const m of items) {
      if (m.userId && !seen.has(m.userId)) {
        seen.add(m.userId);
        out.push({
          userId: m.userId,
          fullName: m.fullName,
          email: m.email,
        });
      }
    }
    return out;
  }, [deptMembersQuery.data]);

  const latestRef = useRef({ value, onChange });
  latestRef.current = { value, onChange };

  useEffect(() => {
    if (!resolveDepartmentMembers || !value.departmentId) return;
    const nextLoading = deptMembersQuery.isPending || deptMembersQuery.isFetching;
    const nextError = deptMembersQuery.isError;
    const nextMembers = deptMembersQuery.isSuccess ? resolved : [];
    const prevIds = (latestRef.current.value.resolvedMembers ?? []).map((m) => m.userId).join(',');
    const nextIds = nextMembers.map((m) => m.userId).join(',');

    if (
      Boolean(latestRef.current.value.membersLoading) === nextLoading &&
      Boolean(latestRef.current.value.membersError) === nextError &&
      prevIds === nextIds
    ) {
      return;
    }

    latestRef.current.onChange({
      ...latestRef.current.value,
      resolvedMembers: nextMembers,
      membersLoading: nextLoading,
      membersError: nextError,
    });
  }, [
    resolveDepartmentMembers,
    value.departmentId,
    deptMembersQuery.isPending,
    deptMembersQuery.isFetching,
    deptMembersQuery.isError,
    deptMembersQuery.isSuccess,
    resolved,
  ]);

  const departments = useMemo(() => departmentsQuery.data?.items ?? [], [departmentsQuery.data]);
  const filteredDepartments = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return departments;
    return departments.filter((d) => (d.name ?? '').toLowerCase().includes(q));
  }, [departments, search]);

  if (departmentsQuery.isLoading) {
    return (
      <div className="p-4 min-h-[296px] flex flex-col justify-center">
        <LoadingState message="Loading departments..." />
      </div>
    );
  }

  if (departmentsQuery.isError) {
    return (
      <div className="p-4 min-h-[296px] flex flex-col items-center justify-center gap-3 text-center">
        <div
          role="alert"
          className="p-3 rounded-md border border-danger bg-danger-tint text-on-danger-tint font-label text-label-md inline-flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>
            {departmentsQuery.error instanceof ApiClientError
              ? departmentsQuery.error.title
              : 'Could not load departments.'}
          </span>
        </div>
        <button
          ref={(el) => {
            primaryFieldRef.current = el;
          }}
          type="button"
          onClick={() => departmentsQuery.refetch()}
          className="h-9 px-3 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-md inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Retry
        </button>
      </div>
    );
  }

  if (departments.length === 0) {
    return (
      <div className="p-4 min-h-[296px] flex flex-col items-center justify-center text-center">
        <p className="font-title text-title-sm text-on-surface">No departments yet</p>
        <p className="font-body text-body-sm text-text-secondary mt-1">
          Create a department in organization settings to assign by department.
        </p>
      </div>
    );
  }

  return (
    <div className="p-4 min-h-[296px] flex flex-col gap-3">
      <div className="relative">
        <label htmlFor={`${uid}-dept-search`} className="sr-only">
          Search departments
        </label>
        <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          ref={(el) => {
            primaryFieldRef.current = el;
          }}
          id={`${uid}-dept-search`}
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-describedby={errorId}
          placeholder="Search departments by name..."
          className="w-full h-9 pl-9 pr-3 rounded border border-border-strong bg-surface text-body-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        />
      </div>

      <div className="border border-border rounded divide-y divide-border h-[180px] overflow-y-auto">
        {filteredDepartments.length === 0 ? (
          <p className="p-3 text-body-sm text-text-secondary">No matching departments.</p>
        ) : (
          filteredDepartments.map((dept) => {
            if (!dept.id) return null;
            const selected = value.departmentId === dept.id;
            return (
              <label
                key={dept.id}
                className={`px-3 py-2.5 flex items-center justify-between gap-2 hover:bg-surface-subtle cursor-pointer ${
                  selected ? 'bg-primary-tint/40' : ''
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <input
                    type="radio"
                    name={`${uid}-dept-select`}
                    checked={selected}
                    onChange={() => {
                      onClearError?.();
                      onChange({
                        ...createDefaultAssignmentScopeValue(),
                        scope: 'DEPARTMENT',
                        departmentId: dept.id,
                        resolvedMembers: [],
                        membersLoading: resolveDepartmentMembers,
                        membersError: false,
                      });
                    }}
                    className="w-4 h-4 border-border-strong text-primary focus:ring-primary"
                  />
                  <Building2 className="w-4 h-4 text-primary shrink-0" />
                  <span className="font-title text-title-sm text-on-surface truncate">{dept.name}</span>
                  {typeof dept.memberCount === 'number' && (
                    <span className="font-mono text-label-sm text-text-secondary tabular-nums shrink-0">
                      ({dept.memberCount} {dept.memberCount === 1 ? 'member' : 'members'})
                    </span>
                  )}
                </div>
                {selected && <Check className="w-4 h-4 text-primary shrink-0" />}
              </label>
            );
          })
        )}
      </div>

      <div className="min-h-[28px]" aria-live="polite">
        {!resolveDepartmentMembers ? (
          <span className="font-label text-label-sm text-text-secondary">
            Choose one department for this assignment.
          </span>
        ) : !value.departmentId ? (
          <span className="font-label text-label-sm text-text-secondary">
            Select a department to resolve its members for task assignment.
          </span>
        ) : deptMembersQuery.isPending || deptMembersQuery.isFetching ? (
          <span className="font-label text-label-sm text-text-secondary">Loading department members...</span>
        ) : deptMembersQuery.isError ? (
          <div className="flex flex-wrap items-center gap-2 text-danger font-label text-label-sm">
            <span>Could not load department members.</span>
            <button
              type="button"
              onClick={() => deptMembersQuery.refetch()}
              className="underline hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
            >
              Retry
            </button>
          </div>
        ) : resolved.length === 0 ? (
          <span className="font-label text-label-sm text-danger">
            No members in this department yet.
          </span>
        ) : (
          <div className="flex flex-col gap-1.5">
            <span className="font-label text-label-sm text-on-surface">
              {resolved.length} {resolved.length === 1 ? 'member' : 'members'} will be assigned
            </span>
            <div className="flex flex-wrap gap-1.5 max-h-16 overflow-y-auto">
              {resolved.map((m) => (
                <span
                  key={m.userId}
                  className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-surface-subtle border border-border font-label text-label-sm text-on-surface"
                >
                  {m.fullName || m.email || m.userId}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export const AssignmentScopePicker = forwardRef<AssignmentScopePickerHandle, AssignmentScopePickerProps>(
  function AssignmentScopePicker(
    {
      value,
      onChange,
      error,
      onClearError,
      allowMultipleUsers = true,
      resolveDepartmentMembers = false,
      showLateJoinersOption = false,
      label = 'Assign to',
    },
    ref
  ) {
    const uid = useId();
    const labelId = `${uid}-label`;
    const errorId = error ? `${uid}-error` : undefined;

    const containerRef = useRef<HTMLDivElement>(null);
    const primaryFieldRef = useRef<HTMLElement | null>(null);
    const radioRefs = useRef<Array<HTMLButtonElement | null>>([]);

    const handleScopeSelect = useCallback(
      (nextScope: AssignmentScope) => {
        if (nextScope === value.scope) return;
        onClearError?.();
        onChange({
          ...createDefaultAssignmentScopeValue(),
          scope: nextScope,
        });
      },
      [onChange, onClearError, value.scope]
    );

    useImperativeHandle(
      ref,
      () => ({
        focus: () => {
          if (typeof containerRef.current?.scrollIntoView === 'function') {
            containerRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          }
          if (primaryFieldRef.current) {
            primaryFieldRef.current.focus();
            return;
          }
          const activeIndex = SCOPE_OPTIONS.findIndex((o) => o.id === value.scope);
          radioRefs.current[Math.max(0, activeIndex)]?.focus();
        },
      }),
      [value.scope]
    );

    const handleRadioKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
      let nextIndex: number | null = null;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        nextIndex = (index + 1) % SCOPE_OPTIONS.length;
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        nextIndex = (index - 1 + SCOPE_OPTIONS.length) % SCOPE_OPTIONS.length;
      } else if (e.key === 'Home') {
        nextIndex = 0;
      } else if (e.key === 'End') {
        nextIndex = SCOPE_OPTIONS.length - 1;
      }
      if (nextIndex === null) return;
      e.preventDefault();
      handleScopeSelect(SCOPE_OPTIONS[nextIndex].id);
      radioRefs.current[nextIndex]?.focus();
    };

    const summaryText = useMemo(() => {
      if (value.scope === 'INDIVIDUAL') {
        if (value.userIds.length === 0) return 'None selected';
        return `${value.userIds.length} ${value.userIds.length === 1 ? 'person' : 'people'} selected`;
      }
      if (value.scope === 'TEAM') {
        return value.teamId ? 'Team selected' : 'No team selected';
      }
      if (!value.departmentId) return 'No department selected';
      if (!resolveDepartmentMembers) return 'Department selected';
      if (value.membersLoading) return 'Loading department members...';
      const count = value.resolvedMembers?.length ?? 0;
      return `${count} ${count === 1 ? 'member' : 'members'} will be assigned`;
    }, [value, resolveDepartmentMembers]);

    return (
      <div ref={containerRef} className="flex flex-col gap-1.5">
        <div
          className={`border rounded-md bg-surface overflow-hidden ${
            error ? 'border-danger' : 'border-border'
          }`}
        >
          <div className="px-4 py-3 bg-surface-subtle border-b border-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
              <span id={labelId} className="font-label text-label-md text-on-surface">
                {label} <span aria-hidden="true" className="text-danger">*</span>
              </span>
              <div
                role="radiogroup"
                aria-labelledby={labelId}
                aria-required="true"
                className="flex flex-col sm:inline-flex sm:flex-row w-full sm:w-auto rounded border border-border-strong bg-surface p-1 gap-1 sm:gap-0"
              >
                {SCOPE_OPTIONS.map((opt, idx) => {
                  const selected = value.scope === opt.id;
                  return (
                    <button
                      key={opt.id}
                      ref={(el) => {
                        radioRefs.current[idx] = el;
                      }}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      tabIndex={selected ? 0 : -1}
                      onClick={() => handleScopeSelect(opt.id)}
                      onKeyDown={(e) => handleRadioKeyDown(e, idx)}
                      className={`px-3 py-1.5 rounded-sm font-label text-label-md text-left sm:text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 ${
                        selected
                          ? 'bg-primary-tint text-on-primary-tint'
                          : 'text-text-secondary hover:text-on-surface hover:bg-surface-subtle'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <span aria-live="polite" className="font-label text-label-md text-on-surface tabular-nums">
              {summaryText}
            </span>
          </div>

          {value.scope === 'INDIVIDUAL' && (
            <IndividualPicker
              uid={uid}
              value={value}
              onChange={onChange}
              onClearError={onClearError}
              primaryFieldRef={primaryFieldRef}
              errorId={errorId}
              allowMultipleUsers={allowMultipleUsers}
            />
          )}

          {value.scope === 'TEAM' && (
            <TeamPicker
              uid={uid}
              value={value}
              onChange={onChange}
              onClearError={onClearError}
              primaryFieldRef={primaryFieldRef}
              errorId={errorId}
              showLateJoinersOption={showLateJoinersOption}
            />
          )}

          {value.scope === 'DEPARTMENT' && (
            <DepartmentPicker
              uid={uid}
              value={value}
              onChange={onChange}
              onClearError={onClearError}
              primaryFieldRef={primaryFieldRef}
              errorId={errorId}
              resolveDepartmentMembers={resolveDepartmentMembers}
            />
          )}
        </div>

        {error && (
          <p id={errorId} role="alert" className="text-label-sm text-danger">
            {error}
          </p>
        )}
      </div>
    );
  }
);
