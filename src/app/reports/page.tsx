'use client';

import { Download } from 'lucide-react';
import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AppShell } from '@/components/layout/AppShell';
import { useWmpStore } from '@/lib/store/wmpStore';
import { isTaskOverdue } from '@/lib/utils/format';

const TREND_DATA = [
  { week: 'W45', throughput: 14, onTimeRate: 84 },
  { week: 'W46', throughput: 18, onTimeRate: 87 },
  { week: 'W47', throughput: 21, onTimeRate: 89 },
  { week: 'W48', throughput: 24, onTimeRate: 91 },
];

export default function ReportsAndAnalyticsPage() {
  const tasks = useWmpStore((s) => s.tasks);
  const projects = useWmpStore((s) => s.projects);
  const workLogs = useWmpStore((s) => s.workLogs);

  const [reportEntity, setReportEntity] = useState<'TASKS' | 'WORK_LOGS' | 'PROJECTS'>('TASKS');
  const [groupBy, setGroupBy] = useState<'PROJECT' | 'STATUS' | 'PRIORITY'>('PROJECT');

  const activeTasks = tasks.filter((t) => !t.archived);
  const doneCount = activeTasks.filter((t) => t.statusCategory === 'DONE').length;
  const overdueCount = activeTasks.filter((t) => isTaskOverdue(t)).length;
  const blockedCount = activeTasks.filter((t) => t.statusCategory === 'BLOCKED').length;

  const groupedSummary = (() => {
    const map = new Map<string, number>();
    activeTasks.forEach((t) => {
      const k =
        groupBy === 'PROJECT'
          ? projects.find((p) => p.id === t.projectId)?.key ?? t.projectId
          : groupBy === 'STATUS'
          ? t.statusName
          : t.priority;
      map.set(k, (map.get(k) ?? 0) + 1);
    });
    return Array.from(map.entries()).map(([name, count]) => ({ name, count }));
  })();

  const exportCsv = () => {
    const rows = [
      ['Group', 'Count'],
      ...groupedSummary.map((r) => [r.name, String(r.count)]),
    ];
    const blob = new Blob([rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wmp_${reportEntity.toLowerCase()}_report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AppShell breadcrumb={['Reports & KPIs']}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Organization Performance &amp; Reports</h1>
          <p className="font-body text-body-sm text-text-secondary mt-0.5">
            Standard KPIs (FR-DSH-04) and interactive Report Builder with CSV/Excel-ready export (FR-DSH-05, FR-DSH-07).
          </p>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md"
        >
          <Download className="w-4 h-4" /> Export CSV
        </button>
      </div>

      {/* Standard KPI Strip (FR-DSH-04) */}
      <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-surface border border-border rounded-md p-3">
          <span className="font-label text-label-sm text-text-secondary block">On-time Delivery</span>
          <span className="font-headline text-headline-lg text-success tabular-nums">91%</span>
        </div>
        <div className="bg-surface border border-border rounded-md p-3">
          <span className="font-label text-label-sm text-text-secondary block">Median Cycle Time</span>
          <span className="font-headline text-headline-lg text-on-surface tabular-nums">3.4d</span>
        </div>
        <div className="bg-surface border border-border rounded-md p-3">
          <span className="font-label text-label-sm text-text-secondary block">Throughput / wk</span>
          <span className="font-headline text-headline-lg text-primary tabular-nums">{doneCount + 22}</span>
        </div>
        <div className="bg-surface border border-border rounded-md p-3">
          <span className="font-label text-label-sm text-text-secondary block">Overdue Ratio</span>
          <span className="font-headline text-headline-lg text-danger tabular-nums">
            {activeTasks.length ? Math.round((overdueCount / activeTasks.length) * 100) : 0}%
          </span>
        </div>
        <div className="bg-surface border border-border rounded-md p-3">
          <span className="font-label text-label-sm text-text-secondary block">Blocked Ratio</span>
          <span className="font-headline text-headline-lg text-warning tabular-nums">
            {activeTasks.length ? Math.round((blockedCount / activeTasks.length) * 100) : 0}%
          </span>
        </div>
        <div className="bg-surface border border-border rounded-md p-3">
          <span className="font-label text-label-sm text-text-secondary block">Logged Hours</span>
          <span className="font-headline text-headline-lg text-on-surface tabular-nums">
            {workLogs.reduce((s, w) => s + w.hours, 0)}h
          </span>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <section className="lg:col-span-6 bg-surface border border-border rounded-md p-gutter-md">
          <h2 className="font-title text-title-md text-on-surface mb-3">Section A — Organizational Delivery Trend</h2>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={TREND_DATA} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E7E9EE" />
                <XAxis dataKey="week" tick={{ fontSize: 12, fill: '#606775' }} />
                <YAxis tick={{ fontSize: 12, fill: '#606775' }} />
                <Tooltip />
                <Line type="monotone" dataKey="onTimeRate" name="On-time %" stroke="#15803D" strokeWidth={2} />
                <Line type="monotone" dataKey="throughput" name="Throughput" stroke="#5146D8" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Report Builder Preview (FR-DSH-05) */}
        <section className="lg:col-span-6 bg-surface border border-border rounded-md p-gutter-md flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-title text-title-md text-on-surface">Report Builder</h2>
            <div className="flex items-center gap-2">
              <select
                value={reportEntity}
                onChange={(e) => setReportEntity(e.target.value as 'TASKS' | 'WORK_LOGS' | 'PROJECTS')}
                className="h-8 px-2 rounded border border-border-strong bg-surface text-label-sm"
              >
                <option value="TASKS">Entity: Tasks</option>
                <option value="WORK_LOGS">Entity: Work Logs</option>
                <option value="PROJECTS">Entity: Projects</option>
              </select>
              <select
                value={groupBy}
                onChange={(e) => setGroupBy(e.target.value as 'PROJECT' | 'STATUS' | 'PRIORITY')}
                className="h-8 px-2 rounded border border-border-strong bg-surface text-label-sm"
              >
                <option value="PROJECT">Group: Project</option>
                <option value="STATUS">Group: Status</option>
                <option value="PRIORITY">Group: Priority</option>
              </select>
            </div>
          </div>

          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={groupedSummary} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E7E9EE" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#606775' }} />
                <YAxis tick={{ fontSize: 12, fill: '#606775' }} />
                <Tooltip />
                <Bar dataKey="count" fill="#5146D8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
