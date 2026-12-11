'use client';

import { useQuery } from '@tanstack/react-query';
import { Check, Search, Users, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { LoadingState } from '@/components/feedback/States';
import { AvatarCircle } from '@/components/ui/Badges';
import { orgApi } from '@/lib/api/org';
import { projectsApi } from '@/lib/api/projects';
import { queryKeys } from '@/lib/api/queryKeys';
import { rolesApi, usersApi } from '@/lib/api/users';

export type ApiAssignMode = 'ONE' | 'SELECTED' | 'TEAM' | 'GROUP' | 'PROGRAM' | 'ROLE' | 'PROJECT';

export interface AssigneePickerValue {
  mode: ApiAssignMode;
  userId?: string;
  userIds: string[];
  targetId?: string;
  targetLabel?: string;
  includeLateJoiners: boolean;
}

function toInitials(name?: string): string {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function AdvancedAssigneePicker({
  value,
  onChange,
}: {
  value: AssigneePickerValue;
  onChange: (next: AssigneePickerValue) => void;
}) {
  const [search, setSearch] = useState('');

  const usersQuery = useQuery({
    queryKey: queryKeys.users({ pageSize: 100, status: 'ACTIVE' }),
    queryFn: () => usersApi.list({ page: 1, pageSize: 100, status: 'ACTIVE' }),
  });

  const teamsQuery = useQuery({
    queryKey: queryKeys.teams({ pageSize: 100 }),
    queryFn: () => orgApi.listTeams({ page: 1, pageSize: 100 }),
  });

  const groupsQuery = useQuery({
    queryKey: queryKeys.groups({ pageSize: 100 }),
    queryFn: () => orgApi.listGroups({ page: 1, pageSize: 100 }),
  });

  const programsQuery = useQuery({
    queryKey: queryKeys.programs({ pageSize: 100 }),
    queryFn: () => orgApi.listPrograms({ page: 1, pageSize: 100 }),
  });

  const projectsQuery = useQuery({
    queryKey: queryKeys.projects({ pageSize: 100 }),
    queryFn: () => projectsApi.list({ page: 1, pageSize: 100 }),
  });

  const rolesQuery = useQuery({
    queryKey: queryKeys.roles,
    queryFn: () => rolesApi.list(),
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

  const isGroupMode = !['ONE', 'SELECTED'].includes(value.mode);
  const topTab: 'ONE' | 'SELECTED' | 'GROUP' =
    value.mode === 'ONE' ? 'ONE' : value.mode === 'SELECTED' ? 'SELECTED' : 'GROUP';

  const groupKind: Exclude<ApiAssignMode, 'ONE' | 'SELECTED'> = isGroupMode
    ? (value.mode as Exclude<ApiAssignMode, 'ONE' | 'SELECTED'>)
    : 'TEAM';

  const groupOptions = useMemo<Array<{ id: string; label: string; count?: number }>>(() => {
    if (groupKind === 'TEAM') {
      return (teamsQuery.data?.items ?? []).map((t) => ({
        id: t.id!,
        label: t.name ?? 'Team',
        count: typeof t.memberCount === 'number' ? t.memberCount : undefined,
      }));
    }
    if (groupKind === 'GROUP') {
      return (groupsQuery.data?.items ?? []).map((g) => ({
        id: g.id!,
        label: g.name ?? 'Group',
        count: typeof g.memberCount === 'number' ? g.memberCount : undefined,
      }));
    }
    if (groupKind === 'PROGRAM') {
      return (programsQuery.data?.items ?? []).map((p) => ({
        id: p.id!,
        label: p.name ?? 'Program',
        count: typeof p.memberCount === 'number' ? p.memberCount : undefined,
      }));
    }
    if (groupKind === 'PROJECT') {
      return (projectsQuery.data?.items ?? []).map((p) => ({ id: p.id!, label: `${p.key} · ${p.name}` }));
    }
    return (rolesQuery.data?.items ?? []).map((r) => ({ id: r.id!, label: r.name ?? 'Role' }));
  }, [groupKind, teamsQuery.data, groupsQuery.data, programsQuery.data, projectsQuery.data, rolesQuery.data]);

  const toggleUser = (uid: string) => {
    if (value.mode === 'ONE') {
      onChange({
        mode: 'ONE',
        userId: uid,
        userIds: [uid],
        targetId: undefined,
        includeLateJoiners: false,
      });
      return;
    }
    const exists = value.userIds.includes(uid);
    const nextIds = exists ? value.userIds.filter((x) => x !== uid) : [...value.userIds, uid];
    onChange({
      mode: 'SELECTED',
      userId: undefined,
      userIds: nextIds,
      targetId: undefined,
      includeLateJoiners: false,
    });
  };

  return (
    <div className="border border-border rounded-md bg-surface overflow-hidden">
      {/* Mode Segmented Header */}
      <div className="px-4 py-3 bg-surface-subtle border-b border-border flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Assignment mode" className="inline-flex rounded border border-border bg-surface p-1">
          {(
            [
              { id: 'ONE', label: 'One person' },
              { id: 'SELECTED', label: 'Selected people' },
              { id: 'GROUP', label: 'Team / Group' },
            ] as const
          ).map((tab) => {
            const active = topTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  if (tab.id === 'ONE') {
                    const first = value.userIds[0] ?? value.userId;
                    onChange({
                      mode: 'ONE',
                      userId: first,
                      userIds: first ? [first] : [],
                      targetId: undefined,
                      includeLateJoiners: false,
                    });
                  } else if (tab.id === 'SELECTED') {
                    onChange({
                      mode: 'SELECTED',
                      userId: undefined,
                      userIds: value.userIds,
                      targetId: undefined,
                      includeLateJoiners: false,
                    });
                  } else {
                    onChange({
                      mode: 'TEAM',
                      userId: undefined,
                      userIds: [],
                      targetId: value.targetId,
                      targetLabel: value.targetLabel,
                      includeLateJoiners: true,
                    });
                  }
                }}
                className={`px-3 py-1.5 rounded-sm font-label text-label-md transition-colors ${
                  active ? 'bg-primary-tint text-on-primary-tint' : 'text-text-secondary hover:text-on-surface'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <span className="font-label text-label-md text-on-surface tabular-nums">
          {isGroupMode
            ? value.targetLabel
              ? `Target: ${value.targetLabel}`
              : 'No group selected'
            : `Assigned to ${value.userIds.length} of ${users.length}`}
        </span>
      </div>

      {/* Removable Chips for Selected People */}
      {!isGroupMode && value.userIds.length > 0 && (
        <div className="px-4 py-2.5 border-b border-border flex flex-wrap items-center gap-1.5">
          {value.userIds.map((uid) => {
            const u = users.find((x) => x.id === uid);
            return (
              <span
                key={uid}
                className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full bg-primary-tint text-on-primary-tint font-label text-label-sm"
              >
                <span>{u?.fullName ?? uid.slice(0, 8)}</span>
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...value,
                      userId: undefined,
                      userIds: value.userIds.filter((x) => x !== uid),
                    })
                  }
                  aria-label={`Remove ${u?.fullName ?? uid}`}
                  className="rounded-full p-0.5 hover:bg-primary/15"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            );
          })}
        </div>
      )}

      {isGroupMode ? (
        <div className="p-4 flex flex-col gap-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'TEAM', label: 'Team' },
                { id: 'GROUP', label: 'Group' },
                { id: 'PROGRAM', label: 'Program' },
                { id: 'PROJECT', label: 'Project' },
                { id: 'ROLE', label: 'Role' },
              ] as const
            ).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() =>
                  onChange({
                    mode: cat.id,
                    userId: undefined,
                    userIds: [],
                    targetId: undefined,
                    targetLabel: undefined,
                    includeLateJoiners: value.includeLateJoiners,
                  })
                }
                className={`px-2.5 py-1 rounded font-label text-label-sm ${
                  groupKind === cat.id
                    ? 'bg-primary-tint text-on-primary-tint'
                    : 'bg-surface-subtle text-text-secondary hover:text-on-surface'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="border border-border rounded divide-y divide-border max-h-60 overflow-y-auto">
            {groupOptions.length === 0 ? (
              <p className="p-3 text-body-sm text-text-secondary">No items available for this group type.</p>
            ) : (
              groupOptions.map((opt) => {
                const selected = value.targetId === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      onChange({
                        mode: groupKind,
                        userId: undefined,
                        userIds: [],
                        targetId: opt.id,
                        targetLabel: opt.label,
                        includeLateJoiners: value.includeLateJoiners,
                      })
                    }
                    className={`w-full px-3 py-2.5 flex items-center justify-between text-left hover:bg-surface-subtle ${
                      selected ? 'bg-primary-tint/40' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-primary" />
                      <span className="font-title text-title-sm text-on-surface">{opt.label}</span>
                      {opt.count !== undefined && (
                        <span className="font-mono text-label-sm text-text-secondary tabular-nums">
                          ({opt.count} members)
                        </span>
                      )}
                    </div>
                    {selected && <Check className="w-4 h-4 text-primary" />}
                  </button>
                );
              })
            )}
          </div>

          <label className="flex items-center gap-2 pt-1 font-label text-label-md text-on-surface cursor-pointer">
            <input
              type="checkbox"
              checked={value.includeLateJoiners}
              onChange={(e) => onChange({ ...value, includeLateJoiners: e.target.checked })}
              className="w-4 h-4 rounded-sm border-border-strong text-primary"
            />
            <span>Include later joiners automatically (FR-TSK-04)</span>
          </label>
        </div>
      ) : (
        <div className="p-4 flex flex-col gap-3">
          <div className="relative">
            <label htmlFor="assignee-people-search" className="sr-only">
              Search people by name, email, or job title
            </label>
            <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="assignee-people-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search people by name, email, or job title..."
              className="w-full h-9 pl-9 pr-3 rounded border border-border-strong bg-surface text-body-sm"
            />
          </div>

          {value.mode === 'SELECTED' && (
            <div className="flex items-center justify-between text-label-sm">
              <button
                type="button"
                onClick={() =>
                  onChange({
                    mode: 'SELECTED',
                    userId: undefined,
                    userIds: Array.from(new Set([...value.userIds, ...filteredUsers.map((u) => u.id!).filter(Boolean)])),
                    targetId: undefined,
                    includeLateJoiners: false,
                  })
                }
                className="text-primary font-label text-label-md hover:underline"
              >
                Select all in this group ({filteredUsers.length})
              </button>
              <button
                type="button"
                onClick={() =>
                  onChange({
                    mode: 'SELECTED',
                    userId: undefined,
                    userIds: [],
                    targetId: undefined,
                    includeLateJoiners: false,
                  })
                }
                className="text-text-secondary font-label text-label-md hover:text-on-surface"
              >
                Clear selection
              </button>
            </div>
          )}

          {usersQuery.isLoading ? (
            <LoadingState message="Loading people..." />
          ) : (
            <div className="border border-border rounded divide-y divide-border max-h-[260px] overflow-y-auto">
              {filteredUsers.map((u) => {
                if (!u.id) return null;
                const checked = value.userIds.includes(u.id);
                return (
                  <label
                    key={u.id}
                    className="px-3 py-2.5 flex items-center gap-3 hover:bg-surface-subtle cursor-pointer"
                  >
                    <input
                      type={value.mode === 'ONE' ? 'radio' : 'checkbox'}
                      name="wmp-assignee-pick"
                      checked={checked}
                      onChange={() => toggleUser(u.id!)}
                      className="w-4 h-4 border-border-strong text-primary"
                    />
                    <AvatarCircle initials={toInitials(u.fullName)} highlight={checked} size="sm" />
                    <div className="min-w-0">
                      <span className="font-title text-title-sm text-on-surface block truncate">{u.fullName}</span>
                      <span className="font-body text-body-sm text-text-secondary block truncate">
                        {u.jobTitle || 'Team Member'} · {u.email}
                      </span>
                    </div>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
