'use client';

import { Archive, Calendar, CheckSquare, Columns3, GanttChart, Grid3X3, LayoutList, Settings } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { hasPermission } from '@/lib/auth/permissions';
import { useAuthSession } from '@/lib/auth/tokenStore';

export interface ProjectHeaderSummary {
  id?: string;
  key?: string;
  name?: string;
  status?: string;
  archivedAt?: string;
  categoryName?: string;
}

export function ProjectTabsHeader({ project }: { project: ProjectHeaderSummary }) {
  const pathname = usePathname();
  const permissions = useAuthSession((s) => s.permissions);
  const canCreateTask = hasPermission(permissions, 'tasks', 'create');
  const projectId = project.id ?? '';

  const tabs = [
    { href: `/projects/${projectId}`, label: 'Overview', icon: LayoutList },
    { href: `/projects/${projectId}/board`, label: 'Board', icon: Columns3 },
    { href: `/projects/${projectId}/list`, label: 'List', icon: CheckSquare },
    { href: `/projects/${projectId}/calendar`, label: 'Calendar', icon: Calendar },
    { href: `/projects/${projectId}/timeline`, label: 'Timeline', icon: GanttChart },
    { href: `/projects/${projectId}/matrix`, label: 'Matrix', icon: Grid3X3 },
    { href: `/projects/${projectId}/settings`, label: 'Members & Settings', icon: Settings },
  ];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-mono-sm px-2 py-0.5 rounded bg-surface-subtle border border-border text-text-secondary">
              {project.key ?? 'PRJ'}
            </span>
            {project.categoryName && (
              <span className="font-label text-label-sm px-2 py-0.5 rounded bg-primary-tint text-on-primary-tint">
                {project.categoryName}
              </span>
            )}
            {project.status && (
              <span className="font-label text-label-sm px-2 py-0.5 rounded bg-surface-subtle text-on-surface-subtle">
                {project.status}
              </span>
            )}
            {(project.status === 'ARCHIVED' || project.archivedAt) && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-surface-muted text-text-secondary font-label text-label-sm">
                <Archive className="w-3 h-3" /> Archived
              </span>
            )}
          </div>
          <h1 className="font-headline text-headline-lg text-on-surface mt-1">{project.name}</h1>
        </div>

        {canCreateTask && projectId && (
          <Link
            href={`/tasks/new?projectId=${encodeURIComponent(projectId)}`}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md"
          >
            + Add task
          </Link>
        )}
      </div>

      <nav aria-label="Project views" className="flex items-center gap-1 border-b border-border overflow-x-auto">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = pathname === tab.href;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`inline-flex items-center gap-1.5 px-3 py-2 font-label text-label-md whitespace-nowrap border-b-2 transition-colors ${
                active
                  ? 'border-primary text-primary'
                  : 'border-transparent text-text-secondary hover:text-on-surface'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
