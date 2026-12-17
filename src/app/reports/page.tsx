'use client';

import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { ForbiddenState } from '@/components/feedback/ForbiddenState';
import { AppShell } from '@/components/layout/AppShell';
import { TASK_STATUS_LABELS } from '@/components/ui/Badges';
import { ApiClientError } from '@/lib/api/client';
import { dashboardsApi } from '@/lib/api/dashboards';
import { projectsApi } from '@/lib/api/projects';
import { queryKeys } from '@/lib/api/queryKeys';
import { isTaskOverdue, tasksApi } from '@/lib/api/tasks';
import { worklogsApi } from '@/lib/api/worklogs';
import { canViewReports } from '@/lib/auth/permissions';
import { useAuthSession } from '@/lib/auth/tokenStore';

function sanitizeCsvCell(val: string): string {
  const neutralized = /^[=+\-@\t\r]/.test(val) ? `'${val}` : val;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export default function ReportsAndAnalyticsPage() {
  const permissions = useAuthSession((s) => s.permissions);
  const canRead = canViewReports(permissions);

  const [selectedProjectId, setSelectedProjectId] = useState('ALL');
  const [reportEntity, setReportEntity] = useState<'TASKS' | 'WORK_LOGS' | 'PROJECTS'>('TASKS');
  const [groupBy, setGroupBy] = useState<'PROJECT' | 'STATUS' | 'PRIORITY'>('PROJECT');

  const projectsQuery = useQuery({
    queryKey: queryKeys.projects({ page: 1, pageSize: 100 }),
    queryFn: () => projectsApi.list({ page: 1, pageSize: 100 }),
    enabled: canRead,
  });

  const tasksQuery = useQuery({
    queryKey: queryKeys.tasks({
      projectId: selectedProjectId !== 'ALL' ? selectedProjectId : undefined,
      page: 1,
      pageSize: 100,
    }),
    queryFn: () =>
      tasksApi.list({
        projectId: selectedProjectId !== 'ALL' ? selectedProjectId : undefined,
        page: 1,
        pageSize: 100,
      }),
    enabled: canRead,
  });

  const worklogsQuery = useQuery({
    queryKey: queryKeys.workLogs({ page: 1, pageSize: 100 }),
    queryFn: () => worklogsApi.list({ page: 1, pageSize: 100 }),
    enabled: canRead,
  });

  const projects = useMemo(() => projectsQuery.data?.items ?? [], [projectsQuery.data]);
  const activeTasks = useMemo(
    () => (tasksQuery.data?.items ?? []).filter((t) => !t.archivedAt),
    [tasksQuery.data]
  );
  const workLogs = useMemo(() => worklogsQuery.data?.items ?? [], [worklogsQuery.data]);

  const kpiProjectId = selectedProjectId !== 'ALL' ? selectedProjectId : projects[0]?.id ?? '';

  useEffect(() => {
    if (selectedProjectId !== 'ALL' && projects.length > 0 && !projects.some((p) => p.id === selectedProjectId)) {
      setSelectedProjectId('ALL');
    }
  }, [projects, selectedProjectId]);

  const projectKpisQuery = useQuery({
    queryKey: queryKeys.projectKpis(kpiProjectId || 'none'),
    queryFn: () => dashboardsApi.getProjectKpis(kpiProjectId),
    enabled: canRead && Boolean(kpiProjectId),
  });

  const projectKeyMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of projects) {
      if (p.id) map.set(p.id, p.key || p.name || p.id);
    }
    return map;
  }, [projects]);

  const doneCount = activeTasks.filter((t) => t.status === 'DONE').length;
  const overdueCount = activeTasks.filter((t) => isTaskOverdue(t)).length;
  const blockedCount = activeTasks.filter((t) => t.status === 'BLOCKED').length;
  const loggedHours = workLogs.reduce((sum, w) => sum + (w.hours ?? 0), 0);

  const groupedSummary = useMemo(() => {
    const map = new Map<string, number>();

    if (reportEntity === 'WORK_LOGS') {
      workLogs.forEach((w) => {
        const key =
          groupBy === 'STATUS'
            ? TASK_STATUS_LABELS[w.status ?? 'IN_PROGRESS'] ?? w.status ?? 'In Progress'
            : w.taskKey || 'Task';
        map.set(key, (map.get(key) ?? 0) + (w.hours ?? 0));
      });
      return Array.from(map.entries()).map(([name, value]) => ({
        name,
        value: Number(value.toFixed(1)),
      }));
    }

    if (reportEntity === 'PROJECTS') {
      projects.forEach((p) => {
        const key = groupBy === 'STATUS' ? p.status ?? 'ACTIVE' : p.visibility ?? 'ORG';
        map.set(key, (map.get(key) ?? 0) + 1);
      });
      return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
    }

    activeTasks.forEach((t) => {
      const k =
        groupBy === 'PROJECT'
          ? (t.projectId ? projectKeyMap.get(t.projectId) : t.projectKey) ?? 'Project'
          : groupBy === 'STATUS'
            ? TASK_STATUS_LABELS[t.status ?? 'TODO'] ?? t.status ?? 'To Do'
            : t.priority ?? 'MEDIUM';
      map.set(k, (map.get(k) ?? 0) + 1);
    });
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [reportEntity, groupBy, activeTasks, workLogs, projects, projectKeyMap]);

  const statusDistribution = useMemo(() => {
    const counts: Record<string, number> = { TODO: 0, IN_PROGRESS: 0, BLOCKED: 0, DONE: 0 };
    for (const t of activeTasks) {
      const st = t.status ?? 'TODO';
      counts[st] = (counts[st] ?? 0) + 1;
    }
    return Object.entries(counts).map(([k, count]) => ({
      name: TASK_STATUS_LABELS[k] ?? k,
      count,
    }));
  }, [activeTasks]);

  const projectKpis = projectKpisQuery.data;

  const exportCsv = () => {
    const rows = [
      ['Group', reportEntity === 'WORK_LOGS' ? 'Hours' : 'Count'].map(sanitizeCsvCell),
      ...groupedSummary.map((r) => [sanitizeCsvCell(r.name), sanitizeCsvCell(String(r.value))]),
    ];
    const blob = new Blob([rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wmp_${reportEntity.toLowerCase()}_report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const isLoading = projectsQuery.isLoading || tasksQuery.isLoading;

  if (permissions && !canRead) {
    return (
      <AppShell breadcrumb={['Reports & KPIs']}>
        <ForbiddenState />
      </AppShell>
    );
  }

  return (
    <AppShell breadcrumb={['Reports & KPIs']}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">
            Organization Performance &amp; Reports
          </h1>
          <p className="font-body text-body-sm text-text-secondary mt-0.5">
            Live task/project KPIs from `/dashboards/projects/{'{id}'}` and interactive report builder.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter scope project"
            value={selectedProjectId}
            onChange={(e) => setSelectedProjectId(e.target.value)}
            className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
          >
            <option value="ALL">All accessible projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.key} · {p.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={groupedSummary.length === 0}
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md disabled:opacity-50"
          >
            <Download className="w-4 h-4" /> Export CSV
          </button>
        </div>
      </div>

      {isLoading ? (
        <LoadingState message="Loading analytics and KPIs..." />
      ) : tasksQuery.isError ? (
        <EmptyState
          title="Could not load report data"
          description={
            tasksQuery.error instanceof ApiClientError
              ? tasksQuery.error.title
              : 'An error occurred while loading report metrics.'
          }
        />
      ) : (
        <>
          {/* Live KPI Strip */}
          <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="bg-surface border border-border rounded-md p-3">
              <span className="font-label text-label-sm text-text-secondary block">On-time Delivery</span>
              <span className="font-headline text-headline-lg text-success tabular-nums">
                {projectKpis?.onTimeDeliveryRate !== undefined
                  ? `${Math.round(projectKpis.onTimeDeliveryRate * 100)}%`
                  : activeTasks.length
                    ? `${Math.round((doneCount / activeTasks.length) * 100)}%`
                    : '0%'}
              </span>
            </div>
            <div className="bg-surface border border-border rounded-md p-3">
              <span className="font-label text-label-sm text-text-secondary block">Median Cycle Time</span>
              <span className="font-headline text-headline-lg text-on-surface tabular-nums">
                {projectKpis?.medianCycleDays !== undefined
                  ? `${projectKpis.medianCycleDays.toFixed(1)}d`
                  : '—'}
              </span>
            </div>
            <div className="bg-surface border border-border rounded-md p-3">
              <span className="font-label text-label-sm text-text-secondary block">Weekly Throughput</span>
              <span className="font-headline text-headline-lg text-primary tabular-nums">
                {projectKpis?.weeklyThroughput ?? doneCount}
              </span>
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
                {Number(loggedHours.toFixed(1))}h
              </span>
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
            {/* Task Status Distribution */}
            <section className="lg:col-span-6 bg-surface border border-border rounded-md p-gutter-md">
              <h2 className="font-title text-title-md text-on-surface mb-3">
                Task Status Breakdown ({activeTasks.length} tasks)
              </h2>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={statusDistribution} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E7E9EE" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#606775' }} />
                    <YAxis tick={{ fontSize: 12, fill: '#606775' }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Tasks" fill="#15803D" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* Report Builder */}
            <section className="lg:col-span-6 bg-surface border border-border rounded-md p-gutter-md flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-title text-title-md text-on-surface">Interactive Report Builder</h2>
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Report entity"
                    value={reportEntity}
                    onChange={(e) => setReportEntity(e.target.value as 'TASKS' | 'WORK_LOGS' | 'PROJECTS')}
                    className="h-8 px-2 rounded border border-border-strong bg-surface text-label-sm"
                  >
                    <option value="TASKS">Entity: Tasks</option>
                    <option value="WORK_LOGS">Entity: Work Logs (Hours)</option>
                    <option value="PROJECTS">Entity: Projects</option>
                  </select>
                  <select
                    aria-label="Report grouping"
                    value={groupBy}
                    onChange={(e) => setGroupBy(e.target.value as 'PROJECT' | 'STATUS' | 'PRIORITY')}
                    className="h-8 px-2 rounded border border-border-strong bg-surface text-label-sm"
                  >
                    <option value="PROJECT">Group: Project / Key</option>
                    <option value="STATUS">Group: Status</option>
                    <option value="PRIORITY">Group: Priority / Health</option>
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
                    <Bar
                      dataKey="value"
                      name={reportEntity === 'WORK_LOGS' ? 'Hours' : 'Count'}
                      fill="#5146D8"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>
        </>
      )}
    </AppShell>
  );
}
