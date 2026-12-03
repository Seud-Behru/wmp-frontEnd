'use client';

import { Plus, Search, Star } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useCurrentUser } from '@/components/hooks/useCurrentUser';
import { AppShell } from '@/components/layout/AppShell';
import { PriorityBadge, StatusBadge } from '@/components/ui/Badges';
import { useWmpStore } from '@/lib/store/wmpStore';
import type { TaskPriority } from '@/lib/types/wmp';
import { formatWmpDate, isTaskOverdue } from '@/lib/utils/format';
import { canCreateTasks, canUserAccessTask } from '@/lib/utils/permissions';

export default function MyTasksPage() {
  const { user } = useCurrentUser();
  const tasks = useWmpStore((s) => s.tasks);
  const projects = useWmpStore((s) => s.projects);
  const favorites = useWmpStore((s) => s.favorites);
  const toggleFavorite = useWmpStore((s) => s.toggleFavorite);
  const bulkUpdateTasks = useWmpStore((s) => s.bulkUpdateTasks);

  const [scope, setScope] = useState<'MY' | 'ALL'>('MY');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [projectFilter, setProjectFilter] = useState('ALL');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkPriority, setBulkPriority] = useState<TaskPriority>('HIGH');
  const [bulkStatus, setBulkStatus] = useState('In Progress');

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (t.archived) return false;
      const proj = projects.find((p) => p.id === t.projectId);
      if (!canUserAccessTask(user, t, proj)) return false;
      if (scope === 'MY' && !t.assignees.some((a) => a.userId === user.id && a.status !== 'WITHDRAWN')) {
        return false;
      }
      if (
        search &&
        !t.key.toLowerCase().includes(search.toLowerCase()) &&
        !t.title.toLowerCase().includes(search.toLowerCase())
      ) {
        return false;
      }
      if (statusFilter !== 'ALL' && t.statusCategory !== statusFilter) return false;
      if (priorityFilter !== 'ALL' && t.priority !== priorityFilter) return false;
      if (projectFilter !== 'ALL' && t.projectId !== projectFilter) return false;
      return true;
    });
  }, [tasks, projects, user, scope, search, statusFilter, priorityFilter, projectFilter]);

  const toggleSelectAll = () => {
    if (selectedIds.length === filteredTasks.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredTasks.map((t) => t.id));
    }
  };

  return (
    <AppShell breadcrumb={['My Tasks']}>
      <div className="flex flex-wrap items-start justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">My Tasks</h1>
          <p className="font-body text-body-sm text-text-secondary mt-0.5">
            Unified task list across projects with multi-assignee visibility and bulk actions (FR-TSK-13, FR-TSK-17).
          </p>
        </div>
        {canCreateTasks(user.role) && (
          <Link
            href="/tasks/new"
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md"
          >
            <Plus className="w-4 h-4" />
            <span>Create task</span>
          </Link>
        )}
      </div>

      {/* Filter Toolbar */}
      <div className="bg-surface border border-border rounded-md p-3 flex flex-wrap items-center gap-2.5">
        <div className="inline-flex rounded border border-border bg-surface-subtle p-0.5">
          <button
            type="button"
            onClick={() => setScope('MY')}
            className={`px-3 py-1 rounded-sm font-label text-label-md ${
              scope === 'MY' ? 'bg-surface text-on-surface shadow-xs' : 'text-text-secondary'
            }`}
          >
            Assigned to me
          </button>
          <button
            type="button"
            onClick={() => setScope('ALL')}
            className={`px-3 py-1 rounded-sm font-label text-label-md ${
              scope === 'ALL' ? 'bg-surface text-on-surface shadow-xs' : 'text-text-secondary'
            }`}
          >
            All accessible
          </button>
        </div>

        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by key or title..."
            className="w-full h-9 pl-9 pr-3 rounded border border-border-strong bg-surface text-body-sm"
          />
        </div>

        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
        >
          <option value="ALL">All statuses</option>
          <option value="TO_DO">To Do</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="IN_REVIEW">In Review</option>
          <option value="BLOCKED">Blocked</option>
          <option value="DONE">Done</option>
        </select>

        <select
          aria-label="Filter by priority"
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
        >
          <option value="ALL">All priorities</option>
          <option value="CRITICAL">Critical</option>
          <option value="HIGH">High</option>
          <option value="MEDIUM">Medium</option>
          <option value="LOW">Low</option>
        </select>

        <select
          aria-label="Filter by project"
          value={projectFilter}
          onChange={(e) => setProjectFilter(e.target.value)}
          className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
        >
          <option value="ALL">All projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.key} · {p.name}
            </option>
          ))}
        </select>
      </div>

      {/* Bulk Action Toolbar (FR-TSK-13) */}
      {selectedIds.length > 0 && (
        <div className="bg-primary-tint border border-primary/30 rounded-md px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <span className="font-label text-label-md text-on-primary-tint tabular-nums">
            {selectedIds.length} task(s) selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={bulkStatus}
              onChange={(e) => setBulkStatus(e.target.value)}
              className="h-8 px-2 rounded border border-border-strong bg-surface text-label-sm"
            >
              <option>To Do</option>
              <option>In Progress</option>
              <option>In Review</option>
              <option>Done</option>
            </select>
            <button
              type="button"
              onClick={() => {
                bulkUpdateTasks(selectedIds, { statusName: bulkStatus });
                setSelectedIds([]);
              }}
              className="h-8 px-3 rounded bg-primary text-on-primary font-label text-label-sm"
            >
              Apply status
            </button>
            <select
              value={bulkPriority}
              onChange={(e) => setBulkPriority(e.target.value as TaskPriority)}
              className="h-8 px-2 rounded border border-border-strong bg-surface text-label-sm"
            >
              <option value="CRITICAL">Critical</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </select>
            <button
              type="button"
              onClick={() => {
                bulkUpdateTasks(selectedIds, { priority: bulkPriority });
                setSelectedIds([]);
              }}
              className="h-8 px-3 rounded border border-border-strong bg-surface font-label text-label-sm text-on-surface"
            >
              Apply priority
            </button>
          </div>
        </div>
      )}

      {/* Task Table */}
      <section className="bg-surface border border-border rounded-md overflow-x-auto">
        <table className="w-full min-w-[760px] text-left border-collapse">
          <thead className="bg-surface-subtle border-b border-border">
            <tr>
              <th className="w-10 px-3 py-2.5">
                <input
                  type="checkbox"
                  checked={filteredTasks.length > 0 && selectedIds.length === filteredTasks.length}
                  onChange={toggleSelectAll}
                  aria-label="Select all tasks"
                  className="w-4 h-4 rounded-sm border-border-strong text-primary"
                />
              </th>
              <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Key</th>
              <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Task</th>
              <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Priority</th>
              <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Status</th>
              <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Assignees</th>
              <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Due Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border text-body-sm">
            {filteredTasks.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-text-secondary">
                  No tasks match your current filters.
                </td>
              </tr>
            ) : (
              filteredTasks.map((t) => {
                const proj = projects.find((p) => p.id === t.projectId);
                const overdue = isTaskOverdue(t);
                const fav = favorites.includes(t.id);
                const activeAssignees = t.assignees.filter((a) => a.status !== 'WITHDRAWN');
                return (
                  <tr key={t.id} className="hover:bg-surface-subtle/60">
                    <td className="px-3 py-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(t.id)}
                        onChange={() =>
                          setSelectedIds((prev) =>
                            prev.includes(t.id) ? prev.filter((x) => x !== t.id) : [...prev, t.id]
                          )
                        }
                        aria-label={`Select ${t.key}`}
                        className="w-4 h-4 rounded-sm border-border-strong text-primary"
                      />
                    </td>
                    <td className="px-3 py-3 font-mono text-mono-sm text-primary whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => toggleFavorite(t.id)}
                          aria-label={`Favorite ${t.key}`}
                          className={fav ? 'text-warning' : 'text-text-muted hover:text-warning'}
                        >
                          <Star className="w-3.5 h-3.5" fill={fav ? 'currentColor' : 'none'} />
                        </button>
                        <Link href={`/tasks/${t.id}`} className="hover:underline">
                          {t.key}
                        </Link>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <Link href={`/tasks/${t.id}`} className="font-title text-title-sm text-on-surface hover:text-primary block">
                        {t.title}
                      </Link>
                      <span className="font-label text-label-sm text-text-secondary">{proj?.name}</span>
                    </td>
                    <td className="px-3 py-3">
                      <PriorityBadge priority={t.priority} />
                    </td>
                    <td className="px-3 py-3">
                      <StatusBadge label={t.statusName} category={t.statusCategory} />
                    </td>
                    <td className="px-3 py-3 font-label text-label-sm text-text-secondary tabular-nums">
                      {activeAssignees.length} assignee{activeAssignees.length === 1 ? '' : 's'}
                    </td>
                    <td className={`px-3 py-3 font-body text-body-sm tabular-nums ${overdue ? 'text-danger font-medium' : 'text-text-secondary'}`}>
                      {formatWmpDate(t.dueDate, user.calendarMode)}
                      {overdue && <span className="block text-label-sm">Overdue</span>}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </section>
    </AppShell>
  );
}
