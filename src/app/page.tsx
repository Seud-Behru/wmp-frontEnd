'use client';

import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FolderKanban,
  Layers,
  Plus,
} from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Legend, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { AppShell } from '@/components/layout/AppShell';
import { OverdueBadge, PriorityBadge, StatusBadge, TASK_STATUS_LABELS } from '@/components/ui/Badges';
import { QuickWorkLogModal } from '@/components/worklogs/QuickWorkLogModal';
import { ApiClientError } from '@/lib/api/client';
import { dashboardsApi } from '@/lib/api/dashboards';
import { resolveNotificationHref } from '@/lib/api/notifications';
import { projectsApi } from '@/lib/api/projects';
import { queryKeys } from '@/lib/api/queryKeys';
import {
  isTaskDueSoon,
  isTaskDueToday,
  isTaskOverdue,
  tasksApi,
  type ApiTask,
} from '@/lib/api/tasks';
import { worklogsApi } from '@/lib/api/worklogs';
import { canCreateTask as canCreateTaskPermission, requiresWorkLogApproval } from '@/lib/auth/permissions';
import { useAuthSession } from '@/lib/auth/tokenStore';
import {
  addDaysToIso,
  formatCalendarDate,
  formatScheduleDateTimeAddis,
  formatTimestampAddis,
  getTodayAddisIso,
  getWeekStartMondayIso,
} from '@/lib/utils/dates';

const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

export default function DashboardPage() {
  const authUser = useAuthSession((s) => s.user);
  const permissions = useAuthSession((s) => s.permissions);
  const canCreateTask = canCreateTaskPermission(permissions);

  const [logModalOpen, setLogModalOpen] = useState(false);

  const todayIso = getTodayAddisIso();
  const weekStart = getWeekStartMondayIso(todayIso);
  const weekEnd = addDaysToIso(weekStart, 4);

  const dashboardQuery = useQuery({
    queryKey: queryKeys.dashboardMe,
    queryFn: () => dashboardsApi.getMe(),
    enabled: Boolean(authUser),
  });

  const myTasksAllQuery = useQuery({
    queryKey: queryKeys.myTasks({ view: 'all', page: 1, pageSize: 100 }),
    queryFn: () => tasksApi.listMyTasks({ view: 'all', page: 1, pageSize: 100 }),
    enabled: Boolean(authUser),
  });

  const myLogsQuery = useQuery({
    queryKey: queryKeys.myWorkLogs({ from: weekStart, to: weekEnd, page: 1, pageSize: 100 }),
    queryFn: () => worklogsApi.listMine({ from: weekStart, to: weekEnd, page: 1, pageSize: 100 }),
    enabled: Boolean(authUser),
  });

  const projectsQuery = useQuery({
    queryKey: queryKeys.projects({ page: 1, pageSize: 4, status: 'ACTIVE' }),
    queryFn: () => projectsApi.list({ page: 1, pageSize: 4, status: 'ACTIVE' }),
    enabled: Boolean(authUser),
  });

  const weeklyChartData = useMemo(() => {
    const logs = myLogsQuery.data?.items ?? [];
    return WEEKDAY_LABELS.map((day, idx) => {
      const targetIso = addDaysToIso(weekStart, idx);
      const dayLogs = logs.filter((l) => l.logDate?.slice(0, 10) === targetIso);
      const approved = dayLogs
        .filter((l) => (l.approvalStatus ?? 'APPROVED').toUpperCase() === 'APPROVED')
        .reduce((sum, l) => sum + (l.hours ?? 0), 0);
      const awaitingReview = dayLogs
        .filter((l) => (l.approvalStatus ?? '').toUpperCase() === 'PENDING_REVIEW')
        .reduce((sum, l) => sum + (l.hours ?? 0), 0);
      return {
        day,
        approved: Number(approved.toFixed(2)),
        awaitingReview: Number(awaitingReview.toFixed(2)),
      };
    });
  }, [myLogsQuery.data, weekStart]);

  const dashboard = dashboardQuery.data;
  const kpis = dashboard?.kpis;
  const approvedHours = Number((dashboard?.approvedHours ?? kpis?.approvedHours ?? 0).toFixed(2));
  const awaitingReviewHours = Number(
    (dashboard?.awaitingReviewHours ?? kpis?.awaitingReviewHours ?? 0).toFixed(2)
  );
  const weeklyApprovedTotal = useMemo(
    () => Number(weeklyChartData.reduce((sum, d) => sum + d.approved, 0).toFixed(2)),
    [weeklyChartData]
  );
  const weeklyAwaitingTotal = useMemo(
    () => Number(weeklyChartData.reduce((sum, d) => sum + d.awaitingReview, 0).toFixed(2)),
    [weeklyChartData]
  );
  const requiresApproval = requiresWorkLogApproval(permissions);
  const showAwaitingReview = requiresApproval || awaitingReviewHours > 0 || weeklyAwaitingTotal > 0;
  const recentNotifications = useMemo(() => dashboard?.recentNotifications ?? [], [dashboard]);
  const recentProjects = useMemo(() => projectsQuery.data?.items ?? [], [projectsQuery.data]);

  const hasTaskList = Boolean(myTasksAllQuery.data?.items);
  const activeMyTasks = useMemo<ApiTask[]>(() => {
    if (myTasksAllQuery.data?.items) {
      return myTasksAllQuery.data.items.filter((t) => !t.archivedAt);
    }
    return (dashboard?.myTasks ?? []) as ApiTask[];
  }, [myTasksAllQuery.data, dashboard]);

  const overdueTasks = useMemo(() => {
    if (hasTaskList) {
      return activeMyTasks.filter((t) => isTaskOverdue(t));
    }
    return ((dashboard?.overdueTasks ?? []) as ApiTask[]).filter((t) => isTaskOverdue(t));
  }, [hasTaskList, activeMyTasks, dashboard]);

  const dueSoonTasks = useMemo(() => {
    if (hasTaskList) {
      return activeMyTasks.filter((t) => !isTaskOverdue(t) && isTaskDueSoon(t));
    }
    return ((dashboard?.dueSoonTasks ?? []) as ApiTask[]).filter((t) => !isTaskOverdue(t) && isTaskDueSoon(t));
  }, [hasTaskList, activeMyTasks, dashboard]);

  const dueTodayTasks = useMemo(
    () => activeMyTasks.filter((t) => !isTaskOverdue(t) && isTaskDueToday(t)),
    [activeMyTasks]
  );

  const focusTasks = useMemo(() => {
    const seen = new Set<string>();
    const combined = [...overdueTasks, ...dueTodayTasks, ...dueSoonTasks, ...activeMyTasks].filter((t) => {
      if (!t.id || seen.has(t.id) || t.status === 'DONE') return false;
      seen.add(t.id);
      return true;
    });
    return combined.slice(0, 5);
  }, [overdueTasks, dueTodayTasks, dueSoonTasks, activeMyTasks]);

  const overdueIdSet = useMemo(
    () => new Set(overdueTasks.map((t) => t.id).filter((id): id is string => Boolean(id))),
    [overdueTasks]
  );

  const firstName = (authUser?.fullName || 'there').split(' ')[0];
  const weeklyCap = 40;
  const missingDaysCount = dashboard?.missingLogDaysCount ?? 0;

  return (
    <AppShell breadcrumb={['My Dashboard']}>
      {/* Page Heading & Local Time Zone */}
      <div className="flex flex-wrap items-end justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">
            Good day, {firstName}
          </h1>
          <p className="font-body text-body-md text-text-secondary mt-0.5">
            Here&apos;s what&apos;s happening with your work today.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded bg-surface border border-border text-text-secondary">
            <CalendarDays className="w-4 h-4 text-text-muted" />
            <span className="font-label text-label-md tabular-nums">
              {formatCalendarDate(todayIso)} · EAT (UTC+3)
            </span>
          </div>
          {canCreateTask && (
            <Link
              href="/tasks/new"
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md"
            >
              <Plus className="w-4 h-4" />
              <span>Create task</span>
            </Link>
          )}
        </div>
      </div>

      {dashboardQuery.isLoading ? (
        <LoadingState message="Loading your dashboard..." />
      ) : dashboardQuery.isError ? (
        <EmptyState
          title="Could not load personal dashboard"
          description={
            dashboardQuery.error instanceof ApiClientError
              ? dashboardQuery.error.title
              : 'An error occurred while loading dashboard data.'
          }
          action={
            <button
              type="button"
              onClick={() => dashboardQuery.refetch()}
              className="h-9 px-4 rounded bg-primary text-on-primary font-label text-label-md"
            >
              Try again
            </button>
          }
        />
      ) : (
        <>
          {/* Overview Metrics */}
          <section aria-label="Workload overview" className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
            <Link
              href="/my-tasks"
              className="bg-surface border border-border hover:border-primary rounded-md p-gutter-md flex items-center justify-between transition-colors"
            >
              <div>
                <span className="font-label text-label-md text-text-secondary block">My Tasks</span>
                <span className="font-headline text-display-md text-on-surface tabular-nums mt-1 block">
                  {kpis?.assignedTasks ?? activeMyTasks.length}
                </span>
              </div>
              <div className="w-9 h-9 rounded bg-surface-subtle flex items-center justify-center text-text-secondary">
                <Layers className="w-4 h-4" />
              </div>
            </Link>
            <Link
              href="/my-tasks"
              className="bg-surface border border-border hover:border-success rounded-md p-gutter-md flex items-center justify-between transition-colors"
            >
              <div>
                <span className="font-label text-label-md text-text-secondary block">Completed</span>
                <span className="font-headline text-display-md text-success tabular-nums mt-1 block">
                  {kpis?.completedTasks ?? 0}
                </span>
              </div>
              <div className="w-9 h-9 rounded bg-success-tint flex items-center justify-center text-success">
                <CheckCircle2 className="w-4 h-4" />
              </div>
            </Link>
            <Link
              href="/my-work"
              className="bg-surface border border-border hover:border-warning rounded-md p-gutter-md flex items-center justify-between transition-colors"
            >
              <div>
                <span className="font-label text-label-md text-text-secondary block">Due Soon</span>
                <span className="font-headline text-display-md text-warning tabular-nums mt-1 block">
                  {dueSoonTasks.length}
                </span>
              </div>
              <div className="w-9 h-9 rounded bg-warning-tint flex items-center justify-center text-warning">
                <Clock className="w-4 h-4" />
              </div>
            </Link>
            <Link
              href="/my-tasks"
              className="bg-surface border border-border hover:border-danger rounded-md p-gutter-md flex items-center justify-between transition-colors"
            >
              <div>
                <span className="font-label text-label-md text-text-secondary block">Overdue</span>
                <span className="font-headline text-display-md text-danger tabular-nums mt-1 block">
                  {hasTaskList ? overdueTasks.length : (kpis?.overdueTasks ?? overdueTasks.length)}
                </span>
              </div>
              <div className="w-9 h-9 rounded bg-danger-tint flex items-center justify-center text-danger">
                <AlertCircle className="w-4 h-4" />
              </div>
            </Link>
          </section>

          {/* Hours Summary */}
          <section aria-label="Hours summary" className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <Link
              href="/work-logs"
              className="bg-surface border border-border hover:border-primary rounded-md px-gutter-md py-3 flex items-center justify-between transition-colors"
            >
              <div>
                <span className="font-label text-label-md text-text-secondary block">Approved hours</span>
                <span className="font-headline text-headline-lg text-on-surface tabular-nums mt-0.5 block">
                  {approvedHours}h
                </span>
              </div>
              <span className="font-label text-label-sm px-2.5 py-1 rounded-full bg-success-tint text-on-success-tint">
                This week: {weeklyApprovedTotal}h
              </span>
            </Link>
            {showAwaitingReview && (
              <Link
                href="/work-logs"
                className="bg-surface border border-border hover:border-warning rounded-md px-gutter-md py-3 flex items-center justify-between transition-colors"
              >
                <div>
                  <span className="font-label text-label-md text-text-secondary block">Awaiting review</span>
                  <span className="font-headline text-headline-lg text-warning tabular-nums mt-0.5 block">
                    {awaitingReviewHours}h
                  </span>
                </div>
                <span className="font-label text-label-sm px-2.5 py-1 rounded-full bg-warning-tint text-on-warning-tint">
                  This week: {weeklyAwaitingTotal}h
                </span>
              </Link>
            )}
          </section>

          {/* Work Log Reminder Banner */}
          {missingDaysCount > 0 && (
            <section className="bg-surface border border-border rounded-md px-gutter-md py-3 flex flex-wrap items-center justify-between gap-gutter-md">
              <div className="flex items-center gap-gutter-sm">
                <div className="w-8 h-8 rounded bg-primary-tint text-on-primary-tint flex items-center justify-center shrink-0">
                  <ClipboardCheck className="w-4 h-4" />
                </div>
                <div>
                  <span className="font-title text-title-sm text-on-surface block">
                    {missingDaysCount} working day(s) missing work logs
                  </span>
                  <span className="font-body text-body-sm text-text-secondary">
                    Record your hours for {formatCalendarDate(todayIso)} and any open working days.
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLogModalOpen(true)}
                className="inline-flex items-center gap-2 px-gutter-md py-2 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Log work</span>
              </button>
            </section>
          )}

          {/* Two-column workspace */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-gutter-lg items-start">
            <div className="xl:col-span-8 flex flex-col gap-gutter-lg">
              {/* Today's Focus */}
              <section className="bg-surface border border-border rounded-md overflow-hidden">
                <div className="px-gutter-md py-3 border-b border-border flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <h2 className="font-title text-title-md text-on-surface">Today&apos;s Focus</h2>
                    <span className="font-label text-label-sm bg-surface-subtle text-text-secondary px-2 py-0.5 rounded-full tabular-nums">
                      {focusTasks.length} tasks
                    </span>
                  </div>
                  <Link href="/my-tasks" className="font-label text-label-md text-primary hover:underline">
                    View all tasks
                  </Link>
                </div>

                {focusTasks.length === 0 ? (
                  <div className="p-6 text-center text-body-sm text-text-secondary">
                    All assigned tasks are completed or none are scheduled yet.
                  </div>
                ) : (
                  <div className="divide-y divide-border">
                    {focusTasks.map((t) => {
                      const isOverdue = Boolean(t.id && overdueIdSet.has(t.id));
                      return (
                        <div
                          key={t.id}
                          className="px-gutter-md py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-gutter-md hover:bg-surface-subtle transition-colors"
                        >
                          <div className="min-w-0">
                            <Link
                              href={`/tasks/${t.id}`}
                              className="font-title text-title-sm text-on-surface hover:text-primary block truncate"
                            >
                              {t.title}
                            </Link>
                            <div className="flex flex-wrap items-center gap-2 mt-0.5">
                              <span className="font-mono text-mono-sm text-text-secondary">{t.key}</span>
                              {isOverdue && <OverdueBadge />}
                            </div>
                          </div>
                          <div className="flex items-center gap-2.5 shrink-0">
                            <PriorityBadge priority={t.priority} />
                            <StatusBadge
                              label={TASK_STATUS_LABELS[t.status ?? 'TODO'] ?? t.status}
                              category={t.status}
                            />
                            <span className="font-body text-body-sm text-text-secondary tabular-nums whitespace-nowrap text-right">
                              {formatScheduleDateTimeAddis(t.dueAt, t.dueDate)}
                            </span>
                            <Link
                              href={`/tasks/${t.id}`}
                              className="px-2.5 py-1 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-md text-on-surface"
                            >
                              Open
                            </Link>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* My Weekly Logged Hours Chart */}
              <section className="bg-surface border border-border rounded-md p-gutter-md">
                <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
                  <div>
                    <h2 className="font-title text-title-md text-on-surface">
                      My Weekly Hours ({formatCalendarDate(weekStart)} – {formatCalendarDate(weekEnd)})
                    </h2>
                    <p className="font-body text-body-sm text-text-secondary">
                      Approved: <strong className="text-on-surface">{weeklyApprovedTotal}h</strong>
                      {showAwaitingReview && (
                        <>
                          {' '}· Awaiting review:{' '}
                          <strong className="text-warning">{weeklyAwaitingTotal}h</strong>
                        </>
                      )}{' '}
                      (against {weeklyCap}h weekly capacity)
                    </p>
                  </div>
                  <Link href="/work-logs" className="font-label text-label-md text-primary hover:underline">
                    Open Work Logs
                  </Link>
                </div>
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={weeklyChartData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E7E9EE" vertical={false} />
                      <XAxis dataKey="day" tick={{ fontSize: 12, fill: '#606775' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 12, fill: '#606775' }} axisLine={false} tickLine={false} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Bar
                        dataKey="approved"
                        name="Approved (h)"
                        stackId="hours"
                        fill="#5146D8"
                        radius={showAwaitingReview ? [0, 0, 0, 0] : [4, 4, 0, 0]}
                      />
                      {showAwaitingReview && (
                        <Bar
                          dataKey="awaitingReview"
                          name="Awaiting review (h)"
                          stackId="hours"
                          fill="#D97706"
                          radius={[4, 4, 0, 0]}
                        />
                      )}
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>
            </div>

            {/* Right 4 Cols: Recent Projects & Notifications */}
            <div className="xl:col-span-4 flex flex-col gap-gutter-lg">
              <section className="bg-surface border border-border rounded-md overflow-hidden">
                <div className="px-gutter-md py-3 border-b border-border flex items-center justify-between">
                  <h2 className="font-title text-title-md text-on-surface">Recent Projects</h2>
                  <Link href="/projects" className="font-label text-label-md text-primary hover:underline">
                    All projects
                  </Link>
                </div>
                {recentProjects.length === 0 ? (
                  <p className="p-4 text-body-sm text-text-secondary">No active projects found.</p>
                ) : (
                  <div className="divide-y divide-border">
                    {recentProjects.map((p) => {
                      const pct = Math.round(p.percentComplete ?? 0);
                      return (
                        <Link
                          key={p.id}
                          href={`/projects/${p.id}`}
                          className="block px-gutter-md py-3 hover:bg-surface-subtle transition-colors"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-2 min-w-0">
                              <FolderKanban className="w-4 h-4 text-primary shrink-0" />
                              <span className="font-title text-title-sm text-on-surface truncate">{p.name}</span>
                            </span>
                            <span className="font-mono text-mono-sm text-text-secondary tabular-nums">{pct}%</span>
                          </div>
                          <div className="mt-1.5 flex items-center justify-between text-label-sm text-text-secondary">
                            <span>{p.key} · {p.completedTaskCount ?? 0}/{p.taskCount ?? 0} done</span>
                            <span className="tabular-nums">{p.status}</span>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className="bg-surface border border-border rounded-md overflow-hidden">
                <div className="px-gutter-md py-3 border-b border-border flex items-center justify-between">
                  <h2 className="font-title text-title-md text-on-surface">
                    Recent Notifications ({dashboard?.unreadNotificationsCount ?? 0} unread)
                  </h2>
                  <Link href="/notifications" className="font-label text-label-md text-primary hover:underline">
                    Inbox
                  </Link>
                </div>
                {recentNotifications.length === 0 ? (
                  <p className="p-4 text-body-sm text-text-secondary">You have no recent notifications.</p>
                ) : (
                  <div className="divide-y divide-border">
                    {recentNotifications.slice(0, 5).map((ev) => {
                      const href = resolveNotificationHref({
                        entityType: ev.entityType,
                        entityId: ev.entityId,
                      });
                      return (
                        <div key={ev.id} className="px-gutter-md py-2.5">
                          <div className="font-title text-title-sm text-on-surface">{ev.title}</div>
                          <p className="font-body text-body-sm text-text-secondary mt-0.5 line-clamp-2">
                            {ev.body}
                          </p>
                          <div className="flex items-center justify-between gap-2 font-mono text-label-sm text-text-muted mt-1">
                            <span>{formatTimestampAddis(ev.createdAt)}</span>
                            {href && (
                              <Link href={href} className="text-primary hover:underline font-label">
                                Open
                              </Link>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          </div>
        </>
      )}

      <QuickWorkLogModal open={logModalOpen} onClose={() => setLogModalOpen(false)} />
    </AppShell>
  );
}
