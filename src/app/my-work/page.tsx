'use client';

import { AlertCircle, Calendar, CheckCircle2, Clock, Plus } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useCurrentUser } from '@/components/hooks/useCurrentUser';
import { AppShell } from '@/components/layout/AppShell';
import { PriorityBadge, StatusBadge } from '@/components/ui/Badges';
import { QuickWorkLogModal } from '@/components/worklogs/QuickWorkLogModal';
import { useWmpStore } from '@/lib/store/wmpStore';
import { formatWmpDate, isTaskDueSoon, isTaskOverdue, TODAY_ISO } from '@/lib/utils/format';

export default function MyWorkPage() {
  const { user } = useCurrentUser();
  const tasks = useWmpStore((s) => s.tasks);
  const workLogs = useWmpStore((s) => s.workLogs);
  const notifications = useWmpStore((s) => s.notifications);
  const [logOpen, setLogOpen] = useState(false);

  const myTasks = tasks.filter(
    (t) => !t.archived && t.assignees.some((a) => a.userId === user.id && a.status !== 'WITHDRAWN')
  );
  const overdue = myTasks.filter((t) => isTaskOverdue(t));
  const blockers = myTasks.filter((t) => t.statusCategory === 'BLOCKED');
  const todayItems = myTasks.filter((t) => t.statusCategory !== 'DONE' && (t.dueDate === TODAY_ISO || isTaskDueSoon(t)));
  const thisWeekItems = myTasks.filter((t) => t.statusCategory !== 'DONE' && !overdue.includes(t));

  const missingDays = ['2026-11-27', '2026-11-30'].filter(
    (d) => !workLogs.some((w) => w.userId === user.id && w.logDate === d)
  );

  return (
    <AppShell breadcrumb={['My Work']}>
      <div className="flex flex-wrap items-start justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">My Work</h1>
          <p className="font-body text-body-sm text-text-secondary mt-0.5">
            Today, this week, overdue items, blockers, and missing work logs (FR-VEW-05).
          </p>
        </div>
        <button
          type="button"
          onClick={() => setLogOpen(true)}
          className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md"
        >
          <Plus className="w-4 h-4" />
          <span>Log Work</span>
        </button>
      </div>

      {/* Missing Work Logs Alert */}
      {missingDays.length > 0 && myTasks.length > 0 && (
        <div className="rounded-md border border-warning bg-warning-tint px-gutter-md py-3 flex flex-wrap items-center justify-between gap-3 text-on-warning-tint">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 shrink-0" />
            <span className="font-label text-label-md">
              Missing Work Logs detected for: {missingDays.map((d) => formatWmpDate(d, user.calendarMode)).join(', ')} (FR-LOG-05).
            </span>
          </div>
          <button
            type="button"
            onClick={() => setLogOpen(true)}
            className="px-3 py-1 rounded bg-surface border border-warning text-on-surface font-label text-label-sm"
          >
            Fill missing log
          </button>
        </div>
      )}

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
                  <Link key={t.id} href={`/tasks/${t.id}`} className="px-gutter-md py-3 flex items-center justify-between gap-3 hover:bg-surface-subtle">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-mono-sm text-primary">{t.key}</span>
                        <span className="font-title text-title-sm text-on-surface truncate">{t.title}</span>
                      </div>
                      <span className="font-body text-body-sm text-danger">
                        {t.statusCategory === 'BLOCKED' ? 'Blocked' : `Overdue · Due ${formatWmpDate(t.dueDate, user.calendarMode)}`}
                      </span>
                    </div>
                    <StatusBadge label={t.statusName} category={t.statusCategory} />
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* Today's Work */}
          <section className="bg-surface border border-border rounded-md overflow-hidden">
            <div className="px-gutter-md py-3 border-b border-border flex items-center justify-between">
              <h2 className="font-title text-title-md text-on-surface">Today&apos;s Work ({todayItems.length})</h2>
              <span className="font-label text-label-sm text-text-secondary">Due within 3 days</span>
            </div>
            <div className="divide-y divide-border">
              {todayItems.length === 0 ? (
                <div className="p-5 text-body-sm text-text-secondary flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-success" /> No urgent deadlines due today.
                </div>
              ) : (
                todayItems.map((t) => (
                  <Link key={t.id} href={`/tasks/${t.id}`} className="px-gutter-md py-3 flex items-center justify-between gap-3 hover:bg-surface-subtle">
                    <div className="min-w-0">
                      <span className="font-mono text-mono-sm text-primary mr-2">{t.key}</span>
                      <span className="font-title text-title-sm text-on-surface">{t.title}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <PriorityBadge priority={t.priority} />
                      <StatusBadge label={t.statusName} category={t.statusCategory} />
                    </div>
                  </Link>
                ))
              )}
            </div>
          </section>

          {/* This Week */}
          <section className="bg-surface border border-border rounded-md overflow-hidden">
            <div className="px-gutter-md py-3 border-b border-border flex items-center gap-2">
              <Calendar className="w-4 h-4 text-primary" />
              <h2 className="font-title text-title-md text-on-surface">This Week ({thisWeekItems.length})</h2>
            </div>
            <div className="divide-y divide-border">
              {thisWeekItems.map((t) => (
                <Link key={t.id} href={`/tasks/${t.id}`} className="px-gutter-md py-3 flex items-center justify-between gap-3 hover:bg-surface-subtle">
                  <div className="min-w-0">
                    <span className="font-mono text-mono-sm text-primary mr-2">{t.key}</span>
                    <span className="font-body text-body-md text-on-surface">{t.title}</span>
                  </div>
                  <span className="font-body text-body-sm text-text-secondary tabular-nums">
                    {formatWmpDate(t.dueDate, user.calendarMode)}
                  </span>
                </Link>
              ))}
            </div>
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
          <div className="divide-y divide-border">
            {notifications.slice(0, 5).map((n) => (
              <div key={n.id} className="p-gutter-md">
                <div className="font-label text-label-md text-on-surface">{n.title}</div>
                <p className="font-body text-body-sm text-text-secondary mt-0.5">{n.body}</p>
              </div>
            ))}
          </div>
        </aside>
      </div>

      <QuickWorkLogModal open={logOpen} onClose={() => setLogOpen(false)} />
    </AppShell>
  );
}
