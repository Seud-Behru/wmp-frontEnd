'use client';

import { useQuery } from '@tanstack/react-query';
import { AlertCircle, Calendar, CheckCircle2, Clock, Plus } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { AppShell } from '@/components/layout/AppShell';
import {
  CompletedLateBadge,
  OverdueBadge,
  PriorityBadge,
  StatusBadge,
  TASK_STATUS_LABELS,
} from '@/components/ui/Badges';
import { QuickWorkLogModal } from '@/components/worklogs/QuickWorkLogModal';
import { notificationsApi, resolveNotificationHref } from '@/lib/api/notifications';
import { queryKeys } from '@/lib/api/queryKeys';
import {
  isTaskCompletedLate,
  isTaskDueToday,
  isTaskOverdue,
  tasksApi,
} from '@/lib/api/tasks';
import { worklogsApi } from '@/lib/api/worklogs';
import {
  formatCalendarDate,
  formatScheduleDateTimeAddis,
  formatTimestampAddis,
  getTodayAddisIso,
  getWeekStartMondayIso,
} from '@/lib/utils/dates';

export default function MyWorkPage() {
  const todayIso = getTodayAddisIso();
  const weekStart = getWeekStartMondayIso(todayIso);

  const [logOpen, setLogOpen] = useState(false);
  const [prefillDate, setPrefillDate] = useState<string | undefined>(undefined);
  const [prefillTaskId, setPrefillTaskId] = useState<string | undefined>(undefined);

  const myTasksQuery = useQuery({
    queryKey: queryKeys.myTasks({ view: 'all', page: 1, pageSize: 100 }),
    queryFn: () => tasksApi.listMyTasks({ view: 'all', page: 1, pageSize: 100 }),
  });

  const missingLogsQuery = useQuery({
    queryKey: queryKeys.missingLogs({ from: weekStart, to: todayIso }),
    queryFn: () => worklogsApi.listMissing({ from: weekStart, to: todayIso }),
  });

  const notificationsQuery = useQuery({
    queryKey: queryKeys.notifications({ page: 1, pageSize: 5 }),
    queryFn: () => notificationsApi.list({ page: 1, pageSize: 5 }),
  });

  const myTasks = useMemo(
    () => (myTasksQuery.data?.items ?? []).filter((t) => !t.archivedAt),
    [myTasksQuery.data]
  );

  const overdue = useMemo(() => myTasks.filter((t) => isTaskOverdue(t)), [myTasks]);
  const blockers = useMemo(() => myTasks.filter((t) => t.status === 'BLOCKED'), [myTasks]);
  const todayItems = useMemo(() => myTasks.filter((t) => isTaskDueToday(t)), [myTasks]);
  const activeWeekItems = useMemo(
    () => myTasks.filter((t) => t.status !== 'DONE' && !overdue.includes(t)),
    [myTasks, overdue]
  );

  const missingDays = missingLogsQuery.data?.days ?? [];
  const notifications = notificationsQuery.data?.items ?? [];

  return (
    <AppShell breadcrumb={['My Work']}>
      <div className="flex flex-wrap items-start justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">My Work</h1>
          <p className="font-body text-body-sm text-text-secondary mt-0.5">
            Today, active deadlines, overdue items, blockers, and missing daily work logs.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setPrefillDate(undefined);
            setPrefillTaskId(undefined);
            setLogOpen(true);
          }}
          className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md"
        >
          <Plus className="w-4 h-4" />
          <span>Log Work</span>
        </button>
      </div>

      {/* Missing Work Logs Alert */}
      {missingDays.length > 0 && (
        <div
          role="status"
          className="rounded-md border border-warning bg-warning-tint px-gutter-md py-3 flex flex-wrap items-center justify-between gap-3 text-on-warning-tint"
        >
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 shrink-0" />
            <span className="font-label text-label-md">
              Missing Work Logs detected for: {missingDays.map((d) => formatCalendarDate(d.date)).join(', ')}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setPrefillDate(missingDays[0]?.date);
              setPrefillTaskId(missingDays[0]?.assignedTasks?.[0]?.taskId);
              setLogOpen(true);
            }}
            className="px-3 py-1 rounded bg-surface border border-warning text-on-surface font-label text-label-sm"
          >
            Fill missing log
          </button>
        </div>
      )}

      {myTasksQuery.isLoading ? (
        <LoadingState message="Loading your work summary..." />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
          <div className="lg:col-span-8 flex flex-col gap-gutter-md">
            {/* Overdue & Blockers */}
            {(overdue.length > 0 || blockers.length > 0) && (
              <section className="bg-surface border border-border rounded-md overflow-hidden">
                <div className="px-gutter-md py-3 border-b border-border flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-danger" />
                  <h2 className="font-title text-title-md text-on-surface">
                    Overdue ({overdue.length}) &amp; Blockers ({blockers.length})
                  </h2>
                </div>
                <div className="divide-y divide-border">
                  {[...overdue, ...blockers.filter((b) => !overdue.includes(b))].map((t) => (
                    <Link
                      key={t.id}
                      href={`/tasks/${t.id}`}
                      className="px-gutter-md py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-surface-subtle"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-mono-sm text-primary">{t.key}</span>
                          <span className="font-title text-title-sm text-on-surface truncate">{t.title}</span>
                        </div>
                        <span className="font-body text-body-sm text-danger">
                          {t.status === 'BLOCKED'
                            ? 'Blocked'
                            : `Overdue · Due ${formatScheduleDateTimeAddis(t.dueAt, t.dueDate)}`}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {isTaskOverdue(t) && <OverdueBadge />}
                        <StatusBadge
                          label={TASK_STATUS_LABELS[t.status ?? 'TODO'] ?? t.status}
                          category={t.status}
                        />
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            )}

            {/* Today's Work */}
            <section className="bg-surface border border-border rounded-md overflow-hidden">
              <div className="px-gutter-md py-3 border-b border-border flex items-center justify-between">
                <h2 className="font-title text-title-md text-on-surface">
                  Due Today ({todayItems.length})
                </h2>
                <span className="font-label text-label-sm text-text-secondary">
                  {formatCalendarDate(todayIso)} (Africa/Addis_Ababa)
                </span>
              </div>
              <div className="divide-y divide-border">
                {todayItems.length === 0 ? (
                  <div className="p-5 text-body-sm text-text-secondary flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-success" /> No deadlines due today.
                  </div>
                ) : (
                  todayItems.map((t) => (
                    <Link
                      key={t.id}
                      href={`/tasks/${t.id}`}
                      className="px-gutter-md py-3 flex items-center justify-between gap-3 hover:bg-surface-subtle"
                    >
                      <div className="min-w-0">
                        <span className="font-mono text-mono-sm text-primary mr-2">{t.key}</span>
                        <span className="font-title text-title-sm text-on-surface">{t.title}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-body text-body-sm text-text-secondary tabular-nums whitespace-nowrap">
                          {formatScheduleDateTimeAddis(t.dueAt, t.dueDate)}
                        </span>
                        <PriorityBadge priority={t.priority} />
                        <StatusBadge
                          label={TASK_STATUS_LABELS[t.status ?? 'TODO'] ?? t.status}
                          category={t.status}
                        />
                      </div>
                    </Link>
                  ))
                )}
              </div>
            </section>

            {/* Active Assigned Tasks */}
            <section className="bg-surface border border-border rounded-md overflow-hidden">
              <div className="px-gutter-md py-3 border-b border-border flex items-center gap-2">
                <Calendar className="w-4 h-4 text-primary" />
                <h2 className="font-title text-title-md text-on-surface">
                  Active Assigned Tasks ({activeWeekItems.length})
                </h2>
              </div>
              {activeWeekItems.length === 0 ? (
                <div className="p-4">
                  <EmptyState
                    title="No active upcoming tasks"
                    description="Check My Tasks to view completed items or create a new deliverable."
                  />
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {activeWeekItems.slice(0, 12).map((t) => (
                    <Link
                      key={t.id}
                      href={`/tasks/${t.id}`}
                      className="px-gutter-md py-3 flex items-center justify-between gap-3 hover:bg-surface-subtle"
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        <span className="font-mono text-mono-sm text-primary shrink-0">{t.key}</span>
                        <span className="font-body text-body-md text-on-surface truncate">{t.title}</span>
                        {isTaskCompletedLate(t) && <CompletedLateBadge />}
                      </div>
                      <span className="font-body text-body-sm text-text-secondary tabular-nums shrink-0 whitespace-nowrap">
                        {formatScheduleDateTimeAddis(t.dueAt, t.dueDate)}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Right Column: Recent Notifications */}
          <aside className="lg:col-span-4 bg-surface border border-border rounded-md overflow-hidden">
            <div className="px-gutter-md py-3 border-b border-border flex items-center justify-between">
              <h2 className="font-title text-title-md text-on-surface">Recent Notifications</h2>
              <Link href="/notifications" className="font-label text-label-sm text-primary hover:underline">
                See all
              </Link>
            </div>
            {notifications.length === 0 ? (
              <p className="p-4 font-body text-body-sm text-text-secondary">You have no notifications.</p>
            ) : (
              <div className="divide-y divide-border">
                {notifications.map((n) => {
                  const target = resolveNotificationHref(n);
                  return (
                    <div key={n.id} className={`p-gutter-md ${n.readAt ? '' : 'bg-primary-tint/15'}`}>
                      <div className="font-label text-label-md text-on-surface">{n.title}</div>
                      <p className="font-body text-body-sm text-text-secondary mt-0.5 whitespace-pre-wrap">
                        {n.body}
                      </p>
                      <div className="flex items-center justify-between gap-2 mt-1 text-label-sm text-text-muted">
                        <span>{formatTimestampAddis(n.createdAt)}</span>
                        {target && (
                          <Link href={target} className="text-primary hover:underline">
                            Open
                          </Link>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </aside>
        </div>
      )}

      <QuickWorkLogModal
        open={logOpen}
        onClose={() => setLogOpen(false)}
        defaultLogDate={prefillDate}
        defaultTaskId={prefillTaskId}
      />
    </AppShell>
  );
}
