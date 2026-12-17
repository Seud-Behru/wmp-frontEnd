'use client';

import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { AppShell } from '@/components/layout/AppShell';
import { ProjectTabsHeader } from '@/components/projects/ProjectTabsHeader';
import { CompletedLateBadge, OverdueBadge, StatusBadge, TASK_STATUS_LABELS } from '@/components/ui/Badges';
import { ApiClientError } from '@/lib/api/client';
import { projectsApi } from '@/lib/api/projects';
import { queryKeys } from '@/lib/api/queryKeys';
import { isTaskCompletedLate, isTaskOverdue, tasksApi } from '@/lib/api/tasks';
import {
  addDaysToIso,
  formatCalendarDate,
  formatScheduleDateTimeAddis,
  getTodayAddisIso,
  getWeekStartMondayIso,
  timestampToAddisDate,
} from '@/lib/utils/dates';

const WEEK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function ProjectCalendarPage() {
  const params = useParams<{ id: string }>();
  const projectId = params.id;
  const todayIso = getTodayAddisIso();
  const [windowStart, setWindowStart] = useState(() => getWeekStartMondayIso(todayIso));
  const [selectedDay, setSelectedDay] = useState(todayIso);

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

  const calendarDates = useMemo(
    () => Array.from({ length: 14 }, (_, idx) => addDaysToIso(windowStart, idx)),
    [windowStart]
  );

  if (projectQuery.isLoading || tasksQuery.isLoading) {
    return (
      <AppShell breadcrumb={['Projects', 'Calendar']}>
        <LoadingState message="Loading project calendar..." />
      </AppShell>
    );
  }

  if (projectQuery.isError || !projectQuery.data) {
    return (
      <AppShell breadcrumb={['Projects', 'Calendar']}>
        <EmptyState
          title="Project not found"
          description={projectQuery.error instanceof ApiClientError ? projectQuery.error.title : 'Could not load project.'}
        />
      </AppShell>
    );
  }

  const project = projectQuery.data;
  const projectTasks = (tasksQuery.data?.items ?? []).filter((t) => !t.archivedAt);
  const getTaskAddisDay = (t: (typeof projectTasks)[number]) =>
    (t.dueAt ? timestampToAddisDate(t.dueAt) : null) ?? t.dueDate?.slice(0, 10);
  const dayTasks = projectTasks.filter((t) => getTaskAddisDay(t) === selectedDay);

  return (
    <AppShell breadcrumb={['Projects', project.name ?? 'Project', 'Calendar']}>
      <ProjectTabsHeader project={project} />

      <div className="bg-surface border border-border rounded-md overflow-hidden">
        <div className="px-4 py-3 border-b border-border flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-title text-title-md text-on-surface">
              {formatCalendarDate(calendarDates[0])} – {formatCalendarDate(calendarDates[13])} (Monday start)
            </h2>
            <span className="font-label text-label-sm text-text-secondary">
              Selected: {formatCalendarDate(selectedDay)} (Africa/Addis_Ababa)
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setWindowStart(addDaysToIso(windowStart, -14))}
              className="h-8 px-2.5 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-sm inline-flex items-center gap-1"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Prev
            </button>
            <button
              type="button"
              onClick={() => {
                setWindowStart(getWeekStartMondayIso(todayIso));
                setSelectedDay(todayIso);
              }}
              className="h-8 px-2.5 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-sm"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setWindowStart(addDaysToIso(windowStart, 14))}
              className="h-8 px-2.5 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-sm inline-flex items-center gap-1"
            >
              Next <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 border-b border-border bg-surface-subtle">
          {WEEK_DAYS.map((d) => (
            <div
              key={d}
              className="px-2 py-2 font-label text-label-sm text-text-secondary text-center border-r last:border-r-0 border-border"
            >
              {d}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-7">
          {calendarDates.map((dateStr) => {
            const items = projectTasks.filter((t) => getTaskAddisDay(t) === dateStr);
            const isSel = selectedDay === dateStr;
            const isToday = todayIso === dateStr;
            return (
              <div
                key={dateStr}
                role="button"
                tabIndex={0}
                onClick={() => setSelectedDay(dateStr)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedDay(dateStr);
                  }
                }}
                className={`min-h-[104px] p-2 border-r border-b border-border text-left flex flex-col gap-1 transition-colors cursor-pointer ${
                  isSel ? 'bg-primary-tint/30' : 'hover:bg-surface-subtle'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-label-sm text-text-secondary tabular-nums">{dateStr.slice(5)}</span>
                  {isToday && (
                    <span className="px-1.5 py-0.5 rounded bg-primary text-on-primary font-label text-label-sm">
                      Today
                    </span>
                  )}
                </div>
                {items.map((t) => (
                  <Link
                    key={t.id}
                    href={`/tasks/${t.id}`}
                    onClick={(e) => e.stopPropagation()}
                    className={`px-1.5 py-1 rounded font-label text-label-sm truncate block ${
                      isTaskOverdue(t)
                        ? 'bg-danger-tint text-on-danger-tint'
                        : 'bg-primary-tint text-on-primary-tint'
                    }`}
                  >
                    {t.key} {t.title}
                  </Link>
                ))}
              </div>
            );
          })}
        </div>
      </div>

      <section className="bg-surface border border-border rounded-md p-4">
        <h3 className="font-title text-title-sm text-on-surface mb-2">
          Due on {formatCalendarDate(selectedDay)}
        </h3>
        {dayTasks.length === 0 ? (
          <p className="text-body-sm text-text-secondary">
            No tasks due on {formatCalendarDate(selectedDay)}.
          </p>
        ) : (
          <div className="flex flex-col gap-2">
            {dayTasks.map((t) => (
              <Link
                key={t.id}
                href={`/tasks/${t.id}`}
                className="p-2.5 rounded border border-border hover:bg-surface-subtle flex flex-wrap items-center justify-between gap-2"
              >
                <span className="font-title text-title-sm text-on-surface">
                  <span className="font-mono text-primary mr-2">{t.key}</span>
                  {t.title}
                </span>
                <div className="flex items-center gap-2">
                  <span className="font-body text-body-sm text-text-secondary tabular-nums whitespace-nowrap">
                    {formatScheduleDateTimeAddis(t.dueAt, t.dueDate)}
                  </span>
                  {isTaskOverdue(t) && <OverdueBadge />}
                  {isTaskCompletedLate(t) && <CompletedLateBadge />}
                  <StatusBadge
                    label={TASK_STATUS_LABELS[t.status ?? 'TODO'] ?? t.status}
                    category={t.status}
                  />
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </AppShell>
  );
}
