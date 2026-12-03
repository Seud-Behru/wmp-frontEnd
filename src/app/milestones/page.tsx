'use client';

import { Flag } from 'lucide-react';
import Link from 'next/link';
import { useCurrentUser } from '@/components/hooks/useCurrentUser';
import { AppShell } from '@/components/layout/AppShell';
import { useWmpStore } from '@/lib/store/wmpStore';
import { formatWmpDate } from '@/lib/utils/format';

const TEMPLATES = [
  { name: 'Software Development Project', workflow: 'Standard Software & ERP Workflow', milestones: 3, category: 'Full Stack' },
  { name: 'ERP Implementation Project', workflow: 'Standard Software & ERP Workflow', milestones: 4, category: 'Odoo' },
  { name: 'Training Program Project', workflow: 'Training Cohort Delivery Workflow', milestones: 3, category: 'Odoo' },
  { name: 'Internal Operations Project', workflow: 'Standard Software & ERP Workflow', milestones: 2, category: 'Operations' },
];

export default function MilestonesTemplatesPage() {
  const { user } = useCurrentUser();
  const milestones = useWmpStore((s) => s.milestones);
  const projects = useWmpStore((s) => s.projects);

  return (
    <AppShell breadcrumb={['Milestones & Templates']}>
      <nav aria-label="Programs and Planning" className="flex items-center gap-1 border-b border-border overflow-x-auto">
        <Link href="/programs" className="px-3 py-2 font-label text-label-md text-text-secondary hover:text-on-surface">Programs</Link>
        <Link href="/portfolios" className="px-3 py-2 font-label text-label-md text-text-secondary hover:text-on-surface">Portfolios</Link>
        <Link href="/milestones" className="px-3 py-2 font-label text-label-md text-primary border-b-2 border-primary">Milestones &amp; Templates</Link>
      </nav>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Milestones &amp; Templates</h1>
          <p className="font-body text-body-sm text-text-secondary mt-0.5">
            Track cross-project milestones (FR-PRJ-05) and reusable project templates (FR-PRJ-07).
          </p>
        </div>
        <Link href="/projects/new" className="h-9 px-4 rounded bg-primary text-on-primary font-label text-label-md inline-flex items-center">
          Use template
        </Link>
      </div>

      <section className="bg-surface border border-border rounded-md overflow-hidden">
        <div className="px-gutter-lg py-3 border-b border-border">
          <h2 className="font-title text-title-md text-on-surface">Active Milestones</h2>
        </div>
        <div className="divide-y divide-border">
          {milestones.map((m) => {
            const p = projects.find((pr) => pr.id === m.projectId);
            return (
              <div key={m.id} className="px-gutter-lg py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Flag className="w-4 h-4 text-primary" />
                  <div>
                    <div className="font-title text-title-sm text-on-surface">{m.title}</div>
                    <div className="font-body text-body-sm text-text-secondary">
                      {p?.name} · Due {formatWmpDate(m.dueDate, user.calendarMode)}
                    </div>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded bg-surface-subtle font-label text-label-sm">
                  {m.status.replace('_', ' ')}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
        {TEMPLATES.map((tpl) => (
          <div key={tpl.name} className="bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <h3 className="font-title text-title-md text-on-surface">{tpl.name}</h3>
              <span className="px-2 py-0.5 rounded bg-primary-tint text-on-primary-tint font-label text-label-sm">{tpl.category}</span>
            </div>
            <p className="font-body text-body-sm text-text-secondary">
              Workflow: {tpl.workflow} · {tpl.milestones} preset milestones
            </p>
          </div>
        ))}
      </section>
    </AppShell>
  );
}
