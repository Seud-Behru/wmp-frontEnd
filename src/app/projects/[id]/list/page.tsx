'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { useCurrentUser } from '@/components/hooks/useCurrentUser';
import { AppShell } from '@/components/layout/AppShell';
import { ProjectTabsHeader } from '@/components/projects/ProjectTabsHeader';
import { PriorityBadge, StatusBadge } from '@/components/ui/Badges';
import { useWmpStore } from '@/lib/store/wmpStore';
import { formatWmpDate } from '@/lib/utils/format';

export default function ProjectTaskListPage() {
  const params = useParams<{ id: string }>();
  const { user } = useCurrentUser();
  const projects = useWmpStore((s) => s.projects);
  const tasks = useWmpStore((s) => s.tasks);
  const project = projects.find((p) => p.id === params.id);

  const [sortField, setSortField] = useState<'key' | 'dueDate' | 'priority'>('key');
  const [groupBy, setGroupBy] = useState<'NONE' | 'STATUS' | 'PRIORITY'>('NONE');
  const [showEstimate, setShowEstimate] = useState(true);

  const projectTasks = useMemo(() => {
    const list = tasks.filter((t) => t.projectId === params.id && !t.archived);
    return [...list].sort((a, b) => {
      if (sortField === 'dueDate') return (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999');
      if (sortField === 'priority') return a.priority.localeCompare(b.priority);
      return a.seq - b.seq;
    });
  }, [tasks, params.id, sortField]);

  const groups = useMemo(() => {
    if (groupBy === 'NONE') return [{ label: 'All Tasks', items: projectTasks }];
    const map = new Map<string, typeof projectTasks>();
    projectTasks.forEach((t) => {
      const k = groupBy === 'STATUS' ? t.statusName : t.priority;
      map.set(k, [...(map.get(k) ?? []), t]);
    });
    return Array.from(map.entries()).map(([label, items]) => ({ label, items }));
  }, [groupBy, projectTasks]);

  if (!project) {
    return (
      <AppShell breadcrumb={['Projects', 'List']}>
        <p className="text-body-md text-text-secondary">Project not found.</p>
      </AppShell>
    );
  }

  return (
    <AppShell breadcrumb={['Projects', project.name, 'List']} aiContext={{ projectId: project.id }}>
      <ProjectTabsHeader project={project} />

      <div className="bg-surface border border-border rounded-md p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select value={sortField} onChange={(e) => setSortField(e.target.value as 'key' | 'dueDate' | 'priority')} className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm">
            <option value="key">Sort: Task Key</option>
            <option value="dueDate">Sort: Due Date</option>
            <option value="priority">Sort: Priority</option>
          </select>
          <select value={groupBy} onChange={(e) => setGroupBy(e.target.value as 'NONE' | 'STATUS' | 'PRIORITY')} className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm">
            <option value="NONE">Group: None</option>
            <option value="STATUS">Group by Status</option>
            <option value="PRIORITY">Group by Priority</option>
          </select>
        </div>
        <label className="flex items-center gap-2 font-label text-label-sm text-text-secondary cursor-pointer">
          <input type="checkbox" checked={showEstimate} onChange={(e) => setShowEstimate(e.target.checked)} className="w-4 h-4 rounded-sm text-primary" />
          <span>Show estimate column</span>
        </label>
      </div>

      {groups.map((grp) => (
        <section key={grp.label} className="bg-surface border border-border rounded-md overflow-x-auto">
          {groupBy !== 'NONE' && (
            <div className="px-4 py-2 bg-surface-subtle border-b border-border font-title text-title-sm text-on-surface">
              {grp.label} ({grp.items.length})
            </div>
          )}
          <table className="w-full min-w-[680px] text-left border-collapse">
            <thead className="bg-surface-subtle border-b border-border">
              <tr>
                <th className="px-4 py-2.5 font-label text-label-sm text-text-secondary uppercase">Key</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Title</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Priority</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Status</th>
                {showEstimate && <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Estimate</th>}
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Due Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-body-sm">
              {grp.items.map((t) => (
                <tr key={t.id} className="hover:bg-surface-subtle/60">
                  <td className="px-4 py-3 font-mono text-mono-sm text-primary">
                    <Link href={`/tasks/${t.id}`} className="hover:underline">{t.key}</Link>
                  </td>
                  <td className="px-3 py-3 font-title text-title-sm text-on-surface">
                    <Link href={`/tasks/${t.id}`} className="hover:text-primary">{t.title}</Link>
                  </td>
                  <td className="px-3 py-3"><PriorityBadge priority={t.priority} /></td>
                  <td className="px-3 py-3"><StatusBadge label={t.statusName} category={t.statusCategory} /></td>
                  {showEstimate && <td className="px-3 py-3 font-mono text-mono-sm tabular-nums">{t.estimateHours ?? 0}h</td>}
                  <td className="px-3 py-3 tabular-nums text-text-secondary">{formatWmpDate(t.dueDate, user.calendarMode)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </AppShell>
  );
}
