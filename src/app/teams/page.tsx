'use client';

import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { useState } from 'react';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { AppShell } from '@/components/layout/AppShell';
import { AvatarCircle } from '@/components/ui/Badges';
import { ApiClientError } from '@/lib/api/client';
import { orgApi } from '@/lib/api/org';
import { queryKeys } from '@/lib/api/queryKeys';
import { usersApi } from '@/lib/api/users';

function toInitials(name?: string): string {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function TeamsAndDirectoryPage() {
  const [search, setSearch] = useState('');

  const teamsQuery = useQuery({
    queryKey: queryKeys.teams({ pageSize: 50 }),
    queryFn: () => orgApi.listTeams({ page: 1, pageSize: 50 }),
  });

  const usersQuery = useQuery({
    queryKey: queryKeys.users({ pageSize: 50, q: search }),
    queryFn: () => usersApi.list({ page: 1, pageSize: 50, q: search.trim() || undefined }),
  });

  const teams = teamsQuery.data?.items ?? [];
  const directory = usersQuery.data?.items ?? [];

  if (usersQuery.error instanceof ApiClientError && usersQuery.error.status === 403) {
    return (
      <AppShell breadcrumb={['Teams']}>
        <EmptyState
          title="People Directory Restricted"
          description="Your current role cannot browse the company people directory."
        />
      </AppShell>
    );
  }

  return (
    <AppShell breadcrumb={['Teams & Directory']}>
      <div>
        <h1 className="font-headline text-headline-lg text-on-surface">Teams &amp; People Directory</h1>
        <p className="font-body text-body-sm text-text-secondary mt-0.5">
          Live teams and searchable people directory from the WMP API.
        </p>
      </div>

      {teamsQuery.isLoading ? (
        <LoadingState message="Loading teams..." />
      ) : teams.length === 0 ? (
        <EmptyState title="No teams yet" description="Teams created in Organization administration appear here." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
          {teams.map((tm) => (
            <div key={tm.id} className="bg-surface border border-border rounded-md p-4 flex flex-col gap-1.5">
              <div className="font-title text-title-sm text-on-surface">{tm.name}</div>
              <div className="font-body text-body-sm text-text-secondary line-clamp-2">
                {tm.description || 'Team'}
              </div>
              <div className="font-mono text-mono-sm text-primary tabular-nums">{tm.memberCount ?? 0} members</div>
            </div>
          ))}
        </div>
      )}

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
    </AppShell>
  );
}
