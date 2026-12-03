'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCurrentUser } from '@/components/hooks/useCurrentUser';
import { AppShell } from '@/components/layout/AppShell';
import { AvatarCircle } from '@/components/ui/Badges';
import { useWmpStore } from '@/lib/store/wmpStore';
import { formatWmpDate } from '@/lib/utils/format';

export default function ProgramOverviewPage() {
  const params = useParams<{ id: string }>();
  const { user } = useCurrentUser();
  const programs = useWmpStore((s) => s.programs);
  const users = useWmpStore((s) => s.users);
  const projects = useWmpStore((s) => s.projects);
  const program = programs.find((p) => p.id === params.id);

  if (!program) {
    return (
      <AppShell breadcrumb={['Programs', 'Not found']}>
        <p className="text-body-md text-text-secondary">Program not found.</p>
      </AppShell>
    );
  }

  const participants = program.memberIds.map((id) => users.find((u) => u.id === id)).filter(Boolean);
  const linkedProjects = projects.filter((pr) => program.projectIds.includes(pr.id));

  return (
    <AppShell breadcrumb={['Programs', program.name]}>
      <div>
        <Link href="/programs" className="inline-flex items-center gap-1 font-label text-label-md text-text-secondary hover:text-on-surface mb-1">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Programs
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-headline text-headline-lg text-on-surface">{program.name}</h1>
            <p className="font-body text-body-sm text-text-secondary mt-0.5">{program.description}</p>
          </div>
          <span className="font-mono text-mono-sm px-2.5 py-1 rounded bg-surface border border-border tabular-nums">
            {formatWmpDate(program.startDate, user.calendarMode)} → {formatWmpDate(program.endDate, user.calendarMode)}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <section className="lg:col-span-7 bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-3">
          <h2 className="font-title text-title-md text-on-surface">Program Participants ({participants.length})</h2>
          <div className="divide-y divide-border">
            {participants.map((p) => (
              <div key={p!.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <AvatarCircle initials={p!.initials} />
                  <div>
                    <div className="font-title text-title-sm text-on-surface">{p!.fullName}</div>
                    <div className="font-body text-body-sm text-text-secondary">{p!.jobTitle}</div>
                  </div>
                </div>
                <span className="font-label text-label-sm text-text-secondary">
                  {p!.skills.map((s) => s.name).join(', ')}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-5 bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-3">
          <h2 className="font-title text-title-md text-on-surface">Track Breakdown &amp; Projects</h2>
          <div className="flex flex-wrap gap-1.5">
            {program.tracks.map((tr) => (
              <span key={tr} className="px-2.5 py-1 rounded bg-primary-tint text-on-primary-tint font-label text-label-sm">
                {tr}
              </span>
            ))}
          </div>
          <div className="divide-y divide-border pt-2">
            {linkedProjects.map((pr) => (
              <Link key={pr.id} href={`/projects/${pr.id}`} className="py-2.5 flex items-center justify-between hover:text-primary">
                <span className="font-title text-title-sm">{pr.name}</span>
                <span className="font-mono text-mono-sm text-text-secondary">{pr.key}</span>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
