'use client';

import { Layers, Search } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useCurrentUser } from '@/components/hooks/useCurrentUser';
import { AppShell } from '@/components/layout/AppShell';
import { useWmpStore } from '@/lib/store/wmpStore';
import { formatWmpDate } from '@/lib/utils/format';

export default function ProgramsDirectoryPage() {
  const { user } = useCurrentUser();
  const programs = useWmpStore((s) => s.programs);
  const users = useWmpStore((s) => s.users);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const filtered = programs.filter((p) => {
    if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
    if (search && !p.name.toLowerCase().includes(search.toLowerCase()) && !p.code.toLowerCase().includes(search.toLowerCase())) {
      return false;
    }
    return true;
  });

  return (
    <AppShell breadcrumb={['Organization', 'Programs']}>
      <nav aria-label="Programs and Planning" className="flex items-center gap-1 border-b border-border overflow-x-auto">
        <Link href="/programs" className="px-3 py-2 font-label text-label-md text-primary border-b-2 border-primary">Programs</Link>
        <Link href="/portfolios" className="px-3 py-2 font-label text-label-md text-text-secondary hover:text-on-surface">Portfolios</Link>
        <Link href="/milestones" className="px-3 py-2 font-label text-label-md text-text-secondary hover:text-on-surface">Milestones &amp; Templates</Link>
      </nav>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Programs</h1>
          <p className="font-body text-body-sm text-text-secondary mt-0.5">
            Time-boxed initiatives and structured training cohorts (FR-ORG-07, Appendix A).
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search programs..."
            className="w-full h-9 pl-9 pr-3 rounded border border-border-strong bg-surface text-body-sm"
          />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm">
          <option value="ALL">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="PLANNED">Planned</option>
          <option value="COMPLETED">Completed</option>
        </select>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
        {filtered.map((p) => {
          const lead = users.find((u) => u.id === p.leadId);
          return (
            <Link
              key={p.id}
              href={`/programs/${p.id}`}
              className="bg-surface border border-border hover:border-primary rounded-md p-gutter-lg flex flex-col gap-3 transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-mono text-mono-sm text-primary">
                  <Layers className="w-4 h-4" /> {p.code}
                </span>
                <span className="px-2 py-0.5 rounded bg-primary-tint text-on-primary-tint font-label text-label-sm">
                  {p.status}
                </span>
              </div>
              <h2 className="font-headline text-headline-md text-on-surface">{p.name}</h2>
              <p className="font-body text-body-sm text-text-secondary">{p.description}</p>
              <div className="flex flex-wrap gap-1.5">
                {p.tracks.map((tr) => (
                  <span key={tr} className="px-2 py-0.5 rounded bg-surface-subtle font-label text-label-sm text-text-secondary">
                    {tr}
                  </span>
                ))}
              </div>
              <div className="pt-2 border-t border-border flex items-center justify-between text-label-sm text-text-secondary tabular-nums">
                <span>Lead: {lead?.fullName} · {p.memberIds.length} participants</span>
                <span>{formatWmpDate(p.startDate, user.calendarMode)} → {formatWmpDate(p.endDate, user.calendarMode)}</span>
              </div>
            </Link>
          );
        })}
      </div>
    </AppShell>
  );
}
