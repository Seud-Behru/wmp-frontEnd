'use client';

import Link from 'next/link';
import { AppShell } from '@/components/layout/AppShell';
import { HealthBadge } from '@/components/ui/Badges';
import { useWmpStore } from '@/lib/store/wmpStore';
import { computeProjectHealth } from '@/lib/utils/format';

export default function PortfoliosPage() {
  const portfolios = useWmpStore((s) => s.portfolios);
  const projects = useWmpStore((s) => s.projects);
  const tasks = useWmpStore((s) => s.tasks);

  return (
    <AppShell breadcrumb={['Portfolios']}>
      <nav aria-label="Programs and Planning" className="flex items-center gap-1 border-b border-border overflow-x-auto">
        <Link href="/programs" className="px-3 py-2 font-label text-label-md text-text-secondary hover:text-on-surface">Programs</Link>
        <Link href="/portfolios" className="px-3 py-2 font-label text-label-md text-primary border-b-2 border-primary">Portfolios</Link>
        <Link href="/milestones" className="px-3 py-2 font-label text-label-md text-text-secondary hover:text-on-surface">Milestones &amp; Templates</Link>
      </nav>

      <div>
        <h1 className="font-headline text-headline-lg text-on-surface">Portfolios</h1>
        <p className="font-body text-body-sm text-text-secondary mt-0.5">
          Roll-up dashboards grouping projects by strategic initiative (FR-PRJ-08).
        </p>
      </div>

      <div className="flex flex-col gap-gutter-md">
        {portfolios.map((pf) => {
          const pfProjects = projects.filter((p) => pf.projectIds.includes(p.id));
          return (
            <section key={pf.id} className="bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-3">
              <div>
                <h2 className="font-headline text-headline-md text-on-surface">{pf.name}</h2>
                <p className="font-body text-body-sm text-text-secondary">{pf.description}</p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {pfProjects.map((p) => {
                  const pTasks = tasks.filter((t) => t.projectId === p.id && !t.archived);
                  const done = pTasks.filter((t) => t.statusCategory === 'DONE').length;
                  const pct = pTasks.length > 0 ? Math.round((done / pTasks.length) * 100) : 0;
                  return (
                    <Link key={p.id} href={`/projects/${p.id}`} className="p-3 rounded border border-border hover:border-primary flex flex-col gap-2">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-mono-sm text-primary">{p.key}</span>
                        <HealthBadge health={computeProjectHealth(pTasks, p.healthOverride)} />
                      </div>
                      <span className="font-title text-title-sm text-on-surface">{p.name}</span>
                      <span className="font-label text-label-sm text-text-secondary tabular-nums">{pct}% complete ({done}/{pTasks.length})</span>
                    </Link>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </AppShell>
  );
}
