'use client';

import { Calendar, Clock, Download, Play, Plus, Square } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useCurrentUser } from '@/components/hooks/useCurrentUser';
import { AppShell } from '@/components/layout/AppShell';
import { QuickWorkLogModal } from '@/components/worklogs/QuickWorkLogModal';
import { useWmpStore } from '@/lib/store/wmpStore';
import { formatWmpDate } from '@/lib/utils/format';

const WEEK_DATES = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'];

export default function WorkLogsPage() {
  const { user } = useCurrentUser();
  const workLogs = useWmpStore((s) => s.workLogs);
  const tasks = useWmpStore((s) => s.tasks);
  const users = useWmpStore((s) => s.users);
  const periodStatus = useWmpStore((s) => s.evaluationPeriodStatus);

  const [logOpen, setLogOpen] = useState(false);
  const [timerRunning, setTimerRunning] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [scopeUserId, setScopeUserId] = useState<string>('ALL');

  useEffect(() => {
    if (!timerRunning) return;
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [timerRunning]);

  const isLead = user.role === 'OWNER' || user.role === 'ADMIN' || user.role === 'MANAGER' || user.role === 'TEAM_LEAD';
  const visibleLogs = workLogs.filter((w) => {
    if (!isLead) return w.userId === user.id;
    return scopeUserId === 'ALL' ? true : w.userId === scopeUserId;
  });

  const exportCsv = () => {
    const rows = [
      ['Date', 'User', 'Task', 'Hours', 'Status', 'Channel', 'Activity'],
      ...visibleLogs.map((w) => {
        const u = users.find((x) => x.id === w.userId)?.fullName ?? w.userId;
        const t = tasks.find((x) => x.id === w.taskId)?.key ?? w.taskId;
        return [w.logDate, u, t, String(w.hours), w.statusUpdate, w.channel, `"${w.activity.replace(/"/g, '""')}"`];
      }),
    ];
    const blob = new Blob([rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'wmp_work_logs.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AppShell breadcrumb={['Work Logs']}>
      <div className="flex flex-wrap items-start justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Work Logs &amp; Time Tracking</h1>
          <p className="font-body text-body-sm text-text-secondary mt-0.5">
            Daily work logs (0.25h steps, 24h max/day, assignees only per BR-05) · Period: <strong>{periodStatus}</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Start/Stop Timer (FR-LOG-08) */}
          <div className="inline-flex items-center gap-2 h-9 px-3 rounded border border-border-strong bg-surface">
            <Clock className="w-4 h-4 text-primary" />
            <span className="font-mono text-mono-sm tabular-nums">
              {String(Math.floor(seconds / 3600)).padStart(2, '0')}:
              {String(Math.floor((seconds % 3600) / 60)).padStart(2, '0')}:
              {String(seconds % 60).padStart(2, '0')}
            </span>
            <button
              type="button"
              onClick={() => setTimerRunning((r) => !r)}
              className="text-primary hover:underline font-label text-label-sm inline-flex items-center gap-1"
            >
              {timerRunning ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{timerRunning ? 'Stop' : 'Start timer'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-md"
          >
            <Download className="w-4 h-4" /> Export CSV
          </button>

          {user.role !== 'VIEWER' && (
            <button
              type="button"
              onClick={() => setLogOpen(true)}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md"
            >
              <Plus className="w-4 h-4" /> Log work
            </button>
          )}
        </div>
      </div>

      {/* Week Calendar Strip */}
      <section className="bg-surface border border-border rounded-md p-gutter-md">
        <div className="flex items-center gap-2 mb-3">
          <Calendar className="w-4 h-4 text-primary" />
          <h2 className="font-title text-title-sm text-on-surface">Week 49 Daily Coverage (Mon–Fri)</h2>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          {WEEK_DATES.map((d) => {
            const dayLogs = visibleLogs.filter((w) => w.logDate === d);
            const hrs = dayLogs.reduce((s, w) => s + w.hours, 0);
            return (
              <div key={d} className="p-3 rounded border border-border bg-background">
                <div className="font-mono text-label-sm text-text-secondary tabular-nums">
                  {formatWmpDate(d, user.calendarMode)}
                </div>
                <div className="font-headline text-headline-md text-on-surface tabular-nums mt-1">{hrs}h</div>
                <div className={`font-label text-label-sm mt-0.5 ${hrs > 0 ? 'text-success' : 'text-warning'}`}>
                  {hrs > 0 ? `${dayLogs.length} log(s)` : 'Missing'}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {isLead && (
        <div className="flex items-center gap-2">
          <label className="font-label text-label-md text-text-secondary">Filter member:</label>
          <select
            value={scopeUserId}
            onChange={(e) => setScopeUserId(e.target.value)}
            className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
          >
            <option value="ALL">All team members</option>
            {users.filter((u) => u.role !== 'GUEST' && u.role !== 'VIEWER').map((u) => (
              <option key={u.id} value={u.id}>
                {u.fullName}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Logs Table */}
      <section className="bg-surface border border-border rounded-md overflow-x-auto">
        <table className="w-full min-w-[760px] text-left border-collapse">
          <thead className="bg-surface-subtle border-b border-border">
            <tr>
              <th className="px-4 py-2.5 font-label text-label-sm text-text-secondary uppercase">Date</th>
              <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Person</th>
              <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Task</th>
              <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Activity</th>
              <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Hours</th>
              <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Channel</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border text-body-sm">
            {visibleLogs.map((w) => {
              const u = users.find((x) => x.id === w.userId);
              const t = tasks.find((x) => x.id === w.taskId);
              return (
                <tr key={w.id} className="hover:bg-surface-subtle/50">
                  <td className="px-4 py-3 font-mono text-mono-sm tabular-nums whitespace-nowrap">
                    {formatWmpDate(w.logDate, user.calendarMode)}
                  </td>
                  <td className="px-3 py-3 font-title text-title-sm text-on-surface whitespace-nowrap">
                    {u?.fullName}
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap">
                    <Link href={`/tasks/${w.taskId}`} className="font-mono text-mono-sm text-primary hover:underline">
                      {t?.key}
                    </Link>
                  </td>
                  <td className="px-3 py-3 text-on-surface">
                    {w.activity}
                    {w.blockers && (
                      <span className="block text-label-sm text-danger mt-0.5">Blocker: {w.blockers}</span>
                    )}
                  </td>
                  <td className="px-3 py-3 font-mono text-mono-sm tabular-nums">{w.hours}h</td>
                  <td className="px-3 py-3 font-mono text-label-sm text-text-secondary">{w.channel}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <QuickWorkLogModal open={logOpen} onClose={() => setLogOpen(false)} />
    </AppShell>
  );
}
