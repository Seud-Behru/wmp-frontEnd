'use client';

import { Flag } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useCurrentUser } from '@/components/hooks/useCurrentUser';
import { AppShell } from '@/components/layout/AppShell';
import { ProjectTabsHeader } from '@/components/projects/ProjectTabsHeader';
import { AvatarCircle, HealthBadge } from '@/components/ui/Badges';
import { useWmpStore } from '@/lib/store/wmpStore';
import type { ProjectHealth } from '@/lib/types/wmp';
import { computeProjectHealth, formatWmpDate } from '@/lib/utils/format';

export default function ProjectOverviewPage() {
  const params = useParams<{ id: string }>();
  const { user } = useCurrentUser();
  const projects = useWmpStore((s) => s.projects);
  const tasks = useWmpStore((s) => s.tasks);
  const milestones = useWmpStore((s) => s.milestones);
  const users = useWmpStore((s) => s.users);
  const workLogs = useWmpStore((s) => s.workLogs);
  const updateProject = useWmpStore((s) => s.updateProject);
  const recordRecentView = useWmpStore((s) => s.recordRecentView);

  const project = projects.find((p) => p.id === params.id);
  const [healthNote, setHealthNote] = useState(project?.healthNote ?? '');

  useEffect(() => {
    if (project) {
      recordRecentView({ type: 'project', id: project.id, key: project.key, title: project.name, href: `/projects/${project.id}` });
    }
  }, [project?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!project) {
    return (
      <AppShell breadcrumb={['Projects', 'Not found']}>
        <p className="text-body-md text-text-secondary">Project not found.</p>
      </AppShell>
    );
  }

  const pTasks = tasks.filter((t) => t.projectId === project.id && !t.archived);
  const doneCount = pTasks.filter((t) => t.statusCategory === 'DONE').length;
  const pct = pTasks.length > 0 ? Math.round((doneCount / pTasks.length) * 100) : 0;
  const pMilestones = milestones.filter((m) => m.projectId === project.id);
  const loggedHours = workLogs
    .filter((w) => pTasks.some((t) => t.id === w.taskId))
    .reduce((sum, w) => sum + w.hours, 0);
  const health = computeProjectHealth(pTasks, project.healthOverride);

  return (
    <AppShell breadcrumb={['Projects', project.name]} aiContext={{ projectId: project.id }}>
      <ProjectTabsHeader project={project} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <div className="lg:col-span-8 flex flex-col gap-gutter-md">
          {/* Project Progress */}
          <section className="bg-surface border border-border rounded-md p-gutter-lg">
            <div className="flex items-center justify-between mb-2">
              <h2 className="font-title text-title-md text-on-surface">Project Progress</h2>
              <span className="font-headline text-headline-md text-primary tabular-nums">{pct}%</span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-surface-subtle overflow-hidden">
              <div className="h-full bg-primary rounded-full" style={{ width: `${pct}%` }} />
            </div>
            <div className="grid grid-cols-3 gap-4 mt-4 pt-4 border-t border-border text-body-sm">
              <div>
                <span className="text-text-secondary block">Tasks Done</span>
                <span className="font-title text-title-md text-on-surface tabular-nums">{doneCount} / {pTasks.length}</span>
              </div>
              <div>
                <span className="text-text-secondary block">Actual vs Budget Hours</span>
                <span className="font-title text-title-md text-on-surface tabular-nums">
                  {loggedHours}h / {project.estimatedHours ?? 0}h
                </span>
              </div>
              <div>
                <span className="text-text-secondary block">Schedule</span>
                <span className="font-title text-title-sm text-on-surface tabular-nums">
                  {formatWmpDate(project.startDate, user.calendarMode)} → {formatWmpDate(project.endDate, user.calendarMode)}
                </span>
              </div>
            </div>
          </section>

          {/* Milestones (FR-PRJ-05) */}
          <section className="bg-surface border border-border rounded-md overflow-hidden">
            <div className="px-gutter-lg py-3 border-b border-border flex items-center justify-between">
              <h2 className="font-title text-title-md text-on-surface flex items-center gap-2">
                <Flag className="w-4 h-4 text-primary" />
                <span>Milestones ({pMilestones.length})</span>
              </h2>
              <Link href="/milestones" className="font-label text-label-md text-primary hover:underline">
                Manage milestones
              </Link>
            </div>
            <div className="divide-y divide-border">
              {pMilestones.length === 0 ? (
                <div className="p-4 text-body-sm text-text-secondary">No milestones defined yet.</div>
              ) : (
                pMilestones.map((m) => (
                  <div key={m.id} className="px-gutter-lg py-3 flex items-center justify-between gap-3">
                    <div>
                      <div className="font-title text-title-sm text-on-surface">{m.title}</div>
                      <div className="font-body text-body-sm text-text-secondary tabular-nums">
                        Due {formatWmpDate(m.dueDate, user.calendarMode)} · {m.linkedTaskIds.length} linked tasks
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-surface-subtle font-label text-label-sm text-on-surface">
                      {m.status.replace('_', ' ')}
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>

        {/* Right: Health Override & Team */}
        <aside className="lg:col-span-4 flex flex-col gap-gutter-md">
          <section className="bg-surface border border-border rounded-md p-gutter-md flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="font-title text-title-md text-on-surface">Project Health (FR-PRJ-06)</h2>
              <HealthBadge health={health} />
            </div>
            <select
              aria-label="Override project health"
              value={project.healthOverride ?? ''}
              onChange={(e) =>
                updateProject(project.id, {
                  healthOverride: (e.target.value || undefined) as ProjectHealth | undefined,
                  healthNote,
                })
              }
              className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
            >
              <option value="">Auto-calculated from overdue &amp; blocked</option>
              <option value="ON_TRACK">Override: On Track</option>
              <option value="AT_RISK">Override: At Risk</option>
              <option value="OFF_TRACK">Override: Off Track</option>
            </select>
            <input
              type="text"
              value={healthNote}
              onChange={(e) => setHealthNote(e.target.value)}
              placeholder="Health status note..."
              className="h-9 px-3 rounded border border-border-strong bg-surface text-body-sm"
            />
          </section>

          <section className="bg-surface border border-border rounded-md p-gutter-md flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <h2 className="font-title text-title-md text-on-surface">Project Team ({project.members.length})</h2>
              <Link href={`/projects/${project.id}/settings`} className="font-label text-label-sm text-primary hover:underline">
                Manage
              </Link>
            </div>
            <div className="divide-y divide-border">
              {project.members.map((m) => {
                const u = users.find((x) => x.id === m.userId);
                return (
                  <div key={m.userId} className="py-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <AvatarCircle initials={u?.initials ?? 'U'} size="sm" />
                      <span className="font-label text-label-md text-on-surface truncate">{u?.fullName}</span>
                    </div>
                    <span className="font-label text-label-sm text-text-secondary">{m.projectRole}</span>
                  </div>
                );
              })}
            </div>
          </section>
        </aside>
      </div>
    </AppShell>
  );
}
