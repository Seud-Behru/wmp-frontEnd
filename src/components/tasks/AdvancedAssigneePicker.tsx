'use client';

import { AlertTriangle, Check, Search, Users, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { AvatarCircle } from '@/components/ui/Badges';
import { useWmpStore } from '@/lib/store/wmpStore';
import type { AssigneeSource, AssignMode } from '@/lib/types/wmp';

interface AdvancedAssigneePickerProps {
  mode: AssignMode;
  selectedUserIds: string[];
  groupRef?: { type: AssigneeSource; id: string; label: string };
  includeLateJoiners: boolean;
  existingHistoryUserIds?: string[]; // FR-TSK-05 warning if removing someone with logs/scores
  onChange: (next: {
    mode: AssignMode;
    userIds: string[];
    groupRef?: { type: AssigneeSource; id: string; label: string };
    includeLateJoiners: boolean;
  }) => void;
}

export function AdvancedAssigneePicker({
  mode,
  selectedUserIds,
  groupRef,
  includeLateJoiners,
  existingHistoryUserIds = [],
  onChange,
}: AdvancedAssigneePickerProps) {
  const users = useWmpStore((s) => s.users);
  const teams = useWmpStore((s) => s.teams);
  const groups = useWmpStore((s) => s.groups);
  const departments = useWmpStore((s) => s.departments);
  const programs = useWmpStore((s) => s.programs);
  const projects = useWmpStore((s) => s.projects);

  const activeUsers = useMemo(() => users.filter((u) => u.status === 'ACTIVE' && u.role !== 'GUEST' && u.role !== 'VIEWER'), [users]);

  const [search, setSearch] = useState('');
  const [teamFilter, setTeamFilter] = useState('ALL');
  const [skillFilter, setSkillFilter] = useState('ALL');
  const [workloadFilter, setWorkloadFilter] = useState('ALL');
  const [groupCategory, setGroupCategory] = useState<AssigneeSource>(groupRef?.type ?? 'TEAM');

  const allSkills = useMemo(() => {
    const s = new Set<string>();
    activeUsers.forEach((u) => u.skills.forEach((sk) => s.add(sk.name)));
    return Array.from(s);
  }, [activeUsers]);

  const filteredUsers = useMemo(() => {
    return activeUsers.filter((u) => {
      if (
        search &&
        !u.fullName.toLowerCase().includes(search.toLowerCase()) &&
        !u.jobTitle.toLowerCase().includes(search.toLowerCase()) &&
        !u.skills.some((sk) => sk.name.toLowerCase().includes(search.toLowerCase()))
      ) {
        return false;
      }
      if (teamFilter !== 'ALL' && !u.teamIds.includes(teamFilter)) return false;
      if (skillFilter !== 'ALL' && !u.skills.some((sk) => sk.name === skillFilter)) return false;
      const pct = u.weeklyCapacityHours > 0 ? u.assignedHoursThisWeek / u.weeklyCapacityHours : 0;
      if (workloadFilter === 'LIGHT' && pct >= 0.65) return false;
      if (workloadFilter === 'MODERATE' && (pct < 0.65 || pct > 0.9)) return false;
      if (workloadFilter === 'HEAVY' && pct <= 0.9) return false;
      return true;
    });
  }, [activeUsers, search, teamFilter, skillFilter, workloadFilter]);

  const removedWithHistory = existingHistoryUserIds.filter((id) => !selectedUserIds.includes(id));

  const toggleUser = (userId: string) => {
    if (mode === 'ONE') {
      onChange({ mode: 'ONE', userIds: [userId], groupRef: undefined, includeLateJoiners: false });
      return;
    }
    const exists = selectedUserIds.includes(userId);
    const nextIds = exists ? selectedUserIds.filter((id) => id !== userId) : [...selectedUserIds, userId];
    onChange({ mode: 'SELECTED', userIds: nextIds, groupRef: undefined, includeLateJoiners });
  };

  const selectGroupEntity = (type: AssigneeSource, id: string, label: string, memberIds: string[]) => {
    const validIds = memberIds.filter((uid) => activeUsers.some((u) => u.id === uid));
    onChange({
      mode: 'GROUP',
      userIds: validIds,
      groupRef: { type, id, label },
      includeLateJoiners,
    });
  };

  const groupEntities = useMemo(() => {
    if (groupCategory === 'TEAM') {
      return teams.map((t) => ({ id: t.id, label: t.name, memberIds: t.memberIds }));
    }
    if (groupCategory === 'GROUP') {
      return groups.map((g) => ({ id: g.id, label: g.name, memberIds: g.memberIds }));
    }
    if (groupCategory === 'DEPARTMENT') {
      return departments.map((d) => ({
        id: d.id,
        label: d.name,
        memberIds: activeUsers.filter((u) => u.departmentId === d.id).map((u) => u.id),
      }));
    }
    if (groupCategory === 'PROGRAM') {
      return programs.map((p) => ({ id: p.id, label: p.name, memberIds: p.memberIds }));
    }
    if (groupCategory === 'PROJECT') {
      return projects.map((p) => ({
        id: p.id,
        label: `${p.key} · ${p.name}`,
        memberIds: p.members.map((m) => m.userId),
      }));
    }
    return [
      { id: 'MEMBER', label: 'Role: All Members', memberIds: activeUsers.filter((u) => u.role === 'MEMBER').map((u) => u.id) },
      { id: 'TEAM_LEAD', label: 'Role: All Team Leads', memberIds: activeUsers.filter((u) => u.role === 'TEAM_LEAD').map((u) => u.id) },
    ];
  }, [groupCategory, teams, groups, departments, programs, projects, activeUsers]);

  return (
    <div className="border border-border rounded-md bg-surface overflow-hidden">
      {/* Mode Segmented Bar */}
      <div className="px-4 py-3 bg-surface-subtle border-b border-border flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Assignment mode" className="inline-flex rounded border border-border bg-surface p-1">
          {(
            [
              { id: 'ONE', label: 'One person' },
              { id: 'SELECTED', label: 'Selected people' },
              { id: 'GROUP', label: 'A group' },
            ] as const
          ).map((tab) => {
            const active = mode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  if (tab.id === 'ONE') {
                    onChange({
                      mode: 'ONE',
                      userIds: selectedUserIds.slice(0, 1),
                      groupRef: undefined,
                      includeLateJoiners: false,
                    });
                  } else if (tab.id === 'SELECTED') {
                    onChange({
                      mode: 'SELECTED',
                      userIds: selectedUserIds,
                      groupRef: undefined,
                      includeLateJoiners,
                    });
                  } else {
                    onChange({
                      mode: 'GROUP',
                      userIds: selectedUserIds,
                      groupRef,
                      includeLateJoiners: true,
                    });
                  }
                }}
                className={`px-3 py-1.5 rounded-sm font-label text-label-md transition-colors duration-state-change ${
                  active ? 'bg-primary-tint text-on-primary-tint' : 'text-text-secondary hover:text-on-surface'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <span className="font-label text-label-md text-on-surface tabular-nums">
          Assigned to {selectedUserIds.length} of {activeUsers.length}
        </span>
      </div>

      {/* Selected Chips */}
      {selectedUserIds.length > 0 && (
        <div className="px-4 py-2.5 border-b border-border flex flex-wrap items-center gap-1.5">
          {selectedUserIds.map((uid) => {
            const u = users.find((x) => x.id === uid);
            if (!u) return null;
            return (
              <span
                key={uid}
                className="inline-flex items-center gap-1.5 pl-2 pr-1.5 py-1 rounded-full bg-primary-tint text-on-primary-tint font-label text-label-sm"
              >
                <span>{u.fullName}</span>
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      mode,
                      userIds: selectedUserIds.filter((x) => x !== uid),
                      groupRef,
                      includeLateJoiners,
                    })
                  }
                  aria-label={`Remove ${u.fullName}`}
                  className="rounded-full p-0.5 hover:bg-primary/15"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            );
          })}
        </div>
      )}

      {/* Removal history warning (FR-TSK-05) */}
      {removedWithHistory.length > 0 && (
        <div className="px-4 py-2 bg-warning-tint border-b border-warning text-on-warning-tint font-label text-label-sm flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            Removing {removedWithHistory.length} assignee(s) with existing work logs or evaluations will mark their assignment as{' '}
            <strong>Withdrawn</strong> and preserve history.
          </span>
        </div>
      )}

      {mode === 'GROUP' ? (
        <div className="p-4 flex flex-col gap-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'TEAM', label: 'Team' },
                { id: 'PROJECT', label: 'Project' },
                { id: 'DEPARTMENT', label: 'Department' },
                { id: 'GROUP', label: 'Group' },
                { id: 'PROGRAM', label: 'Program' },
                { id: 'ROLE', label: 'Role' },
              ] as const
            ).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setGroupCategory(cat.id)}
                className={`px-2.5 py-1 rounded font-label text-label-sm ${
                  groupCategory === cat.id
                    ? 'bg-primary-tint text-on-primary-tint'
                    : 'bg-surface-subtle text-text-secondary hover:text-on-surface'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="border border-border rounded divide-y divide-border">
            {groupEntities.map((ent) => {
              const isSelected = groupRef?.id === ent.id && groupRef?.type === groupCategory;
              return (
                <button
                  key={ent.id}
                  type="button"
                  onClick={() => selectGroupEntity(groupCategory, ent.id, ent.label, ent.memberIds)}
                  className={`w-full px-3 py-2.5 flex items-center justify-between text-left hover:bg-surface-subtle ${
                    isSelected ? 'bg-primary-tint/50' : ''
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Users className="w-4 h-4 text-primary" />
                    <div>
                      <div className="font-title text-title-sm text-on-surface">{ent.label}</div>
                      <div className="font-body text-body-sm text-text-secondary tabular-nums">
                        Resolves to {ent.memberIds.length} individual assignee record(s) (BR-03)
                      </div>
                    </div>
                  </div>
                  {isSelected && <Check className="w-4 h-4 text-primary" />}
                </button>
              );
            })}
          </div>

          <label className="flex items-center gap-2 pt-1 font-label text-label-md text-on-surface cursor-pointer">
            <input
              type="checkbox"
              checked={includeLateJoiners}
              onChange={(e) =>
                onChange({
                  mode,
                  userIds: selectedUserIds,
                  groupRef,
                  includeLateJoiners: e.target.checked,
                })
              }
              className="w-4 h-4 rounded-sm border-border-strong text-primary"
            />
            <span>Include later joiners automatically (FR-TSK-04, default on)</span>
          </label>
        </div>
      ) : (
        <div className="p-4 flex flex-col gap-3">
          {/* Search & Filters */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name, role, or skill..."
                className="w-full h-9 pl-9 pr-3 rounded border border-border-strong bg-surface text-body-sm"
              />
            </div>
            <select
              aria-label="Filter by team"
              value={teamFilter}
              onChange={(e) => setTeamFilter(e.target.value)}
              className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
            >
              <option value="ALL">All teams</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by skill"
              value={skillFilter}
              onChange={(e) => setSkillFilter(e.target.value)}
              className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
            >
              <option value="ALL">All skills</option>
              {allSkills.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by workload"
              value={workloadFilter}
              onChange={(e) => setWorkloadFilter(e.target.value)}
              className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
            >
              <option value="ALL">Any workload</option>
              <option value="LIGHT">Light (&lt;65%)</option>
              <option value="MODERATE">Moderate (65–90%)</option>
              <option value="HEAVY">Overloaded (&gt;90%)</option>
            </select>
          </div>

          {mode === 'SELECTED' && (
            <div className="flex items-center justify-between text-label-sm">
              <button
                type="button"
                onClick={() =>
                  onChange({
                    mode: 'SELECTED',
                    userIds: Array.from(new Set([...selectedUserIds, ...filteredUsers.map((u) => u.id)])),
                    groupRef: undefined,
                    includeLateJoiners,
                  })
                }
                className="text-primary font-label text-label-md hover:underline"
              >
                Select all in this group ({filteredUsers.length})
              </button>
              <button
                type="button"
                onClick={() => onChange({ mode: 'SELECTED', userIds: [], groupRef: undefined, includeLateJoiners })}
                className="text-text-secondary font-label text-label-md hover:text-on-surface"
              >
                Clear selection
              </button>
            </div>
          )}

          <div className="border border-border rounded divide-y divide-border max-h-[280px] overflow-y-auto">
            {filteredUsers.map((u) => {
              const checked = selectedUserIds.includes(u.id);
              const pct = u.weeklyCapacityHours > 0 ? Math.min(100, Math.round((u.assignedHoursThisWeek / u.weeklyCapacityHours) * 100)) : 0;
              const barColor = pct >= 100 ? 'bg-danger' : pct >= 80 ? 'bg-warning' : 'bg-success';
              return (
                <label
                  key={u.id}
                  className="px-3 py-2.5 flex items-center justify-between gap-3 hover:bg-surface-subtle cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <input
                      type={mode === 'ONE' ? 'radio' : 'checkbox'}
                      name="wmp-assignee-pick"
                      checked={checked}
                      onChange={() => toggleUser(u.id)}
                      className="w-4 h-4 border-border-strong text-primary"
                    />
                    <AvatarCircle initials={u.initials} highlight={checked} />
                    <div className="min-w-0">
                      <span className="font-title text-title-sm text-on-surface block truncate">{u.fullName}</span>
                      <span className="font-body text-body-sm text-text-secondary block truncate">
                        {u.jobTitle} · {u.skills.map((s) => s.name).join(', ') || 'General'}
                      </span>
                    </div>
                  </div>

                  <div className="w-32 shrink-0 text-right">
                    <span className="font-label text-label-sm text-text-secondary tabular-nums block">
                      {u.assignedHoursThisWeek} of {u.weeklyCapacityHours}h
                    </span>
                    <div className="w-full h-1.5 bg-surface-subtle rounded-full mt-1 overflow-hidden">
                      <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                </label>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
