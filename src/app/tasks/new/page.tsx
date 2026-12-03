'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, ArrowLeft, Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { AppShell } from '@/components/layout/AppShell';
import { AdvancedAssigneePicker } from '@/components/tasks/AdvancedAssigneePicker';
import { useWmpStore } from '@/lib/store/wmpStore';
import type { AssigneeSource, AssignMode, TaskPriority } from '@/lib/types/wmp';

const createTaskSchema = z.object({
  projectId: z.string().min(1),
  title: z.string().min(3, 'Task title must be at least 3 characters.'),
  description: z.string().min(5, 'Add a short description.'),
  priority: z.enum(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']),
  startDate: z.string().optional(),
  dueDate: z.string().optional(),
  estimateHours: z.coerce.number().min(0).max(500).optional(),
  labelsText: z.string().optional(),
  skillTagsText: z.string().optional(),
});

type CreateTaskForm = z.infer<typeof createTaskSchema>;

export default function CreateTaskPage() {
  const router = useRouter();
  const projects = useWmpStore((s) => s.projects);
  const createTask = useWmpStore((s) => s.createTask);

  const [assignState, setAssignState] = useState<{
    mode: AssignMode;
    userIds: string[];
    groupRef?: { type: AssigneeSource; id: string; label: string };
    includeLateJoiners: boolean;
  }>({
    mode: 'SELECTED',
    userIds: ['u-teferi'],
    includeLateJoiners: true,
  });
  const [assignError, setAssignError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CreateTaskForm>({
    resolver: zodResolver(createTaskSchema),
    defaultValues: {
      projectId: projects[0]?.id ?? 'proj-erp',
      priority: 'HIGH',
      startDate: '2026-12-01',
      dueDate: '2026-12-06',
      estimateHours: 8,
    },
  });

  const onSubmit = (values: CreateTaskForm) => {
    setAssignError(null);
    if (assignState.userIds.length === 0) {
      setAssignError('Saving with nobody selected is blocked. Choose at least one person or group (§10.2).');
      return;
    }
    if (values.startDate && values.dueDate && values.dueDate < values.startDate) {
      setAssignError('Due date must be on or after start date.');
      return;
    }

    const created = createTask({
      projectId: values.projectId,
      title: values.title,
      description: values.description,
      priority: values.priority as TaskPriority,
      startDate: values.startDate,
      dueDate: values.dueDate,
      estimateHours: values.estimateHours,
      labels: (values.labelsText ?? '')
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean),
      skillTags: (values.skillTagsText ?? '')
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean),
      assignMode: assignState.mode,
      userIds: assignState.userIds,
      groupRef: assignState.groupRef,
      includeLateJoiners: assignState.includeLateJoiners,
    });

    router.push(`/tasks/${created.id}`);
  };

  return (
    <AppShell breadcrumb={['My Tasks', 'Create task']}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <Link href="/my-tasks" className="inline-flex items-center gap-1 font-label text-label-md text-text-secondary hover:text-on-surface mb-1">
            <ArrowLeft className="w-3.5 h-3.5" /> Back to tasks
          </Link>
          <h1 className="font-headline text-headline-lg text-on-surface">Create task</h1>
          <p className="font-body text-body-sm text-text-secondary mt-0.5">
            Assign once to one person, selected people, or an entire team/group/program (FR-TSK-01 to FR-TSK-04).
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-gutter-lg max-w-[960px]">
        {assignError && (
          <div role="alert" className="p-3 rounded-md border border-danger bg-danger-tint text-on-danger-tint font-label text-label-md flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{assignError}</span>
          </div>
        )}

        {/* Basic Information */}
        <section className="bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-4">
          <h2 className="font-title text-title-md text-on-surface border-b border-border pb-2">Basic information</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block font-label text-label-md text-on-surface mb-1">Project</label>
              <select {...register('projectId')} className="w-full h-9 px-3 rounded border border-border-strong bg-surface text-body-sm">
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.key} · {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block font-label text-label-md text-on-surface mb-1">Task Title</label>
              <input
                type="text"
                {...register('title')}
                placeholder="e.g., Prepare Odoo procurement UAT checklist"
                className="w-full h-9 px-3 rounded border border-border-strong bg-surface text-body-sm"
              />
              {errors.title && <p className="mt-1 text-label-sm text-danger">{errors.title.message}</p>}
            </div>
          </div>

          <div>
            <label className="block font-label text-label-md text-on-surface mb-1">Description (Markdown supported)</label>
            <textarea
              rows={4}
              {...register('description')}
              placeholder="Acceptance criteria, context, and deliverables..."
              className="w-full p-3 rounded border border-border-strong bg-surface text-body-sm"
            />
            {errors.description && <p className="mt-1 text-label-sm text-danger">{errors.description.message}</p>}
          </div>
        </section>

        {/* Assignment */}
        <section className="flex flex-col gap-2">
          <h2 className="font-title text-title-md text-on-surface">Assignment (BR-03)</h2>
          <AdvancedAssigneePicker
            mode={assignState.mode}
            selectedUserIds={assignState.userIds}
            groupRef={assignState.groupRef}
            includeLateJoiners={assignState.includeLateJoiners}
            onChange={setAssignState}
          />
        </section>

        {/* Scheduling & Organization */}
        <section className="bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-4">
          <h2 className="font-title text-title-md text-on-surface border-b border-border pb-2">Scheduling &amp; Organization</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block font-label text-label-md text-on-surface mb-1">Priority</label>
              <select {...register('priority')} className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm">
                <option value="CRITICAL">Critical</option>
                <option value="HIGH">High</option>
                <option value="MEDIUM">Medium</option>
                <option value="LOW">Low</option>
              </select>
            </div>
            <div>
              <label className="block font-label text-label-md text-on-surface mb-1">Start Date</label>
              <input type="date" {...register('startDate')} className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm tabular-nums" />
            </div>
            <div>
              <label className="block font-label text-label-md text-on-surface mb-1">Due Date</label>
              <input type="date" {...register('dueDate')} className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm tabular-nums" />
            </div>
            <div>
              <label className="block font-label text-label-md text-on-surface mb-1">Estimate (hours)</label>
              <input type="number" step="0.5" {...register('estimateHours')} className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface font-mono text-mono-sm tabular-nums" />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block font-label text-label-md text-on-surface mb-1">Labels (comma separated)</label>
              <input type="text" {...register('labelsText')} placeholder="UI, Procurement, Q4" className="w-full h-9 px-3 rounded border border-border-strong bg-surface text-body-sm" />
            </div>
            <div>
              <label className="block font-label text-label-md text-on-surface mb-1">Skill Tags (comma separated)</label>
              <input type="text" {...register('skillTagsText')} placeholder="TypeScript, Python / Odoo" className="w-full h-9 px-3 rounded border border-border-strong bg-surface text-body-sm" />
            </div>
          </div>
        </section>

        <div className="flex items-center justify-end gap-2">
          <Link href="/my-tasks" className="h-9 px-4 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-md inline-flex items-center">
            Cancel
          </Link>
          <button type="submit" className="h-9 px-4 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md inline-flex items-center gap-1.5">
            <Plus className="w-4 h-4" /> Create task
          </button>
        </div>
      </form>
    </AppShell>
  );
}
