'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { AppShell } from '@/components/layout/AppShell';
import { AvatarCircle } from '@/components/ui/Badges';
import { ApiClientError } from '@/lib/api/client';
import { orgApi } from '@/lib/api/org';
import { queryKeys } from '@/lib/api/queryKeys';
import { formatCalendarDate } from '@/lib/utils/dates';

function toInitials(name?: string): string {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function ProgramOverviewPage() {
  const params = useParams<{ id: string }>();

  const programQuery = useQuery({
    queryKey: queryKeys.program(params.id),
    queryFn: () => orgApi.getProgram(params.id),
    enabled: Boolean(params.id),
  });

  const membersQuery = useQuery({
    queryKey: queryKeys.unitMembers('programs', params.id),
    queryFn: () => orgApi.listUnitMembers('programs', params.id),
    enabled: Boolean(params.id),
  });

  if (programQuery.isLoading) {
    return (
      <AppShell breadcrumb={['Programs', 'Loading...']}>
        <LoadingState message="Loading program details..." />
      </AppShell>
    );
  }

  if (programQuery.isError || !programQuery.data) {
    return (
      <AppShell breadcrumb={['Programs', 'Not found']}>
        <div role="alert" className="p-4 rounded border border-danger bg-danger-tint text-on-danger-tint font-label text-label-md">
          {programQuery.error instanceof ApiClientError ? programQuery.error.title : 'Program not found.'}
        </div>
      </AppShell>
    );
  }

  const program = programQuery.data;
  const members = membersQuery.data?.items ?? [];

  return (
    <AppShell breadcrumb={['Programs', program.name ?? 'Program']}>
      <div>
        <Link href="/programs" className="inline-flex items-center gap-1 font-label text-label-md text-text-secondary hover:text-on-surface mb-1">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Programs
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-headline text-headline-lg text-on-surface">{program.name}</h1>
            <p className="font-body text-body-sm text-text-secondary mt-0.5">
              {program.description || 'No description'}
            </p>
          </div>
          <span className="font-mono text-mono-sm px-2.5 py-1 rounded bg-surface border border-border tabular-nums">
            {formatCalendarDate(program.startDate)} → {formatCalendarDate(program.endDate)}
          </span>
        </div>
      </div>

      <section className="bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-3">
        <h2 className="font-title text-title-md text-on-surface">
          Program Participants ({members.length})
        </h2>
        {membersQuery.isLoading ? (
          <LoadingState message="Loading participants..." />
        ) : members.length === 0 ? (
          <EmptyState title="No participants yet" description="Add members from Organization administration." />
        ) : (
          <div className="divide-y divide-border">
            {members.map((m) => (
              <div key={m.userId} className="py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <AvatarCircle initials={toInitials(m.fullName)} />
                  <div>
                    <div className="font-title text-title-sm text-on-surface">{m.fullName}</div>
                    <div className="font-body text-body-sm text-text-secondary">
                      {m.jobTitle || 'Participant'} · {m.email}
                    </div>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded bg-surface-subtle font-label text-label-sm">
                  {m.status ?? 'ACTIVE'}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </AppShell>
  );
}
