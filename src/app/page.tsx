'use client';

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
import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useCurrentUser } from '@/components/hooks/useCurrentUser';
import { AppShell } from '@/components/layout/AppShell';
import { PriorityBadge, StatusBadge } from '@/components/ui/Badges';
import { QuickWorkLogModal } from '@/components/worklogs/QuickWorkLogModal';
import { useWmpStore } from '@/lib/store/wmpStore';
import {
  computeProjectHealth,
  formatWmpDate,
  isTaskDueSoon,
  isTaskOverdue,
  TODAY_ISO,
} from '@/lib/utils/format';
import { canUserAccessProject, canUserAccessTask } from '@/lib/utils/permissions';

export default function DashboardPage() {
  const { user } = useCurrentUser();
  const tasks = useWmpStore((s) => s.tasks);
  const projects = useWmpStore((s) => s.projects);
  const workLogs = useWmpStore((s) => s.workLogs);
  const auditLogs = useWmpStore((s) => s.auditLogs);
  const users = useWmpStore((s) => s.users);
  const [logModalOpen, setLogModalOpen] = useState(false);

  const visibleProjects = projects.filter((p) => canUserAccessProject(user, p));
  const visibleTasks = tasks.filter(
    (t) => !t.archived && canUserAccessTask(user, t, visibleProjects.find((p) => p.id === t.projectId))
  );
  const myTasks = visibleTasks.filter((t) =>
    t.assignees.some((a) => a.userId === user.id && a.status !== 'WITHDRAWN')
  );

  const completedCount = myTasks.filter((t) => t.statusCategory === 'DONE').length;
  const dueSoonTasks = myTasks.filter((t) => isTaskDueSoon(t));
  const overdueTasks = myTasks.filter((t) => isTaskOverdue(t));
  const hasLogToday = workLogs.some((w) => w.userId === user.id && w.logDate === TODAY_ISO);

  const focusTasks = myTasks.filter((t) => t.statusCategory !== 'DONE').slice(0, 4);

  const weeklyChartData = [
    { day: 'Mon', hours: 6.5 },
    { day: 'Tue', hours: 7.5 },
    { day: 'Wed', hours: 5.0 },
    { day: 'Thu', hours: 8.0 },
    { day: 'Fri', hours: hasLogToday ? 7.0 : 4.0 },
  ];

  return (
    <AppShell breadcrumb={['My Dashboard']}>
      {/* Page Heading & Local Time Zone */}
      <div className="flex flex-wrap items-end justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">
            Good morning, {user.fullName.split(' ')[0]}
          </h1>
          <p className="font-body text-body-md text-text-secondary mt-0.5">
            Here&apos;s what&apos;s happening with your work today.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded bg-surface border border-border text-text-secondary">
            <CalendarDays className="w-4 h-4 text-text-muted" />
            <span className="font-label text-label-md tabular-nums">
              Monday, {formatWmpDate(TODAY_ISO, user.calendarMode)} · EAT (UTC+3)
            </span>
          </div>
          {user.role !== 'VIEWER' && (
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

      {/* Overview Metrics */}
      <section aria-label="Workload overview" className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
        <Link href="/my-tasks" className="bg-surface border border-border hover:border-primary rounded-md p-gutter-md flex items-center justify-between transition-colors">
          <div>
            <span className="font-label text-label-md text-text-secondary block">My Tasks</span>
            <span className="font-headline text-display-md text-on-surface tabular-nums mt-1 block">
              {myTasks.length}
            </span>
          </div>
          <div className="w-9 h-9 rounded bg-surface-subtle flex items-center justify-center text-text-secondary">
            <Layers className="w-4 h-4" />
          </div>
        </Link>
        <Link href="/my-tasks?status=DONE" className="bg-surface border border-border hover:border-success rounded-md p-gutter-md flex items-center justify-between transition-colors">
          <div>
            <span className="font-label text-label-md text-text-secondary block">Completed</span>
            <span className="font-headline text-display-md text-success tabular-nums mt-1 block">
              {completedCount}
            </span>
          </div>
          <div className="w-9 h-9 rounded bg-success-tint flex items-center justify-center text-success">
            <CheckCircle2 className="w-4 h-4" />
          </div>
        </Link>
        <Link href="/my-work" className="bg-surface border border-border hover:border-warning rounded-md p-gutter-md flex items-center justify-between transition-colors">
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
        <Link href="/my-work" className="bg-surface border border-border hover:border-danger rounded-md p-gutter-md flex items-center justify-between transition-colors">
          <div>
            <span className="font-label text-label-md text-text-secondary block">Overdue</span>
            <span className="font-headline text-display-md text-danger tabular-nums mt-1 block">
              {overdueTasks.length}
            </span>
          </div>
          <div className="w-9 h-9 rounded bg-danger-tint flex items-center justify-center text-danger">
            <AlertCircle className="w-4 h-4" />
          </div>
        </Link>
      </section>

      {/* Work Log Reminder Banner (FR-LOG-05) */}
      {!hasLogToday && myTasks.length > 0 && (
        <section className="bg-surface border border-border rounded-md px-gutter-md py-3 flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-sm">
            <div className="w-8 h-8 rounded bg-primary-tint text-on-primary-tint flex items-center justify-center shrink-0">
              <ClipboardCheck className="w-4 h-4" />
            </div>
            <div>
              <span className="font-title text-title-sm text-on-surface block">Today&apos;s work log is still open</span>
              <span className="font-body text-body-sm text-text-secondary">
                Record your hours for {formatWmpDate(TODAY_ISO, user.calendarMode)} before end of day.
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setLogModalOpen(true)}
            className="inline-flex items-center gap-2 px-gutter-md py-2 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Log today&apos;s work</span>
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
                All assigned tasks are completed or none are scheduled today.
              </div>
            ) : (
              <div className="divide-y divide-border">
                {focusTasks.map((t) => {
                  const proj = visibleProjects.find((p) => p.id === t.projectId);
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
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="font-mono text-mono-sm text-text-secondary">{t.key}</span>
                          <span className="text-text-muted">·</span>
                          <span className="font-body text-body-sm text-text-secondary truncate">
                            {proj?.name ?? 'Project'}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <PriorityBadge priority={t.priority} />
                        <StatusBadge label={t.statusName} category={t.statusCategory} />
                        <span className="font-body text-body-sm text-text-secondary tabular-nums w-24 text-right">
                          {formatWmpDate(t.dueDate, user.calendarMode)}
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

          {/* My Weekly Workload Chart (Recharts) */}
          <section className="bg-surface border border-border rounded-md p-gutter-md">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="font-title text-title-md text-on-surface">My Workload &amp; Logged Hours</h2>
                <p className="font-body text-body-sm text-text-secondary">
                  Monday–Friday hours against {user.weeklyCapacityHours}h weekly capacity
                </p>
              </div>
              <Link href="/work-logs" className="font-label text-label-md text-primary hover:underline">
                Open Work Logs
              </Link>
            </div>
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklyChartData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7E9EE" vertical={false} />
                  <XAxis dataKey="day" tick={{ fontSize: 12, fill: '#606775' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 12, fill: '#606775' }} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Bar dataKey="hours" fill="#5146D8" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>

        {/* Right 4 Cols: Recent Projects & Activity */}
        <div className="xl:col-span-4 flex flex-col gap-gutter-lg">
          <section className="bg-surface border border-border rounded-md overflow-hidden">
            <div className="px-gutter-md py-3 border-b border-border flex items-center justify-between">
              <h2 className="font-title text-title-md text-on-surface">Recent Projects</h2>
              <Link href="/projects" className="font-label text-label-md text-primary hover:underline">
                All projects
              </Link>
            </div>
            <div className="divide-y divide-border">
              {visibleProjects.slice(0, 4).map((p) => {
                const pTasks = visibleTasks.filter((t) => t.projectId === p.id);
                const done = pTasks.filter((t) => t.statusCategory === 'DONE').length;
                const pct = pTasks.length > 0 ? Math.round((done / pTasks.length) * 100) : 0;
                const health = computeProjectHealth(pTasks, p.healthOverride);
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
                      <span>{p.category} · {health.replace('_', ' ')}</span>
                      <span className="tabular-nums">{done}/{pTasks.length} done</span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>

          <section className="bg-surface border border-border rounded-md overflow-hidden">
            <div className="px-gutter-md py-3 border-b border-border flex items-center justify-between">
              <h2 className="font-title text-title-md text-on-surface">Recent Activity</h2>
              <Link href="/activity" className="font-label text-label-md text-primary hover:underline">
                View feed
              </Link>
            </div>
            <div className="divide-y divide-border">
              {auditLogs.slice(0, 4).map((ev) => {
                const actor = users.find((u) => u.id === ev.userId);
                return (
                  <div key={ev.id} className="px-gutter-md py-2.5">
                    <div className="font-body text-body-sm text-on-surface">
                      <strong>{actor?.fullName ?? 'System'}</strong> · {ev.action.replaceAll('_', ' ').toLowerCase()}
                    </div>
                    <div className="font-mono text-label-sm text-text-muted mt-0.5">
                      via {ev.channel} · {ev.entity}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>

      <QuickWorkLogModal open={logModalOpen} onClose={() => setLogModalOpen(false)} />
    </AppShell>
  );
}
