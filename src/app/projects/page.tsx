'use client';

import { Archive, FolderKanban, Plus, Search } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useCurrentUser } from '@/components/hooks/useCurrentUser';
import { AppShell } from '@/components/layout/AppShell';
import { HealthBadge } from '@/components/ui/Badges';
import { useWmpStore } from '@/lib/store/wmpStore';
import { computeProjectHealth, formatWmpDate } from '@/lib/utils/format';
import { canManageProjects, canUserAccessProject } from '@/lib/utils/permissions';

export default function ProjectsListPage() {
  const { user } = useCurrentUser();
  const projects = useWmpStore((s) => s.projects);
  const tasks = useWmpStore((s) => s.tasks);
  const users = useWmpStore((s) => s.users);
  const updateProject = useWmpStore((s) => s.updateProject);

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ACTIVE');
  const [archiveTarget, setArchiveTarget] = useState<string | null>(null);

  const visibleProjects = useMemo(() => {
    return projects.filter((p) => {
      if (!canUserAccessProject(user, p)) return false;
      if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
      if (category !== 'ALL' && p.category !== category) return false;
      if (
        search &&
        !p.name.toLowerCase().includes(search.toLowerCase()) &&
        !p.key.toLowerCase().includes(search.toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [projects, user, statusFilter, category, search]);

  const categories = Array.from(new Set(projects.map((p) => p.category)));

  return (
    <AppShell breadcrumb={['Projects']}>
      <div className="flex flex-wrap items-start justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Projects</h1>
          <p className="font-body text-body-sm text-text-secondary mt-0.5">
            Track active initiatives, technology tracks, health indicators, and completion progress (FR-PRJ-01 to FR-PRJ-10).
          </p>
        </div>
        {canManageProjects(user.role) && (
          <Link
            href="/projects/new"
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md"
          >
            <Plus className="w-4 h-4" />
            <span>Create Project</span>
          </Link>
        )}
      </div>

      {/* Filters */}
      <div className="bg-surface border border-border rounded-md p-3 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search projects by name or key..."
            className="w-full h-9 pl-9 pr-3 rounded border border-border-strong bg-surface text-body-sm"
          />
        </div>
        <select
          aria-label="Filter by category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
        >
          <option value="ALL">All tracks / categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
        >
          <option value="ALL">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="PLANNED">Planned</option>
          <option value="ON_HOLD">On Hold</option>
          <option value="COMPLETED">Completed</option>
          <option value="ARCHIVED">Archived</option>
        </select>
      </div>

      {/* Projects Grid */}
      {visibleProjects.length === 0 ? (
        <div className="bg-surface border border-border rounded-md p-10 text-center">
          <FolderKanban className="w-8 h-8 text-text-muted mx-auto mb-2" />
          <h2 className="font-title text-title-md text-on-surface">No projects match your filters</h2>
          <p className="font-body text-body-sm text-text-secondary mt-1">
            Adjust filters or create a new project to begin tracking work.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
          {visibleProjects.map((p) => {
            const pTasks = tasks.filter((t) => t.projectId === p.id && !t.archived);
            const doneCount = pTasks.filter((t) => t.statusCategory === 'DONE').length;
            const pct = pTasks.length > 0 ? Math.round((doneCount / pTasks.length) * 100) : 0;
            const health = computeProjectHealth(pTasks, p.healthOverride);
            const owner = users.find((u) => u.id === p.ownerId);

            return (
              <div key={p.id} className="bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-mono-sm text-primary">{p.key}</span>
                      <span className="px-2 py-0.5 rounded bg-surface-subtle font-label text-label-sm text-text-secondary">
                        {p.category}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-surface-subtle font-label text-label-sm text-text-secondary">
                        {p.visibility}
                      </span>
                    </div>
                    <Link
                      href={`/projects/${p.id}`}
                      className="font-headline text-headline-md text-on-surface hover:text-primary block mt-1"
                    >
                      {p.name}
                    </Link>
                  </div>
                  <HealthBadge health={health} />
                </div>

                <p className="font-body text-body-sm text-text-secondary line-clamp-2">{p.description}</p>

                <div>
                  <div className="flex items-center justify-between text-label-sm text-text-secondary mb-1">
                    <span>
                      Progress ({doneCount}/{pTasks.length} tasks)
                    </span>
                    <span className="font-mono tabular-nums">{pct}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-surface-subtle overflow-hidden">
                    <div className="h-full bg-primary rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                </div>

                <div className="pt-2 border-t border-border flex flex-wrap items-center justify-between gap-2 text-label-sm text-text-secondary">
                  <span>
                    Owner: <strong className="text-on-surface">{owner?.fullName}</strong> · Due{' '}
                    {formatWmpDate(p.endDate, user.calendarMode)}
                  </span>
                  <div className="flex items-center gap-2">
                    <Link href={`/projects/${p.id}/board`} className="text-primary hover:underline font-label">
                      Board
                    </Link>
                    <Link href={`/projects/${p.id}/list`} className="text-primary hover:underline font-label">
                      List
                    </Link>
                    {canManageProjects(user.role) && p.status !== 'ARCHIVED' && (
                      <button
                        type="button"
                        onClick={() => setArchiveTarget(p.id)}
                        className="text-text-muted hover:text-danger inline-flex items-center gap-1"
                        title="Archive project (FR-PRJ-10)"
                      >
                        <Archive className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Archive confirmation modal (FR-PRJ-10) */}
      {archiveTarget && (
        <div className="fixed inset-0 z-50 bg-on-background/30 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-3">
            <h2 className="font-headline text-headline-md text-on-surface">Archive project?</h2>
            <p className="font-body text-body-sm text-text-secondary">
              Per BR-08 &amp; FR-PRJ-10, projects with tasks or logs are archived rather than deleted so history and audit records are never lost.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setArchiveTarget(null)}
                className="h-9 px-3.5 rounded border border-border-strong bg-surface font-label text-label-md"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  updateProject(archiveTarget, { status: 'ARCHIVED' });
                  setArchiveTarget(null);
                }}
                className="h-9 px-3.5 rounded bg-danger text-on-danger font-label text-label-md"
              >
                Archive project
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
