'use client';

import { Archive, Calendar, CheckSquare, Columns3, GanttChart, Grid3X3, LayoutList, Settings, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCurrentUser } from '@/components/hooks/useCurrentUser';
import { HealthBadge } from '@/components/ui/Badges';
import { useWmpStore } from '@/lib/store/wmpStore';
import type { Project } from '@/lib/types/wmp';
import { computeProjectHealth } from '@/lib/utils/format';

export function ProjectTabsHeader({ project }: { project: Project }) {
  const pathname = usePathname();
  const tasks = useWmpStore((s) => s.tasks);
  const featureFlags = useWmpStore((s) => s.featureFlags);
  const setAiDrawerOpen = useWmpStore((s) => s.setAiDrawerOpen);
  const { user } = useCurrentUser();

  const pTasks = tasks.filter((t) => t.projectId === project.id && !t.archived);
  const health = computeProjectHealth(pTasks, project.healthOverride);

  const tabs = [
    { href: `/projects/${project.id}`, label: 'Overview', icon: LayoutList },
    { href: `/projects/${project.id}/board`, label: 'Board', icon: Columns3 },
    { href: `/projects/${project.id}/list`, label: 'List', icon: CheckSquare },
    { href: `/projects/${project.id}/calendar`, label: 'Calendar', icon: Calendar },
    { href: `/projects/${project.id}/timeline`, label: 'Timeline', icon: GanttChart },
    { href: `/projects/${project.id}/matrix`, label: 'Matrix', icon: Grid3X3 },
    { href: `/projects/${project.id}/settings`, label: 'Members & Settings', icon: Settings },
  ];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-mono-sm px-2 py-0.5 rounded bg-surface-subtle border border-border text-text-secondary">
              {project.key}
            </span>
            <span className="font-label text-label-sm px-2 py-0.5 rounded bg-primary-tint text-on-primary-tint">
              {project.category}
            </span>
            <HealthBadge health={health} />
            {project.status === 'ARCHIVED' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-surface-muted text-text-secondary font-label text-label-sm">
                <Archive className="w-3 h-3" /> Archived
              </span>
            )}
          </div>
          <h1 className="font-headline text-headline-lg text-on-surface mt-1">{project.name}</h1>
        </div>

        <div className="flex items-center gap-2">
          {featureFlags.aiAssistantEnabled && !user.aiOptOut && user.role !== 'GUEST' && (
            <button
              type="button"
              onClick={() => setAiDrawerOpen(true, { projectId: project.id })}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded border border-border-strong bg-surface hover:bg-primary-tint hover:text-on-primary-tint font-label text-label-md"
            >
              <Sparkles className="w-4 h-4 text-primary" />
              <span>Analyze Project</span>
            </button>
          )}
          <Link
            href="/tasks/new"
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md"
          >
            + Add task
          </Link>
        </div>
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
