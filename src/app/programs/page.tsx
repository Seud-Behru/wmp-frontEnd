'use client';

import { useQuery } from '@tanstack/react-query';
import { Layers, Search } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { AppShell } from '@/components/layout/AppShell';
import { ApiClientError } from '@/lib/api/client';
import { orgApi } from '@/lib/api/org';
import { queryKeys } from '@/lib/api/queryKeys';
import { formatCalendarDate } from '@/lib/utils/dates';

export default function ProgramsDirectoryPage() {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const programsQuery = useQuery({
    queryKey: queryKeys.programs({ pageSize: 50, q: search, status: statusFilter }),
    queryFn: () =>
      orgApi.listPrograms({
        page: 1,
        pageSize: 50,
        q: search.trim() || undefined,
        status: statusFilter || undefined,
      }),
  });

  const programs = programsQuery.data?.items ?? [];

  return (
    <AppShell breadcrumb={['Organization', 'Programs']}>
      <div>
        <h1 className="font-headline text-headline-lg text-on-surface">Programs</h1>
        <p className="font-body text-body-sm text-text-secondary mt-0.5">
          Time-boxed company programs and cohorts from <code className="font-mono">/api/v1/programs</code>.
        </p>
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
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
        >
          <option value="">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="PLANNED">Planned</option>
          <option value="COMPLETED">Completed</option>
        </select>
      </div>

      {programsQuery.isLoading ? (
        <LoadingState message="Loading programs..." />
      ) : programsQuery.isError ? (
        <div role="alert" className="p-4 rounded border border-danger bg-danger-tint text-on-danger-tint font-label text-label-md">
          {programsQuery.error instanceof ApiClientError ? programsQuery.error.title : 'Failed to load programs.'}
        </div>
      ) : programs.length === 0 ? (
        <EmptyState title="No programs found" description="Create a program in Organization administration to see it here." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
          {programs.map((p) => (
            <Link
              key={p.id}
              href={`/programs/${p.id}`}
              className="bg-surface border border-border hover:border-primary rounded-md p-gutter-lg flex flex-col gap-3 transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-mono text-mono-sm text-primary">
                  <Layers className="w-4 h-4" /> Program
                </span>
                <span className="px-2 py-0.5 rounded bg-primary-tint text-on-primary-tint font-label text-label-sm">
                  {p.status ?? 'ACTIVE'}
                </span>
              </div>
              <h2 className="font-headline text-headline-md text-on-surface">{p.name}</h2>
              <p className="font-body text-body-sm text-text-secondary">{p.description || 'No description provided.'}</p>
              <div className="pt-2 border-t border-border flex items-center justify-between text-label-sm text-text-secondary tabular-nums">
                <span>{p.memberCount ?? 0} participant(s)</span>
                <span>
                  {formatCalendarDate(p.startDate)} → {formatCalendarDate(p.endDate)}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </AppShell>
  );
}
