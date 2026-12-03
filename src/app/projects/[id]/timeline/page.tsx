'use client';

import { Flag } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { AppShell } from '@/components/layout/AppShell';
import { ProjectTabsHeader } from '@/components/projects/ProjectTabsHeader';
import { useWmpStore } from '@/lib/store/wmpStore';

export default function ProjectTimelinePage() {
  const params = useParams<{ id: string }>();
  const projects = useWmpStore((s) => s.projects);
  const tasks = useWmpStore((s) => s.tasks);
  const milestones = useWmpStore((s) => s.milestones);
  const project = projects.find((p) => p.id === params.id);

  if (!project) {
    return (
      <AppShell breadcrumb={['Projects', 'Timeline']}>
        <p className="text-body-md text-text-secondary">Project not found.</p>
      </AppShell>
    );
  }

  const projectTasks = tasks.filter((t) => t.projectId === project.id && !t.archived);
  const projectMilestones = milestones.filter((m) => m.projectId === project.id);

  const dayOffset = (iso?: string) => {
    if (!iso) return 0;
    const base = new Date('2026-11-18').getTime();
    const target = new Date(iso).getTime();
    return Math.max(0, Math.min(24, Math.round((target - base) / (1000 * 60 * 60 * 24))));
  };

  return (
    <AppShell breadcrumb={['Projects', project.name, 'Timeline']}>
      <ProjectTabsHeader project={project} />

      <section className="bg-surface border border-border rounded-md overflow-x-auto p-4">
        <div className="min-w-[760px]">
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-border">
            <h2 className="font-title text-title-md text-on-surface">Gantt Timeline (18-Nov – 12-Dec-2026)</h2>
            <span className="font-label text-label-sm text-text-secondary">
              Milestones: {projectMilestones.map((m) => m.title).join(' · ') || 'None'}
            </span>
          </div>

          <div className="flex flex-col gap-2.5">
            {projectTasks.map((t) => {
              const start = dayOffset(t.startDate ?? '2026-11-24');
              const end = Math.max(start + 2, dayOffset(t.dueDate ?? '2026-12-04'));
              const leftPct = (start / 25) * 100;
              const widthPct = Math.max(8, ((end - start) / 25) * 100);
              const barColor =
                t.statusCategory === 'DONE'
                  ? 'bg-success'
                  : t.statusCategory === 'BLOCKED'
                  ? 'bg-danger'
                  : 'bg-primary';

              return (
                <div key={t.id} className="grid grid-cols-12 items-center gap-3">
                  <div className="col-span-4 truncate">
                    <Link href={`/tasks/${t.id}`} className="font-mono text-mono-sm text-primary mr-1.5 hover:underline">
                      {t.key}
                    </Link>
                    <span className="font-body text-body-sm text-on-surface">{t.title}</span>
                  </div>
                  <div className="col-span-8 h-7 bg-surface-subtle rounded relative overflow-hidden">
                    <div
                      className={`absolute top-1 bottom-1 rounded ${barColor} flex items-center px-2 text-on-primary font-label text-label-sm truncate`}
                      style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                    >
                      {t.statusName}
                    </div>
                  </div>
                </div>
              );
            })}

            {projectMilestones.map((m) => (
              <div key={m.id} className="grid grid-cols-12 items-center gap-3 pt-2 border-t border-border">
                <div className="col-span-4 flex items-center gap-1.5 font-label text-label-md text-on-surface">
                  <Flag className="w-3.5 h-3.5 text-warning" />
                  <span>{m.title}</span>
                </div>
                <div className="col-span-8 h-6 relative">
                  <div
                    className="absolute top-1 w-4 h-4 rotate-45 bg-warning border border-on-warning"
                    style={{ left: `${(dayOffset(m.dueDate) / 25) * 100}%` }}
                    title={`Milestone due ${m.dueDate}`}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </AppShell>
  );
}
