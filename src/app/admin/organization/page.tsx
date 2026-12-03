'use client';

import { Building2, Layers, Plus, Users } from 'lucide-react';
import { useState } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { useWmpStore } from '@/lib/store/wmpStore';

export default function AdminOrganizationPage() {
  const departments = useWmpStore((s) => s.departments);
  const teams = useWmpStore((s) => s.teams);
  const groups = useWmpStore((s) => s.groups);
  const programs = useWmpStore((s) => s.programs);
  const users = useWmpStore((s) => s.users);
  const addGroupMemberAndSyncTasks = useWmpStore((s) => s.addGroupMemberAndSyncTasks);

  const [selectedId, setSelectedId] = useState('team-erp');
  const [addMemberId, setAddMemberId] = useState('');
  const [syncMsg, setSyncMsg] = useState<string | null>(null);

  const selectedGroup = groups.find((g) => g.id === selectedId);
  const selectedTeam = teams.find((t) => t.id === selectedId);
  const selectedProgram = programs.find((p) => p.id === selectedId);
  const selectedDept = departments.find((d) => d.id === selectedId);

  const memberIds =
    selectedGroup?.memberIds ??
    selectedTeam?.memberIds ??
    selectedProgram?.memberIds ??
    users.filter((u) => u.departmentId === selectedDept?.id).map((u) => u.id);

  const unitName =
    selectedGroup?.name ?? selectedTeam?.name ?? selectedProgram?.name ?? selectedDept?.name ?? 'Organization Unit';

  return (
    <AppShell breadcrumb={['Administration', 'Organization']}>
      <div>
        <h1 className="font-headline text-headline-lg text-on-surface">Organization</h1>
        <p className="font-body text-body-sm text-text-secondary mt-0.5">
          Manage departments, teams, groups, and programs across Simbatech Trading PLC (FR-ORG-01 to FR-ORG-07).
        </p>
      </div>

      {syncMsg && (
        <div role="status" className="p-3 rounded border border-success bg-success-tint text-on-success-tint font-label text-label-md">
          {syncMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <section className="lg:col-span-5 bg-surface border border-border rounded-md p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between pb-2 border-b border-border">
            <span className="font-title text-title-sm text-on-surface">Simbatech Trading PLC</span>
            <span className="font-mono text-mono-sm text-text-secondary">{users.length} users</span>
          </div>

          <div className="flex flex-col gap-1">
            {departments.map((d) => {
              const deptTeams = teams.filter((t) => t.departmentId === d.id);
              return (
                <div key={d.id} className="flex flex-col gap-0.5">
                  <button
                    type="button"
                    onClick={() => setSelectedId(d.id)}
                    className={`w-full px-2.5 py-2 rounded text-left flex items-center justify-between ${
                      selectedId === d.id ? 'bg-primary-tint text-on-primary-tint' : 'hover:bg-surface-subtle'
                    }`}
                  >
                    <span className="flex items-center gap-2 font-label text-label-md">
                      <Building2 className="w-4 h-4 text-primary" /> {d.name}
                    </span>
                  </button>
                  <div className="pl-6 flex flex-col gap-0.5">
                    {deptTeams.map((tm) => (
                      <button
                        key={tm.id}
                        type="button"
                        onClick={() => setSelectedId(tm.id)}
                        className={`w-full px-2.5 py-1.5 rounded text-left flex items-center justify-between text-body-sm ${
                          selectedId === tm.id ? 'bg-primary-tint text-on-primary-tint font-medium' : 'hover:bg-surface-subtle'
                        }`}
                      >
                        <span>{tm.name}</span>
                        <span className="font-mono text-label-sm tabular-nums">{tm.memberIds.length}</span>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-2 border-t border-border">
            <div className="px-2 pb-1 font-label text-label-sm text-text-muted uppercase">Groups (FR-ORG-06)</div>
            {groups.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setSelectedId(g.id)}
                className={`w-full px-2.5 py-1.5 rounded text-left flex items-center justify-between text-body-sm ${
                  selectedId === g.id ? 'bg-primary-tint text-on-primary-tint font-medium' : 'hover:bg-surface-subtle'
                }`}
              >
                <span className="flex items-center gap-1.5"><Users className="w-3.5 h-3.5" /> {g.name}</span>
                <span className="font-mono text-label-sm tabular-nums">{g.memberIds.length}</span>
              </button>
            ))}
          </div>

          <div className="pt-2 border-t border-border">
            <div className="px-2 pb-1 font-label text-label-sm text-text-muted uppercase">Programs (FR-ORG-07)</div>
            {programs.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedId(p.id)}
                className={`w-full px-2.5 py-1.5 rounded text-left flex items-center justify-between text-body-sm ${
                  selectedId === p.id ? 'bg-primary-tint text-on-primary-tint font-medium' : 'hover:bg-surface-subtle'
                }`}
              >
                <span className="flex items-center gap-1.5 truncate"><Layers className="w-3.5 h-3.5 shrink-0" /> {p.name}</span>
                <span className="font-mono text-label-sm tabular-nums">{p.memberIds.length}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="lg:col-span-7 bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-4">
          <div className="border-b border-border pb-3">
            <h2 className="font-headline text-headline-md text-on-surface">{unitName}</h2>
            <span className="font-label text-label-sm text-text-secondary">
              {memberIds.length} member(s) in unit
            </span>
          </div>

          {selectedGroup && (
            <div className="p-3 rounded border border-border bg-surface-subtle flex flex-wrap items-center gap-2">
              <select
                value={addMemberId}
                onChange={(e) => setAddMemberId(e.target.value)}
                className="flex-1 h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
              >
                <option value="">Add member to {selectedGroup.name} (syncs late-joiner tasks per AT-03)...</option>
                {users
                  .filter((u) => !selectedGroup.memberIds.includes(u.id) && u.role !== 'GUEST')
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.fullName}
                    </option>
                  ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  if (!addMemberId) return;
                  addGroupMemberAndSyncTasks(selectedGroup.id, addMemberId);
                  setSyncMsg('Member added to group and automatically assigned to tasks with "Include later joiners" enabled (AT-03).');
                  setAddMemberId('');
                }}
                className="h-9 px-3 rounded bg-primary text-on-primary font-label text-label-sm inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add &amp; Sync
              </button>
            </div>
          )}

          <div className="divide-y divide-border">
            {memberIds.map((uid) => {
              const u = users.find((x) => x.id === uid);
              if (!u) return null;
              return (
                <div key={uid} className="py-2.5 flex items-center justify-between">
                  <div>
                    <div className="font-title text-title-sm text-on-surface">{u.fullName}</div>
                    <div className="font-body text-body-sm text-text-secondary">{u.jobTitle} · {u.email}</div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-surface-subtle font-label text-label-sm">{u.role}</span>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
