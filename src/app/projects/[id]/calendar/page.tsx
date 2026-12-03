'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { ProjectTabsHeader } from '@/components/projects/ProjectTabsHeader';
import { useWmpStore } from '@/lib/store/wmpStore';

const WEEK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
// 2026-11-30 is Monday -> Dec 1..13 grid
const CALENDAR_DATES = [
  '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06',
  '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13',
];

export default function ProjectCalendarPage() {
  const params = useParams<{ id: string }>();
  const projects = useWmpStore((s) => s.projects);
  const tasks = useWmpStore((s) => s.tasks);
  const [selectedDay, setSelectedDay] = useState('2026-12-04');
  const project = projects.find((p) => p.id === params.id);

  if (!project) {
    return (
      <AppShell breadcrumb={['Projects', 'Calendar']}>
        <p className="text-body-md text-text-secondary">Project not found.</p>
      </AppShell>
    );
  }

  const projectTasks = tasks.filter((t) => t.projectId === project.id && !t.archived);
  const dayTasks = projectTasks.filter((t) => t.dueDate === selectedDay);

  return (
    <AppShell breadcrumb={['Projects', project.name, 'Calendar']}>
      <ProjectTabsHeader project={project} />

      <div className="bg-surface border border-border rounded-md overflow-hidden">
        <div className="px-4 py-3 border-b border-border flex items-center justify-between">
          <h2 className="font-title text-title-md text-on-surface">Week of 30-Nov – 13-Dec-2026 (Monday start)</h2>
          <span className="font-label text-label-sm text-text-secondary">Selected: {selectedDay}</span>
        </div>

        <div className="grid grid-cols-7 border-b border-border bg-surface-subtle">
          {WEEK_DAYS.map((d) => (
            <div key={d} className="px-2 py-2 font-label text-label-sm text-text-secondary text-center border-r last:border-r-0 border-border">
              {d}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-7">
          {CALENDAR_DATES.map((dateStr) => {
            const items = projectTasks.filter((t) => t.dueDate === dateStr);
            const isSel = selectedDay === dateStr;
            return (
              <button
                key={dateStr}
                type="button"
                onClick={() => setSelectedDay(dateStr)}
                className={`min-h-[100px] p-2 border-r border-b border-border text-left flex flex-col gap-1 transition-colors ${
                  isSel ? 'bg-primary-tint/30' : 'hover:bg-surface-subtle'
                }`}
              >
                <span className="font-mono text-label-sm text-text-secondary tabular-nums">{dateStr.slice(5)}</span>
                {items.map((t) => (
                  <Link
                    key={t.id}
                    href={`/tasks/${t.id}`}
                    onClick={(e) => e.stopPropagation()}
                    className="px-1.5 py-1 rounded bg-primary-tint text-on-primary-tint font-label text-label-sm truncate block"
                  >
                    {t.key} {t.title}
                  </Link>
                ))}
              </button>
            );
          })}
        </div>
      </div>

      <section className="bg-surface border border-border rounded-md p-4">
        <h3 className="font-title text-title-sm text-on-surface mb-2">Schedule for {selectedDay}</h3>
        {dayTasks.length === 0 ? (
          <p className="text-body-sm text-text-secondary">No tasks due on {selectedDay}.</p>
        ) : (
          <div className="flex flex-col gap-2">
            {dayTasks.map((t) => (
              <Link key={t.id} href={`/tasks/${t.id}`} className="p-2.5 rounded border border-border hover:bg-surface-subtle flex items-center justify-between">
                <span className="font-title text-title-sm text-on-surface">
                  <span className="font-mono text-primary mr-2">{t.key}</span>
                  {t.title}
                </span>
                <span className="font-label text-label-sm text-text-secondary">{t.statusName}</span>
              </Link>
            ))}
          </div>
        )}
      </section>
    </AppShell>
  );
}
