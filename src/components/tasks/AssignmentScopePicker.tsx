'use client';

import { useQuery } from '@tanstack/react-query';
import { Building2, Check, Search, Users } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { LoadingState } from '@/components/feedback/States';
import { AvatarCircle } from '@/components/ui/Badges';
import { orgApi } from '@/lib/api/org';
import { queryKeys } from '@/lib/api/queryKeys';
import { usersApi } from '@/lib/api/users';
import {
  toAssignTaskInput,
  type AssignSelectionLike,
  type AssignTaskInput,
} from '@/lib/api/tasks';

export type AssignmentScope = 'INDIVIDUAL' | 'TEAM' | 'DEPARTMENT';

export interface AssignmentScopeValue {
  scope: AssignmentScope;
  userIds: string[];
  targetId?: string;
  targetLabel?: string;
}

const SCOPE_OPTIONS: Array<{ id: AssignmentScope; label: string }> = [
  { id: 'INDIVIDUAL', label: 'Individual' },
  { id: 'TEAM', label: 'Team' },
  { id: 'DEPARTMENT', label: 'Department' },
];

function toInitials(name?: string | null): string {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function emptyAssignmentScopeValue(): AssignmentScopeValue {
  return { scope: 'INDIVIDUAL', userIds: [] };
}

export function isAssignmentScopeValid(value: AssignmentScopeValue): boolean {
  if (value.scope === 'INDIVIDUAL') return value.userIds.length > 0;
  return Boolean(value.targetId);
}

export function toAssignPayloadFromScope(
  value: AssignmentScopeValue,
  departmentMemberIds?: string[]
): AssignTaskInput | null {
  if (value.scope === 'INDIVIDUAL') {
    if (value.userIds.length === 0) return null;
    if (value.userIds.length === 1) {
      return toAssignTaskInput({
        mode: 'ONE',
        userId: value.userIds[0],
        userIds: value.userIds,
        includeLateJoiners: false,
      });
    }
    return toAssignTaskInput({
      mode: 'SELECTED',
      userIds: value.userIds,
      includeLateJoiners: false,
    });
  }
  if (value.scope === 'TEAM') {
    if (!value.targetId) return null;
    return toAssignTaskInput({
      mode: 'TEAM',
      userIds: [],
      targetId: value.targetId,
      includeLateJoiners: true,
    } satisfies AssignSelectionLike);
  }
  const ids = departmentMemberIds ?? [];
  if (ids.length === 0) return null;
  if (ids.length === 1) {
    return toAssignTaskInput({
      mode: 'ONE',
      userId: ids[0],
      userIds: ids,
      includeLateJoiners: false,
    });
  }
  return toAssignTaskInput({
    mode: 'SELECTED',
    userIds: ids,
    includeLateJoiners: false,
  });
}

export function AssignmentScopePicker({
  value,
  onChange,
  error,
  onClearError,
}: {
  value: AssignmentScopeValue;
  onChange: (next: AssignmentScopeValue) => void;
  error?: string | null;
  onClearError?: () => void;
}) {
  const groupId = useId();
  const pickerRef = useRef<HTMLDivElement>(null);
  const [userSearch, setUserSearch] = useState('');

  const setScope = useCallback(
    (scope: AssignmentScope) => {
      onClearError?.();
      onChange({ scope, userIds: [], targetId: undefined, targetLabel: undefined });
      setUserSearch('');
    },
    [onChange, onClearError]
  );

  const onRadiogroupKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const idx = SCOPE_OPTIONS.findIndex((o) => o.id === value.scope);
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      setScope(SCOPE_OPTIONS[(idx + 1) % SCOPE_OPTIONS.length].id);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      setScope(SCOPE_OPTIONS[(idx - 1 + SCOPE_OPTIONS.length) % SCOPE_OPTIONS.length].id);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setScope(SCOPE_OPTIONS[0].id);
    } else if (e.key === 'End') {
      e.preventDefault();
      setScope(SCOPE_OPTIONS[SCOPE_OPTIONS.length - 1].id);
    }
  };

  useEffect(() => {
    if (error && pickerRef.current) {
      pickerRef.current.focus({ preventScroll: false });
    }
  }, [error]);

  const usersQuery = useQuery({
    queryKey: queryKeys.users({ pageSize: 100, status: 'ACTIVE' }),
    queryFn: () => usersApi.list({ page: 1, pageSize: 100, status: 'ACTIVE' }),
    enabled: value.scope === 'INDIVIDUAL',
  });

  const teamsQuery = useQuery({
    queryKey: queryKeys.teams({ pageSize: 100 }),
    queryFn: () => orgApi.listTeams({ page: 1, pageSize: 100 }),
    enabled: value.scope === 'TEAM',
  });

  const departmentsQuery = useQuery({
    queryKey: queryKeys.departments({ pageSize: 100 }),
    queryFn: () => orgApi.listDepartments({ page: 1, pageSize: 100 }),
    enabled: value.scope === 'DEPARTMENT',
  });

  const deptMembersQuery = useQuery({
    queryKey: queryKeys.unitMembers('departments', value.targetId ?? 'none'),
    queryFn: () => orgApi.listUnitMembers('departments', value.targetId!),
    enabled: value.scope === 'DEPARTMENT' && Boolean(value.targetId),
  });

  const users = useMemo(() => usersQuery.data?.items ?? [], [usersQuery.data]);
  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        (u.fullName ?? '').toLowerCase().includes(q) ||
        (u.email ?? '').toLowerCase().includes(q) ||
        (u.jobTitle ?? '').toLowerCase().includes(q)
    );
  }, [users, userSearch]);

  const toggleUser = (uid: string) => {
    onClearError?.();
    const exists = value.userIds.includes(uid);
    const nextIds = exists ? value.userIds.filter((x) => x !== uid) : [...value.userIds, uid];
    onChange({ scope: 'INDIVIDUAL', userIds: nextIds });
  };

  const deptMemberCount = deptMembersQuery.data?.items?.length ?? 0;
  const deptMemberIds =
    deptMembersQuery.data?.items?.map((m) => m.userId!).filter(Boolean) ?? [];

  return (
    <div
      ref={pickerRef}
      tabIndex={-1}
      className="border border-border rounded-md bg-surface overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
    >
      <div className="px-4 py-3 bg-surface-subtle border-b border-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <p id={`${groupId}-label`} className="font-label text-label-md text-on-surface mb-1.5">
            Assign to <span className="text-danger">*</span>
          </p>
          <div
            role="radiogroup"
            aria-labelledby={`${groupId}-label`}
            aria-required="true"
            onKeyDown={onRadiogroupKeyDown}
            className="inline-flex rounded border border-border bg-surface p-1"
          >
            {SCOPE_OPTIONS.map((opt) => {
              const active = value.scope === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  tabIndex={active ? 0 : -1}
                  onClick={() => setScope(opt.id)}
                  className={`px-3 py-1.5 rounded-sm font-label text-label-md transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary ${
                    active
                      ? 'bg-primary-tint text-on-primary-tint'
                      : 'text-text-secondary hover:text-on-surface'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
        <p className="font-label text-label-sm text-text-secondary min-h-[1.25rem]" aria-live="polite">
          {value.scope === 'INDIVIDUAL' &&
            (value.userIds.length > 0
              ? `${value.userIds.length} person${value.userIds.length === 1 ? '' : 's'} selected`
              : 'Select at least one person')}
          {value.scope === 'TEAM' &&
            (value.targetLabel ? `Team: ${value.targetLabel}` : 'Select a team')}
          {value.scope === 'DEPARTMENT' &&
            (value.targetLabel
              ? deptMembersQuery.isLoading
                ? `Department: ${value.targetLabel} · loading members…`
                : `Department: ${value.targetLabel} · ${deptMemberCount} member${deptMemberCount === 1 ? '' : 's'} will be assigned`
              : 'Select a department')}
        </p>
      </div>

      <div className="p-4 min-h-[220px]">
        {value.scope === 'INDIVIDUAL' && (
          <div className="flex flex-col gap-3">
            <div className="relative">
              <label htmlFor={`${groupId}-user-search`} className="sr-only">
                Search people
              </label>
              <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id={`${groupId}-user-search`}
                type="search"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search people by name or email…"
                className="w-full h-9 pl-9 pr-3 rounded border border-border-strong bg-surface text-body-sm"
              />
            </div>
            {usersQuery.isLoading ? (
              <LoadingState message="Loading people…" />
            ) : usersQuery.isError ? (
              <p role="alert" className="text-body-sm text-danger">
                Could not load people. Try again later.
              </p>
            ) : filteredUsers.length === 0 ? (
              <p className="text-body-sm text-text-secondary">No people found.</p>
            ) : (
              <div
                role="group"
                aria-label="People"
                className="border border-border rounded divide-y divide-border max-h-[240px] overflow-y-auto"
              >
                {filteredUsers.map((u) => {
                  if (!u.id) return null;
                  const checked = value.userIds.includes(u.id);
                  return (
                    <label
                      key={u.id}
                      className="px-3 py-2.5 flex items-center gap-3 hover:bg-surface-subtle cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleUser(u.id!)}
                        className="w-4 h-4 border-border-strong text-primary"
                      />
                      <AvatarCircle initials={toInitials(u.fullName)} highlight={checked} size="sm" />
                      <div className="min-w-0">
                        <span className="font-title text-title-sm text-on-surface block truncate">
                          {u.fullName}
                        </span>
                        <span className="font-body text-body-sm text-text-secondary block truncate">
                          {u.jobTitle || 'Member'} · {u.email}
                        </span>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {value.scope === 'TEAM' && (
          <div className="flex flex-col gap-2">
            {teamsQuery.isLoading ? (
              <LoadingState message="Loading teams…" />
            ) : teamsQuery.isError ? (
              <p role="alert" className="text-body-sm text-danger">
                Could not load teams.
              </p>
            ) : (teamsQuery.data?.items ?? []).length === 0 ? (
              <p className="text-body-sm text-text-secondary">No teams yet.</p>
            ) : (
              <div
                role="listbox"
                aria-label="Teams"
                className="border border-border rounded divide-y divide-border max-h-[240px] overflow-y-auto"
              >
                {(teamsQuery.data?.items ?? []).map((t) => {
                  if (!t.id) return null;
                  const selected = value.targetId === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => {
                        onClearError?.();
                        onChange({
                          scope: 'TEAM',
                          userIds: [],
                          targetId: t.id,
                          targetLabel: t.name ?? 'Team',
                        });
                      }}
                      className={`w-full px-3 py-2.5 flex items-center justify-between text-left hover:bg-surface-subtle ${
                        selected ? 'bg-primary-tint/40' : ''
                      }`}
                    >
                      <span className="inline-flex items-center gap-2">
                        <Users className="w-4 h-4 text-primary shrink-0" />
                        <span className="font-title text-title-sm text-on-surface">{t.name}</span>
                        {typeof t.memberCount === 'number' && (
                          <span className="font-mono text-label-sm text-text-secondary tabular-nums">
                            ({t.memberCount})
                          </span>
                        )}
                      </span>
                      {selected && <Check className="w-4 h-4 text-primary" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {value.scope === 'DEPARTMENT' && (
          <div className="flex flex-col gap-3">
            {departmentsQuery.isLoading ? (
              <LoadingState message="Loading departments…" />
            ) : departmentsQuery.isError ? (
              <p role="alert" className="text-body-sm text-danger">
                Could not load departments.
              </p>
            ) : (departmentsQuery.data?.items ?? []).length === 0 ? (
              <p className="text-body-sm text-text-secondary">No departments yet.</p>
            ) : (
              <div
                role="listbox"
                aria-label="Departments"
                className="border border-border rounded divide-y divide-border max-h-[200px] overflow-y-auto"
              >
                {(departmentsQuery.data?.items ?? []).map((d) => {
                  if (!d.id) return null;
                  const selected = value.targetId === d.id;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => {
                        onClearError?.();
                        onChange({
                          scope: 'DEPARTMENT',
                          userIds: [],
                          targetId: d.id,
                          targetLabel: d.name ?? 'Department',
                        });
                      }}
                      className={`w-full px-3 py-2.5 flex items-center justify-between text-left hover:bg-surface-subtle ${
                        selected ? 'bg-primary-tint/40' : ''
                      }`}
                    >
                      <span className="inline-flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-primary shrink-0" />
                        <span className="font-title text-title-sm text-on-surface">{d.name}</span>
                        {typeof d.memberCount === 'number' && (
                          <span className="font-mono text-label-sm text-text-secondary tabular-nums">
                            ({d.memberCount})
                          </span>
                        )}
                      </span>
                      {selected && <Check className="w-4 h-4 text-primary" />}
                    </button>
                  );
                })}
              </div>
            )}

            {value.targetId && (
              <div
                className="rounded border border-border bg-surface-subtle px-3 py-2 font-label text-label-sm text-text-secondary"
                aria-live="polite"
              >
                {deptMembersQuery.isLoading && 'Loading department members…'}
                {deptMembersQuery.isError && (
                  <span className="text-danger">Could not load department members.</span>
                )}
                {!deptMembersQuery.isLoading && !deptMembersQuery.isError && (
                  <span>
                    {deptMemberCount === 0
                      ? 'This department has no members to assign.'
                      : `${deptMemberCount} member${deptMemberCount === 1 ? '' : 's'} will be assigned`}
                    {deptMemberIds.length > 0 && (
                      <span className="mt-1.5 flex flex-wrap gap-1">
                        {(deptMembersQuery.data?.items ?? []).slice(0, 12).map((m) => (
                          <span
                            key={m.userId}
                            className="inline-flex px-2 py-0.5 rounded-full bg-primary-tint text-on-primary-tint font-label text-label-sm"
                          >
                            {m.fullName ?? m.email ?? m.userId?.slice(0, 8)}
                          </span>
                        ))}
                        {deptMemberCount > 12 && (
                          <span className="text-text-muted">+{deptMemberCount - 12} more</span>
                        )}
                      </span>
                    )}
                  </span>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {error && (
        <p role="alert" className="px-4 pb-3 text-label-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
