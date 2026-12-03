'use client';

import { Check, Minus } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { AppShell } from '@/components/layout/AppShell';
import { ProjectTabsHeader } from '@/components/projects/ProjectTabsHeader';
import { useWmpStore } from '@/lib/store/wmpStore';

export default function TaskPeopleMatrixPage() {
  const params = useParams<{ id: string }>();
  const projects = useWmpStore((s) => s.projects);
  const tasks = useWmpStore((s) => s.tasks);
  const users = useWmpStore((s) => s.users);
  const project = projects.find((p) => p.id === params.id);

  if (!project) {
    return (
      <AppShell breadcrumb={['Projects', 'Matrix']}>
        <p className="text-body-md text-text-secondary">Project not found.</p>
      </AppShell>
    );
  }

  const projectTasks = tasks.filter((t) => t.projectId === project.id && !t.archived);
  const memberUsers = project.members
    .map((m) => users.find((u) => u.id === m.userId))
    .filter((u): u is NonNullable<typeof u> => Boolean(u));

  return (
    <AppShell breadcrumb={['Projects', project.name, 'Matrix']}>
      <ProjectTabsHeader project={project} />

      <section className="bg-surface border border-border rounded-md overflow-x-auto">
        <table className="w-full min-w-[760px] text-left border-collapse">
          <thead className="bg-surface-subtle border-b border-border">
            <tr>
              <th className="px-4 py-3 font-label text-label-sm text-text-secondary uppercase w-64">
                Task ({projectTasks.length})
              </th>
              {memberUsers.map((u) => (
                <th key={u.id} className="px-3 py-3 font-label text-label-sm text-on-surface text-center">
                  {u.fullName.split(' ')[0]}
                  <span className="block font-normal text-text-muted">{u.initials}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border text-body-sm">
            {projectTasks.map((t) => (
              <tr key={t.id} className="hover:bg-surface-subtle/50">
                <td className="px-4 py-3">
                  <Link href={`/tasks/${t.id}`} className="font-mono text-mono-sm text-primary hover:underline mr-1.5">
                    {t.key}
                  </Link>
                  <span className="font-title text-title-sm text-on-surface">{t.title}</span>
                </td>
                {memberUsers.map((u) => {
                  const rec = t.assignees.find((a) => a.userId === u.id && a.status !== 'WITHDRAWN');
                  return (
                    <td key={u.id} className="px-3 py-3 text-center">
                      {rec ? (
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary-tint text-on-primary-tint font-label text-label-sm tabular-nums"
                          title={`${u.fullName}: ${rec.status} (${rec.progress}%)`}
                        >
                          <Check className="w-3 h-3" /> {rec.progress}%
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
            ))}
          </tbody>
        </table>
      </section>
    </AppShell>
  );
}
