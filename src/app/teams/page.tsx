'use client';

import { Search } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useCurrentUser } from '@/components/hooks/useCurrentUser';
import { AppShell } from '@/components/layout/AppShell';
import { AvatarCircle, HealthBadge } from '@/components/ui/Badges';
import { useWmpStore } from '@/lib/store/wmpStore';
import { computeProjectHealth } from '@/lib/utils/format';
import { canViewPeopleDirectory } from '@/lib/utils/permissions';

export default function TeamsAndDirectoryPage() {
  const { user } = useCurrentUser();
  const teams = useWmpStore((s) => s.teams);
  const users = useWmpStore((s) => s.users);
  const projects = useWmpStore((s) => s.projects);
  const tasks = useWmpStore((s) => s.tasks);
  const [search, setSearch] = useState('');

  if (!canViewPeopleDirectory(user.role)) {
    return (
      <AppShell breadcrumb={['Teams']}>
        <div className="bg-surface border border-border rounded-md p-8 text-center">
          <h1 className="font-headline text-headline-md text-on-surface">People Directory Restricted (FR-RBAC-07)</h1>
          <p className="font-body text-body-sm text-text-secondary mt-1">
            Guest accounts can view only explicitly shared projects and tasks.
          </p>
        </div>
      </AppShell>
    );
  }

  const directory = users.filter(
    (u) =>
      u.role !== 'GUEST' &&
      (u.fullName.toLowerCase().includes(search.toLowerCase()) ||
        u.jobTitle.toLowerCase().includes(search.toLowerCase()) ||
        u.skills.some((s) => s.name.toLowerCase().includes(search.toLowerCase())))
  );

  return (
    <AppShell breadcrumb={['Teams & Directory']}>
      <div>
        <h1 className="font-headline text-headline-lg text-on-surface">Team Overview &amp; People Directory</h1>
        <p className="font-body text-body-sm text-text-secondary mt-0.5">
          Teams, project health, workload capacity, and searchable people directory (FR-ORG-12, FR-DSH-02).
        </p>
      </div>

      {/* Team Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
        {teams.map((tm) => {
          const lead = users.find((u) => u.id === tm.leadId);
          return (
            <div key={tm.id} className="bg-surface border border-border rounded-md p-4 flex flex-col gap-1.5">
              <div className="font-title text-title-sm text-on-surface">{tm.name}</div>
              <div className="font-body text-body-sm text-text-secondary">Lead: {lead?.fullName}</div>
              <div className="font-mono text-mono-sm text-primary tabular-nums">{tm.memberIds.length} members</div>
            </div>
          );
        })}
      </div>

      {/* Section A — Project Health */}
      <section className="bg-surface border border-border rounded-md overflow-x-auto">
        <div className="px-gutter-md py-3 border-b border-border flex items-center justify-between">
          <h2 className="font-title text-title-sm text-on-surface">Section A — Project Health</h2>
          <Link href="/workload" className="font-label text-label-sm text-primary hover:underline">
            Open Workload View
          </Link>
        </div>
        <table className="w-full min-w-[680px] text-left border-collapse">
          <thead className="bg-surface-subtle border-b border-border">
            <tr>
              <th className="px-4 py-2.5 font-label text-label-sm text-text-secondary uppercase">Project</th>
              <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Manager</th>
              <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Completion</th>
              <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Health</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border text-body-sm">
            {projects.map((p) => {
              const pTasks = tasks.filter((t) => t.projectId === p.id && !t.archived);
              const done = pTasks.filter((t) => t.statusCategory === 'DONE').length;
              const mgr = users.find((u) => u.id === p.ownerId);
              return (
                <tr key={p.id}>
                  <td className="px-4 py-3">
                    <Link href={`/projects/${p.id}`} className="font-title text-title-sm text-primary hover:underline">
                      {p.name}
                    </Link>
                  </td>
                  <td className="px-3 py-3 text-on-surface">{mgr?.fullName}</td>
                  <td className="px-3 py-3 font-mono text-mono-sm tabular-nums">{done} / {pTasks.length}</td>
                  <td className="px-3 py-3"><HealthBadge health={computeProjectHealth(pTasks, p.healthOverride)} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      {/* Searchable People Directory (FR-ORG-12) */}
      <section className="bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-title text-title-md text-on-surface">People Directory ({directory.length})</h2>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, title, skill..."
              className="w-full h-9 pl-9 pr-3 rounded border border-border-strong bg-surface text-body-sm"
            />
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {directory.map((u) => (
            <div key={u.id} className="p-3 rounded border border-border flex items-start gap-3">
              <AvatarCircle initials={u.initials} highlight={u.telegramLinked} />
              <div className="min-w-0">
                <div className="font-title text-title-sm text-on-surface truncate">{u.fullName}</div>
                <div className="font-body text-body-sm text-text-secondary truncate">{u.jobTitle}</div>
                <div className="font-label text-label-sm text-primary mt-1 truncate">
                  {u.skills.map((s) => s.name).join(' · ') || 'Operations'}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </AppShell>
  );
}
