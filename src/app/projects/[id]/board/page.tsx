'use client';

import { AlertCircle } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useCurrentUser } from '@/components/hooks/useCurrentUser';
import { AppShell } from '@/components/layout/AppShell';
import { ProjectTabsHeader } from '@/components/projects/ProjectTabsHeader';
import { AvatarCircle, PriorityBadge } from '@/components/ui/Badges';
import { useWmpStore } from '@/lib/store/wmpStore';
import { formatWmpDate } from '@/lib/utils/format';

export default function ProjectKanbanBoardPage() {
  const params = useParams<{ id: string }>();
  const { user } = useCurrentUser();
  const projects = useWmpStore((s) => s.projects);
  const tasks = useWmpStore((s) => s.tasks);
  const workflows = useWmpStore((s) => s.workflows);
  const users = useWmpStore((s) => s.users);
  const transitionTaskStatus = useWmpStore((s) => s.transitionTaskStatus);

  const project = projects.find((p) => p.id === params.id);
  const workflow = workflows.find((w) => w.id === project?.workflowId) ?? workflows[0];
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [blockModal, setBlockModal] = useState<{ taskId: string; statusId: string; statusName: string } | null>(null);
  const [blockReason, setBlockReason] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!project) {
    return (
      <AppShell breadcrumb={['Projects', 'Board']}>
        <p className="text-body-md text-text-secondary">Project not found.</p>
      </AppShell>
    );
  }

  const projectTasks = tasks.filter((t) => t.projectId === project.id && !t.archived);

  const handleMove = (taskId: string, statusId: string, statusName: string, category: string) => {
    setErrorMsg(null);
    if (category === 'BLOCKED') {
      setBlockModal({ taskId, statusId, statusName });
      return;
    }
    const res = transitionTaskStatus(taskId, statusId, statusName);
    if (!res.ok) setErrorMsg(res.error.title);
  };

  return (
    <AppShell breadcrumb={['Projects', project.name, 'Board']} aiContext={{ projectId: project.id }}>
      <ProjectTabsHeader project={project} />

      {errorMsg && (
        <div role="alert" className="p-3 rounded border border-danger bg-danger-tint text-on-danger-tint font-label text-label-md flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="flex gap-gutter-md overflow-x-auto pb-4">
        {workflow.statuses.map((col) => {
          const colTasks = projectTasks.filter((t) => t.statusId === col.id || t.statusCategory === col.category);
          const overWip = col.wipLimit !== undefined && colTasks.length > col.wipLimit;

          return (
            <section
              key={col.id}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (draggedTaskId) {
                  handleMove(draggedTaskId, col.id, col.name, col.category);
                  setDraggedTaskId(null);
                }
              }}
              className="w-[290px] shrink-0 bg-surface-subtle border border-border rounded-md p-3 flex flex-col gap-2.5 min-h-[420px]"
            >
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <h2 className="font-title text-title-sm text-on-surface">{col.name}</h2>
                  <span className="px-2 py-0.5 rounded-full bg-surface border border-border font-mono text-label-sm tabular-nums">
                    {colTasks.length}
                  </span>
                </div>
                {col.wipLimit !== undefined && (
                  <span className={`font-mono text-label-sm ${overWip ? 'text-danger font-medium' : 'text-text-muted'}`}>
                    WIP {colTasks.length}/{col.wipLimit}
                  </span>
                )}
              </div>

              <div className="flex flex-col gap-2">
                {colTasks.map((t) => {
                  const firstAssignee = users.find((u) => u.id === t.assignees[0]?.userId);
                  return (
                    <div
                      key={t.id}
                      draggable
                      onDragStart={() => setDraggedTaskId(t.id)}
                      className="bg-surface border border-border rounded-md p-3 flex flex-col gap-2 cursor-grab active:cursor-grabbing hover:border-border-strong"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Link href={`/tasks/${t.id}`} className="font-mono text-mono-sm text-primary hover:underline">
                          {t.key}
                        </Link>
                        <PriorityBadge priority={t.priority} />
                      </div>
                      <Link href={`/tasks/${t.id}`} className="font-title text-title-sm text-on-surface hover:text-primary">
                        {t.title}
                      </Link>
                      <div className="flex items-center justify-between pt-1 border-t border-border text-label-sm text-text-secondary">
                        <div className="flex items-center gap-1.5">
                          {firstAssignee && <AvatarCircle initials={firstAssignee.initials} size="sm" />}
                          <span>{t.assignees.filter((a) => a.status !== 'WITHDRAWN').length}</span>
                        </div>
                        <span className="tabular-nums">{formatWmpDate(t.dueDate, user.calendarMode)}</span>
                      </div>
                      <select
                        aria-label={`Move ${t.key}`}
                        value={t.statusId}
                        onChange={(e) => {
                          const target = workflow.statuses.find((s) => s.id === e.target.value);
                          if (target) handleMove(t.id, target.id, target.name, target.category);
                        }}
                        className="h-7 px-2 rounded border border-border bg-surface-subtle text-label-sm"
                      >
                        {workflow.statuses.map((s) => (
                          <option key={s.id} value={s.id}>
                            Move to: {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      {blockModal && (
        <div className="fixed inset-0 z-50 bg-on-background/30 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-3">
            <h3 className="font-title text-title-md text-on-surface">Blocker reason required (AT-12)</h3>
            <textarea
              rows={3}
              value={blockReason}
              onChange={(e) => setBlockReason(e.target.value)}
              placeholder="Describe the blocker (min 5 chars)..."
              className="w-full p-2.5 rounded border border-border-strong bg-surface text-body-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBlockModal(null)}
                className="h-9 px-3 rounded border border-border-strong bg-surface font-label text-label-md"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const res = transitionTaskStatus(blockModal.taskId, blockModal.statusId, blockModal.statusName, blockReason);
                  if (!res.ok) {
                    setErrorMsg(res.error.title);
                  } else {
                    setBlockReason('');
                    setBlockModal(null);
                  }
                }}
                className="h-9 px-3 rounded bg-danger text-on-danger font-label text-label-md"
              >
                Confirm Blocked
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
