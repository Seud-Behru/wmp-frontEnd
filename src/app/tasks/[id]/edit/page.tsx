'use client';

import { AlertCircle, ArrowLeft, Save } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { AdvancedAssigneePicker } from '@/components/tasks/AdvancedAssigneePicker';
import { useWmpStore } from '@/lib/store/wmpStore';
import type { AssigneeSource, AssignMode, TaskPriority } from '@/lib/types/wmp';

export default function EditTaskPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const tasks = useWmpStore((s) => s.tasks);
  const workLogs = useWmpStore((s) => s.workLogs);
  const scores = useWmpStore((s) => s.scores);
  const updateTask = useWmpStore((s) => s.updateTask);
  const updateTaskAssignees = useWmpStore((s) => s.updateTaskAssignees);

  const task = tasks.find((t) => t.id === params.id);

  const [title, setTitle] = useState(task?.title ?? '');
  const [description, setDescription] = useState(task?.description ?? '');
  const [priority, setPriority] = useState<TaskPriority>(task?.priority ?? 'MEDIUM');
  const [dueDate, setDueDate] = useState(task?.dueDate ?? '');
  const [estimateHours, setEstimateHours] = useState(String(task?.estimateHours ?? 8));
  const [assignState, setAssignState] = useState<{
    mode: AssignMode;
    userIds: string[];
    groupRef?: { type: AssigneeSource; id: string; label: string };
    includeLateJoiners: boolean;
  }>({
    mode: task?.assignMode ?? 'SELECTED',
    userIds: task?.assignees.filter((a) => a.status !== 'WITHDRAWN').map((a) => a.userId) ?? [],
    groupRef: task?.assignedGroupRef,
    includeLateJoiners: task?.includeLateJoiners ?? true,
  });
  const [error, setError] = useState<string | null>(null);

  if (!task) {
    return (
      <AppShell breadcrumb={['Tasks', 'Edit']}>
        <p className="text-body-md text-text-secondary">Task not found.</p>
      </AppShell>
    );
  }

  const historyUserIds = Array.from(
    new Set([
      ...workLogs.filter((w) => w.taskId === task.id).map((w) => w.userId),
      ...scores.filter((s) => s.taskId === task.id).map((s) => s.userId),
    ])
  );

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = updateTaskAssignees(
      task.id,
      assignState.mode,
      assignState.userIds,
      assignState.groupRef,
      assignState.includeLateJoiners
    );
    if (!res.ok) {
      setError(res.error.title);
      return;
    }
    updateTask(task.id, {
      title,
      description,
      priority,
      dueDate: dueDate || undefined,
      estimateHours: Number(estimateHours) || undefined,
    });
    router.push(`/tasks/${task.id}`);
  };

  return (
    <AppShell breadcrumb={[task.key, 'Edit task']}>
      <div>
        <Link href={`/tasks/${task.id}`} className="inline-flex items-center gap-1 font-label text-label-md text-text-secondary hover:text-on-surface mb-1">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to {task.key}
        </Link>
        <h1 className="font-headline text-headline-lg text-on-surface">Edit {task.key}</h1>
      </div>

      <form onSubmit={handleSave} className="flex flex-col gap-gutter-lg max-w-[960px]">
        {error && (
          <div role="alert" className="p-3 rounded-md border border-danger bg-danger-tint text-on-danger-tint font-label text-label-md flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <section className="bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-4">
          <h2 className="font-title text-title-md text-on-surface border-b border-border pb-2">Basic information</h2>
          <div>
            <label className="block font-label text-label-md text-on-surface mb-1">Title</label>
            <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full h-9 px-3 rounded border border-border-strong bg-surface text-body-sm" />
          </div>
          <div>
            <label className="block font-label text-label-md text-on-surface mb-1">Description</label>
            <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full p-3 rounded border border-border-strong bg-surface text-body-sm" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-label text-label-md text-on-surface mb-1">Priority</label>
              <select value={priority} onChange={(e) => setPriority(e.target.value as TaskPriority)} className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm">
                <option value="CRITICAL">Critical</option>
                <option value="HIGH">High</option>
                <option value="MEDIUM">Medium</option>
                <option value="LOW">Low</option>
              </select>
            </div>
            <div>
              <label className="block font-label text-label-md text-on-surface mb-1">Due Date</label>
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm tabular-nums" />
            </div>
            <div>
              <label className="block font-label text-label-md text-on-surface mb-1">Estimate (h)</label>
              <input type="number" step="0.5" value={estimateHours} onChange={(e) => setEstimateHours(e.target.value)} className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface font-mono text-mono-sm tabular-nums" />
            </div>
          </div>
        </section>

        <section className="flex flex-col gap-2">
          <h2 className="font-title text-title-md text-on-surface">Assignment (FR-TSK-05)</h2>
          <AdvancedAssigneePicker
            mode={assignState.mode}
            selectedUserIds={assignState.userIds}
            groupRef={assignState.groupRef}
            includeLateJoiners={assignState.includeLateJoiners}
            existingHistoryUserIds={historyUserIds}
            onChange={setAssignState}
          />
        </section>

        <div className="flex items-center justify-end gap-2">
          <Link href={`/tasks/${task.id}`} className="h-9 px-4 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-md inline-flex items-center">
            Cancel
          </Link>
          <button type="submit" className="h-9 px-4 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md inline-flex items-center gap-1.5">
            <Save className="w-4 h-4" /> Save changes
          </button>
        </div>
      </form>
    </AppShell>
  );
}
