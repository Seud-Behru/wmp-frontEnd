'use client';

import {
  AlertCircle,
  ArrowLeft,
  CheckSquare,
  Clock,
  Copy,
  Edit3,
  Eye,
  GitBranch,
  Layers,
  MessageSquare,
  Paperclip,
  Send,
  Star,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useCurrentUser } from '@/components/hooks/useCurrentUser';
import { AppShell } from '@/components/layout/AppShell';
import { AvatarCircle, PriorityBadge, StatusBadge } from '@/components/ui/Badges';
import { QuickWorkLogModal } from '@/components/worklogs/QuickWorkLogModal';
import { useWmpStore } from '@/lib/store/wmpStore';
import { computeTaskProgress, formatBytes, formatWmpDate } from '@/lib/utils/format';

export default function TaskDetailsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useCurrentUser();
  const tasks = useWmpStore((s) => s.tasks);
  const projects = useWmpStore((s) => s.projects);
  const workflows = useWmpStore((s) => s.workflows);
  const users = useWmpStore((s) => s.users);
  const comments = useWmpStore((s) => s.comments);
  const workLogs = useWmpStore((s) => s.workLogs);
  const auditLogs = useWmpStore((s) => s.auditLogs);
  const favorites = useWmpStore((s) => s.favorites);
  const toggleFavorite = useWmpStore((s) => s.toggleFavorite);
  const recordRecentView = useWmpStore((s) => s.recordRecentView);
  const transitionTaskStatus = useWmpStore((s) => s.transitionTaskStatus);
  const toggleChecklistItem = useWmpStore((s) => s.toggleChecklistItem);
  const addChecklistItem = useWmpStore((s) => s.addChecklistItem);
  const addComment = useWmpStore((s) => s.addComment);
  const createTask = useWmpStore((s) => s.createTask);

  const task = tasks.find((t) => t.id === params.id);
  const project = projects.find((p) => p.id === task?.projectId);
  const workflow = workflows.find((w) => w.id === project?.workflowId) ?? workflows[0];

  const [newCheck, setNewCheck] = useState('');
  const [newComment, setNewComment] = useState('');
  const [blockReasonModal, setBlockReasonModal] = useState<{ statusId: string; statusName: string } | null>(null);
  const [blockReason, setBlockReason] = useState('');
  const [statusError, setStatusError] = useState<string | null>(null);
  const [logModalOpen, setLogModalOpen] = useState(false);
  const [previewAttachment, setPreviewAttachment] = useState<string | null>(null);

  useEffect(() => {
    if (task) {
      recordRecentView({ type: 'task', id: task.id, key: task.key, title: task.title, href: `/tasks/${task.id}` });
    }
  }, [task?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!task) {
    return (
      <AppShell breadcrumb={['Tasks', 'Not found']}>
        <div className="bg-surface border border-border rounded-md p-8 text-center">
          <h1 className="font-headline text-headline-md text-on-surface">Task not found</h1>
          <Link href="/my-tasks" className="mt-3 inline-block font-label text-label-md text-primary hover:underline">
            Return to My Tasks
          </Link>
        </div>
      </AppShell>
    );
  }

  const subtasks = tasks.filter((t) => t.parentId === task.id && !t.archived);
  const taskComments = comments.filter((c) => c.taskId === task.id);
  const taskLogs = workLogs.filter((w) => w.taskId === task.id);
  const taskHistory = auditLogs.filter((a) => a.entityId === task.id);
  const progress = computeTaskProgress(task, tasks);
  const activeAssignees = task.assignees.filter((a) => a.status !== 'WITHDRAWN');
  const withdrawnAssignees = task.assignees.filter((a) => a.status === 'WITHDRAWN');
  const isAssignedToMe = activeAssignees.some((a) => a.userId === user.id);
  const isFav = favorites.includes(task.id);

  const handleStatusSelect = (statusId: string) => {
    setStatusError(null);
    const st = workflow.statuses.find((s) => s.id === statusId);
    if (!st) return;
    if (st.category === 'BLOCKED') {
      setBlockReasonModal({ statusId: st.id, statusName: st.name });
      return;
    }
    const res = transitionTaskStatus(task.id, st.id, st.name);
    if (!res.ok) setStatusError(res.error.title);
  };

  const confirmBlockTransition = () => {
    if (!blockReasonModal) return;
    const res = transitionTaskStatus(task.id, blockReasonModal.statusId, blockReasonModal.statusName, blockReason);
    if (!res.ok) {
      setStatusError(res.error.title);
      return;
    }
    setBlockReason('');
    setBlockReasonModal(null);
  };

  const handleClone = () => {
    const cloned = createTask({
      projectId: task.projectId,
      title: `${task.title} (Copy)`,
      description: task.description,
      priority: task.priority,
      startDate: task.startDate,
      dueDate: task.dueDate,
      estimateHours: task.estimateHours,
      labels: task.labels,
      skillTags: task.skillTags,
      assignMode: task.assignMode,
      userIds: activeAssignees.map((a) => a.userId),
      groupRef: task.assignedGroupRef,
      includeLateJoiners: task.includeLateJoiners,
    });
    router.push(`/tasks/${cloned.id}`);
  };

  return (
    <AppShell
      breadcrumb={[project?.name ?? 'Project', task.key]}
      aiContext={{ projectId: task.projectId, taskId: task.id }}
    >
      {/* Top Action Header */}
      <div className="flex flex-wrap items-start justify-between gap-gutter-md">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Link href="/my-tasks" className="inline-flex items-center gap-1 font-label text-label-md text-text-secondary hover:text-on-surface">
              <ArrowLeft className="w-3.5 h-3.5" /> Tasks
            </Link>
            <span className="text-text-muted">/</span>
            <span className="font-mono text-mono-sm text-primary">{task.key}</span>
            <button
              type="button"
              onClick={() => toggleFavorite(task.id)}
              aria-label="Toggle favorite"
              className={isFav ? 'text-warning' : 'text-text-muted hover:text-warning'}
            >
              <Star className="w-4 h-4" fill={isFav ? 'currentColor' : 'none'} />
            </button>
          </div>
          <h1 className="font-headline text-headline-lg text-on-surface">{task.title}</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAssignedToMe && (
            <button
              type="button"
              onClick={() => setLogModalOpen(true)}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md"
            >
              <Clock className="w-4 h-4" />
              <span>Log work</span>
            </button>
          )}
          <Link
            href={`/tasks/${task.id}/subtasks`}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-md text-on-surface"
          >
            <Layers className="w-4 h-4" />
            <span>Subtasks ({subtasks.length})</span>
          </Link>
          <Link
            href={`/tasks/${task.id}/edit`}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-md text-on-surface"
          >
            <Edit3 className="w-4 h-4" />
            <span>Edit</span>
          </Link>
          <button
            type="button"
            onClick={handleClone}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-md text-on-surface"
          >
            <Copy className="w-4 h-4" />
            <span>Clone</span>
          </button>
        </div>
      </div>

      {statusError && (
        <div role="alert" className="p-3 rounded-md border border-danger bg-danger-tint text-on-danger-tint font-label text-label-md flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{statusError}</span>
        </div>
      )}

      {/* Main 2-column layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <div className="lg:col-span-8 flex flex-col gap-gutter-md">
          {/* Description */}
          <section className="bg-surface border border-border rounded-md p-gutter-lg">
            <h2 className="font-title text-title-md text-on-surface mb-2">Description</h2>
            <p className="font-body text-body-md text-on-surface leading-relaxed">{task.description}</p>
            {task.blockedByIds.length > 0 && (
              <div className="mt-4 p-3 rounded border border-warning bg-warning-tint/40 flex items-center gap-2 text-on-warning-tint font-label text-label-sm">
                <GitBranch className="w-4 h-4 shrink-0" />
                <span>
                  Blocked by:{' '}
                  {task.blockedByIds
                    .map((bid) => tasks.find((x) => x.id === bid)?.key ?? bid)
                    .join(', ')}
                </span>
              </div>
            )}
          </section>

          {/* Checklist (FR-TSK-10) */}
          <section className="bg-surface border border-border rounded-md p-gutter-lg">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-title text-title-md text-on-surface flex items-center gap-2">
                <CheckSquare className="w-4 h-4 text-primary" />
                <span>Checklist ({task.checklist.filter((c) => c.done).length}/{task.checklist.length})</span>
              </h2>
            </div>
            <div className="flex flex-col gap-2">
              {task.checklist.map((item) => (
                <label key={item.id} className="flex items-center gap-2.5 p-2 rounded hover:bg-surface-subtle cursor-pointer">
                  <input
                    type="checkbox"
                    checked={item.done}
                    onChange={() => toggleChecklistItem(task.id, item.id)}
                    className="w-4 h-4 rounded-sm border-border-strong text-primary"
                  />
                  <span className={`font-body text-body-sm ${item.done ? 'line-through text-text-muted' : 'text-on-surface'}`}>
                    {item.text}
                  </span>
                </label>
              ))}
              <div className="flex items-center gap-2 mt-2">
                <input
                  type="text"
                  value={newCheck}
                  onChange={(e) => setNewCheck(e.target.value)}
                  placeholder="Add checklist item..."
                  className="flex-1 h-9 px-3 rounded border border-border-strong bg-surface text-body-sm"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (newCheck.trim()) {
                      addChecklistItem(task.id, newCheck.trim());
                      setNewCheck('');
                    }
                  }}
                  className="h-9 px-3 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-sm"
                >
                  Add
                </button>
              </div>
            </div>
          </section>

          {/* Subtasks (FR-TSK-08) */}
          <section className="bg-surface border border-border rounded-md overflow-hidden">
            <div className="px-gutter-lg py-3 border-b border-border flex items-center justify-between">
              <h2 className="font-title text-title-md text-on-surface">Subtasks ({subtasks.length})</h2>
              <Link href={`/tasks/${task.id}/subtasks`} className="font-label text-label-md text-primary hover:underline">
                Manage hierarchy
              </Link>
            </div>
            {subtasks.length === 0 ? (
              <div className="p-4 text-body-sm text-text-secondary">No subtasks created yet.</div>
            ) : (
              <div className="divide-y divide-border">
                {subtasks.map((sub) => (
                  <Link key={sub.id} href={`/tasks/${sub.id}`} className="px-gutter-lg py-2.5 flex items-center justify-between hover:bg-surface-subtle">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-mono-sm text-primary">{sub.key}</span>
                      <span className="font-body text-body-sm text-on-surface truncate">{sub.title}</span>
                    </div>
                    <StatusBadge label={sub.statusName} category={sub.statusCategory} />
                  </Link>
                ))}
              </div>
            )}
          </section>

          {/* Attachments (FR-TSK-15, FR-COL-03) */}
          <section className="bg-surface border border-border rounded-md p-gutter-lg">
            <h2 className="font-title text-title-md text-on-surface mb-3 flex items-center gap-2">
              <Paperclip className="w-4 h-4 text-primary" />
              <span>Attachments ({task.attachments.length})</span>
            </h2>
            {task.attachments.length === 0 ? (
              <p className="text-body-sm text-text-secondary">No files attached (max 10 MB per file).</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {task.attachments.map((att) => (
                  <div key={att.id} className="p-3 rounded border border-border flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-label text-label-md text-on-surface truncate">{att.name}</div>
                      <div className="font-mono text-label-sm text-text-secondary">{formatBytes(att.sizeBytes)}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPreviewAttachment(att.name)}
                      className="p-1.5 rounded border border-border hover:bg-surface-subtle text-text-secondary"
                      aria-label={`Preview ${att.name}`}
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Comments & Discussion (FR-COL-01) */}
          <section className="bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-3">
            <h2 className="font-title text-title-md text-on-surface flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-primary" />
              <span>Comments ({taskComments.length})</span>
            </h2>
            <div className="flex flex-col gap-3">
              {taskComments.map((c) => {
                const author = users.find((u) => u.id === c.authorId);
                return (
                  <div key={c.id} className="p-3 rounded border border-border bg-background">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-title text-title-sm text-on-surface">{author?.fullName ?? 'User'}</span>
                      <span className="font-mono text-label-sm text-text-muted">{formatWmpDate(c.createdAt, user.calendarMode)}</span>
                    </div>
                    <p className="font-body text-body-sm text-on-surface">{c.body}</p>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center gap-2 pt-2">
              <input
                type="text"
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                placeholder="Write a comment (supports @mentions and Markdown)..."
                className="flex-1 h-9 px-3 rounded border border-border-strong bg-surface text-body-sm"
              />
              <button
                type="button"
                onClick={() => {
                  if (newComment.trim()) {
                    addComment(task.id, newComment.trim());
                    setNewComment('');
                  }
                }}
                className="h-9 px-3.5 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md inline-flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" /> Post
              </button>
            </div>
          </section>

          {/* Work Logs & Audit History */}
          <section className="bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-3">
            <h2 className="font-title text-title-md text-on-surface">Recorded Work Logs ({taskLogs.length}) &amp; Activity History</h2>
            {taskLogs.map((wl) => {
              const person = users.find((u) => u.id === wl.userId);
              return (
                <div key={wl.id} className="p-3 rounded border border-border bg-surface-subtle/50 flex items-start justify-between gap-3">
                  <div>
                    <div className="font-label text-label-md text-on-surface">
                      {person?.fullName} · <span className="font-mono text-mono-sm">{wl.hours}h</span> via {wl.channel}
                    </div>
                    <p className="font-body text-body-sm text-text-secondary mt-0.5">{wl.activity}</p>
                  </div>
                  <span className="font-mono text-label-sm text-text-muted shrink-0">{formatWmpDate(wl.logDate, user.calendarMode)}</span>
                </div>
              );
            })}
            {taskHistory.slice(0, 4).map((ev) => (
              <div key={ev.id} className="text-label-sm text-text-secondary border-t border-border pt-2 flex items-center justify-between">
                <span>
                  {ev.action} ({ev.channel})
                </span>
                <span className="font-mono text-text-muted">{ev.id}</span>
              </div>
            ))}
          </section>
        </div>

        {/* Right Sidebar Metadata & Per-Assignee Status (BR-04) */}
        <aside className="lg:col-span-4 flex flex-col gap-gutter-md">
          <section className="bg-surface border border-border rounded-md p-gutter-md flex flex-col gap-3">
            <div>
              <label className="block font-label text-label-sm text-text-secondary mb-1">Overall Status (Workflow: {workflow.name})</label>
              <select
                value={task.statusId}
                onChange={(e) => handleStatusSelect(e.target.value)}
                className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface font-label text-label-md"
              >
                {workflow.statuses.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-border">
              <div>
                <span className="font-label text-label-sm text-text-secondary block">Priority</span>
                <div className="mt-1"><PriorityBadge priority={task.priority} /></div>
              </div>
              <div>
                <span className="font-label text-label-sm text-text-secondary block">Progress</span>
                <span className="font-headline text-headline-md text-on-surface tabular-nums mt-0.5 block">{progress}%</span>
              </div>
              <div>
                <span className="font-label text-label-sm text-text-secondary block">Due Date</span>
                <span className="font-label text-label-md text-on-surface tabular-nums">{formatWmpDate(task.dueDate, user.calendarMode)}</span>
              </div>
              <div>
                <span className="font-label text-label-sm text-text-secondary block">Estimate</span>
                <span className="font-mono text-mono-sm text-on-surface tabular-nums">{task.estimateHours ?? 0}h</span>
              </div>
            </div>
          </section>

          {/* Per-Assignee Status List (BR-04) */}
          <section className="bg-surface border border-border rounded-md p-gutter-md flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <h2 className="font-title text-title-sm text-on-surface">Assignees ({activeAssignees.length})</h2>
              <Link href={`/tasks/${task.id}/edit`} className="font-label text-label-sm text-primary hover:underline">
                Change
              </Link>
            </div>
            {task.assignedGroupRef && (
              <div className="px-2.5 py-1.5 rounded bg-primary-tint text-on-primary-tint font-label text-label-sm">
                Group: {task.assignedGroupRef.label} {task.includeLateJoiners ? '(+late joiners)' : ''}
              </div>
            )}
            <div className="divide-y divide-border">
              {activeAssignees.map((a) => {
                const u = users.find((x) => x.id === a.userId);
                return (
                  <div key={a.userId} className="py-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <AvatarCircle initials={u?.initials ?? 'U'} size="sm" />
                      <div className="min-w-0">
                        <div className="font-label text-label-md text-on-surface truncate">{u?.fullName}</div>
                        <div className="font-label text-label-sm text-text-secondary">
                          {a.status.replace('_', ' ')} · {a.progress}%
                        </div>
                      </div>
                    </div>
                    <span className="font-mono text-label-sm text-text-muted">{a.source}</span>
                  </div>
                );
              })}
              {withdrawnAssignees.map((a) => {
                const u = users.find((x) => x.id === a.userId);
                return (
                  <div key={a.userId} className="py-2 flex items-center justify-between gap-2 opacity-60">
                    <span className="font-body text-body-sm">{u?.fullName}</span>
                    <span className="px-1.5 py-0.5 rounded bg-surface-subtle text-label-sm">Withdrawn</span>
                  </div>
                );
              })}
            </div>
          </section>
        </aside>
      </div>

      {/* Block Reason Modal (AT-12) */}
      {blockReasonModal && (
        <div className="fixed inset-0 z-50 bg-on-background/30 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-3">
            <h3 className="font-title text-title-md text-on-surface">Reason required to mark Blocked (AT-12)</h3>
            <textarea
              rows={3}
              value={blockReason}
              onChange={(e) => setBlockReason(e.target.value)}
              placeholder="Explain what is blocking this task (min 5 chars)..."
              className="w-full p-2.5 rounded border border-border-strong bg-surface text-body-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBlockReasonModal(null)}
                className="h-9 px-3 rounded border border-border-strong bg-surface font-label text-label-md"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmBlockTransition}
                className="h-9 px-3 rounded bg-danger text-on-danger font-label text-label-md"
              >
                Confirm Blocked
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Attachment Preview Modal (FR-COL-03) */}
      {previewAttachment && (
        <div className="fixed inset-0 z-50 bg-on-background/30 flex items-center justify-center p-4" onClick={() => setPreviewAttachment(null)}>
          <div className="w-full max-w-lg bg-surface border border-border rounded-lg p-gutter-lg" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-title text-title-md text-on-surface mb-2">File Preview — {previewAttachment}</h3>
            <div className="h-56 rounded border border-border bg-surface-subtle flex items-center justify-center text-text-secondary font-body text-body-sm">
              Preview rendered safely inside browser sandbox ({previewAttachment}).
            </div>
            <div className="mt-4 flex justify-end">
              <button type="button" onClick={() => setPreviewAttachment(null)} className="h-9 px-4 rounded bg-primary text-on-primary font-label text-label-md">
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      <QuickWorkLogModal open={logModalOpen} onClose={() => setLogModalOpen(false)} defaultTaskId={task.id} />
    </AppShell>
  );
}
