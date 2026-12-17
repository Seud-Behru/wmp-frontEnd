'use client';

import { useQuery } from '@tanstack/react-query';
import { Flag } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMemo } from 'react';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { AppShell } from '@/components/layout/AppShell';
import { ProjectTabsHeader } from '@/components/projects/ProjectTabsHeader';
import { CompletedLateBadge, OverdueBadge, TASK_STATUS_LABELS } from '@/components/ui/Badges';
import { ApiClientError } from '@/lib/api/client';
import { projectsApi } from '@/lib/api/projects';
import { queryKeys } from '@/lib/api/queryKeys';
import { isTaskCompletedLate, isTaskOverdue, tasksApi } from '@/lib/api/tasks';
import {
  addDaysToIso,
  diffIsoDays,
  formatCalendarDate,
  formatScheduleDateTimeAddis,
  getTodayAddisIso,
  timestampToAddisDate,
} from '@/lib/utils/dates';

export default function ProjectTimelinePage() {
  const params = useParams<{ id: string }>();
  const projectId = params.id;

  const projectQuery = useQuery({
    queryKey: queryKeys.project(projectId),
    queryFn: () => projectsApi.getById(projectId),
    enabled: Boolean(projectId),
  });

  const tasksQuery = useQuery({
    queryKey: queryKeys.tasks({ projectId, pageSize: 100 }),
    queryFn: () => tasksApi.list({ projectId, page: 1, pageSize: 100 }),
    enabled: Boolean(projectId),
  });

  const milestonesQuery = useQuery({
    queryKey: queryKeys.projectMilestones(projectId),
    queryFn: () => projectsApi.listMilestones(projectId),
    enabled: Boolean(projectId),
  });

  const projectTasks = useMemo(
    () => (tasksQuery.data?.items ?? []).filter((t) => !t.archivedAt),
    [tasksQuery.data]
  );
  const projectMilestones = useMemo(
    () => milestonesQuery.data?.items ?? [],
    [milestonesQuery.data]
  );

  const { rangeStart, rangeEnd, totalDays } = useMemo(() => {
    const today = getTodayAddisIso();
    const dates: string[] = [];
    for (const t of projectTasks) {
      const sDay = (t.startAt ? timestampToAddisDate(t.startAt) : null) ?? t.startDate?.slice(0, 10);
      const dDay = (t.dueAt ? timestampToAddisDate(t.dueAt) : null) ?? t.dueDate?.slice(0, 10);
      if (sDay) dates.push(sDay);
      if (dDay) dates.push(dDay);
    }
    for (const m of projectMilestones) {
      if (m.dueDate) dates.push(m.dueDate.slice(0, 10));
    }
    if (dates.length === 0) {
      return {
        rangeStart: addDaysToIso(today, -7),
        rangeEnd: addDaysToIso(today, 21),
        totalDays: 28,
      };
    }
    dates.sort();
    const min = dates[0];
    const max = dates[dates.length - 1];
    const span = Math.max(14, diffIsoDays(min, max) + 2);
    return {
      rangeStart: min,
      rangeEnd: addDaysToIso(min, span),
      totalDays: span,
    };
  }, [projectTasks, projectMilestones]);

  if (projectQuery.isLoading || tasksQuery.isLoading) {
    return (
      <AppShell breadcrumb={['Projects', 'Timeline']}>
        <LoadingState message="Loading project timeline..." />
      </AppShell>
    );
  }

  if (projectQuery.isError || !projectQuery.data) {
    return (
      <AppShell breadcrumb={['Projects', 'Timeline']}>
        <EmptyState
          title="Project not found"
          description={projectQuery.error instanceof ApiClientError ? projectQuery.error.title : 'Could not load project.'}
        />
      </AppShell>
    );
  }

  const project = projectQuery.data;

  const dayOffset = (iso?: string) => {
    if (!iso) return 0;
    return Math.max(0, Math.min(totalDays, diffIsoDays(rangeStart, iso.slice(0, 10))));
  };

  return (
    <AppShell breadcrumb={['Projects', project.name ?? 'Project', 'Timeline']}>
      <ProjectTabsHeader project={project} />

      {projectTasks.length === 0 && projectMilestones.length === 0 ? (
        <EmptyState
          title="Nothing scheduled yet"
          description="Add tasks with start and due dates or create milestones to view the Gantt timeline."
        />
      ) : (
        <section className="bg-surface border border-border rounded-md overflow-x-auto p-4">
          <div className="min-w-[760px]">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-border">
              <h2 className="font-title text-title-md text-on-surface">
                Gantt Timeline ({formatCalendarDate(rangeStart)} – {formatCalendarDate(rangeEnd)})
              </h2>
              <span className="font-label text-label-sm text-text-secondary">
                Milestones: {projectMilestones.map((m) => m.name).join(' · ') || 'None'}
              </span>
            </div>

            <div className="flex flex-col gap-2.5">
              {projectTasks.map((t) => {
                const startIso =
                  (t.startAt ? timestampToAddisDate(t.startAt) : null) ??
                  t.startDate?.slice(0, 10) ??
                  (t.dueAt ? timestampToAddisDate(t.dueAt) : null) ??
                  t.dueDate?.slice(0, 10) ??
                  rangeStart;
                const dueIso =
                  (t.dueAt ? timestampToAddisDate(t.dueAt) : null) ??
                  t.dueDate?.slice(0, 10) ??
                  addDaysToIso(startIso, 2);
                const start = dayOffset(startIso);
                const end = Math.max(start + 1, dayOffset(dueIso));
                const leftPct = (start / totalDays) * 100;
                const widthPct = Math.max(8, ((end - start) / totalDays) * 100);
                const barColor =
                  t.status === 'DONE'
                    ? 'bg-success'
                    : t.status === 'BLOCKED'
                      ? 'bg-danger'
                      : 'bg-primary';
                const overdue = isTaskOverdue(t);
                const completedLate = isTaskCompletedLate(t);

                return (
                  <div key={t.id} className="grid grid-cols-12 items-center gap-3">
                    <div className="col-span-4 flex items-center gap-1.5 min-w-0">
                      <Link
                        href={`/tasks/${t.id}`}
                        className="font-mono text-mono-sm text-primary hover:underline shrink-0"
                      >
                        {t.key}
                      </Link>
                      <span className="font-body text-body-sm text-on-surface truncate">{t.title}</span>
                      {overdue && <OverdueBadge />}
                      {completedLate && <CompletedLateBadge />}
                    </div>
                    <div className="col-span-8 h-7 bg-surface-subtle rounded relative overflow-hidden">
                      <div
                        className={`absolute top-1 bottom-1 rounded ${barColor} flex items-center px-2 text-on-primary font-label text-label-sm truncate`}
                        style={{ left: `${leftPct}%`, width: `${Math.min(100 - leftPct, widthPct)}%` }}
                        title={`${t.key}: ${formatScheduleDateTimeAddis(t.startAt, t.startDate)} → ${formatScheduleDateTimeAddis(t.dueAt, t.dueDate)}`}
                      >
                        {TASK_STATUS_LABELS[t.status ?? 'TODO'] ?? t.status}
                      </div>
                    </div>
                  </div>
                );
              })}

              {projectMilestones.map((m) => (
                <div key={m.id} className="grid grid-cols-12 items-center gap-3 pt-2 border-t border-border">
                  <div className="col-span-4 flex items-center gap-1.5 font-label text-label-md text-on-surface">
                    <Flag className="w-3.5 h-3.5 text-warning shrink-0" />
                    <span className="truncate">{m.name}</span>
                  </div>
                  <div className="col-span-8 h-6 relative">
                    <div
                      className="absolute top-1 w-4 h-4 rotate-45 bg-warning border border-on-warning"
                      style={{ left: `${Math.min(96, (dayOffset(m.dueDate) / totalDays) * 100)}%` }}
                      title={`Milestone due ${formatCalendarDate(m.dueDate)}`}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </AppShell>
  );
}
