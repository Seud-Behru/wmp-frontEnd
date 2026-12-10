'use client';

import { useQuery } from '@tanstack/react-query';
import { Check, Minus } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMemo } from 'react';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { AppShell } from '@/components/layout/AppShell';
import { ProjectTabsHeader } from '@/components/projects/ProjectTabsHeader';
import { ApiClientError } from '@/lib/api/client';
import { projectsApi } from '@/lib/api/projects';
import { queryKeys } from '@/lib/api/queryKeys';
import { getActiveAssignees, getUserInitials, tasksApi } from '@/lib/api/tasks';

export default function TaskPeopleMatrixPage() {
  const params = useParams<{ id: string }>();
  const projectId = params.id;

  const projectQuery = useQuery({
    queryKey: queryKeys.project(projectId),
    queryFn: () => projectsApi.getById(projectId),
    enabled: Boolean(projectId),
  });

  const tasksQuery = useQuery({
    queryKey: queryKeys.tasks({ projectId, pageSize: 100 }),
    queryFn: () => tasksApi.list({ projectId, page: 1, pageSize: 100 }),
    enabled: Boolean(projectId),
  });

  const membersQuery = useQuery({
    queryKey: queryKeys.projectMembers(projectId),
    queryFn: () => projectsApi.listMembers(projectId),
    enabled: Boolean(projectId),
  });

  const projectTasks = useMemo(
    () => (tasksQuery.data?.items ?? []).filter((t) => !t.archivedAt),
    [tasksQuery.data]
  );

  const matrixPeople = useMemo(() => {
    const map = new Map<string, { userId: string; fullName: string }>();
    for (const m of membersQuery.data?.items ?? []) {
      if (m.userId) {
        map.set(m.userId, { userId: m.userId, fullName: m.fullName || 'Member' });
      }
    }
    for (const t of projectTasks) {
      for (const a of getActiveAssignees(t)) {
        if (a.userId && !map.has(a.userId)) {
          map.set(a.userId, { userId: a.userId, fullName: a.fullName || a.email || 'Assignee' });
        }
      }
    }
    return Array.from(map.values());
  }, [membersQuery.data, projectTasks]);

  if (projectQuery.isLoading || tasksQuery.isLoading) {
    return (
      <AppShell breadcrumb={['Projects', 'Matrix']}>
        <LoadingState message="Loading task-people matrix..." />
      </AppShell>
    );
  }

  if (projectQuery.isError || !projectQuery.data) {
    return (
      <AppShell breadcrumb={['Projects', 'Matrix']}>
        <EmptyState
          title="Project not found"
          description={projectQuery.error instanceof ApiClientError ? projectQuery.error.title : 'Could not load project.'}
        />
      </AppShell>
    );
  }

  const project = projectQuery.data;

  return (
    <AppShell breadcrumb={['Projects', project.name ?? 'Project', 'Matrix']}>
      <ProjectTabsHeader project={project} />

      {projectTasks.length === 0 || matrixPeople.length === 0 ? (
        <EmptyState
          title="Nothing to map yet"
          description="Add tasks and project assignees or members to see the Task × People responsibility matrix."
        />
      ) : (
        <section className="bg-surface border border-border rounded-md overflow-x-auto">
          <table className="w-full min-w-[760px] text-left border-collapse">
            <thead className="bg-surface-subtle border-b border-border">
              <tr>
                <th className="px-4 py-3 font-label text-label-sm text-text-secondary uppercase w-64">
                  Task ({projectTasks.length})
                </th>
                {matrixPeople.map((u) => (
                  <th key={u.userId} className="px-3 py-3 font-label text-label-sm text-on-surface text-center">
                    {u.fullName.split(' ')[0]}
                    <span className="block font-normal text-text-muted">{getUserInitials(u.fullName)}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-body-sm">
              {projectTasks.map((t) => {
                const active = getActiveAssignees(t);
                return (
                  <tr key={t.id} className="hover:bg-surface-subtle/50">
                    <td className="px-4 py-3">
                      <Link
                        href={`/tasks/${t.id}`}
                        className="font-mono text-mono-sm text-primary hover:underline mr-1.5"
                      >
                        {t.key}
                      </Link>
                      <span className="font-title text-title-sm text-on-surface">{t.title}</span>
                    </td>
                    {matrixPeople.map((u) => {
                      const rec = active.find((a) => a.userId === u.userId);
                      return (
                        <td key={u.userId} className="px-3 py-3 text-center">
                          {rec ? (
                            <span
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary-tint text-on-primary-tint font-label text-label-sm tabular-nums"
                              title={`${u.fullName}: ${rec.status ?? 'NOT_STARTED'} (${Math.round(rec.progress ?? 0)}%)`}
                            >
                              <Check className="w-3 h-3" /> {Math.round(rec.progress ?? 0)}%
                            </span>
                          ) : (
                            <span className="text-text-muted inline-flex justify-center" title="Not assigned">
                              <Minus className="w-3.5 h-3.5" />
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}
    </AppShell>
  );
}
