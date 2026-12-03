'use client';

import { ArrowLeft, Layers, Plus } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { StatusBadge } from '@/components/ui/Badges';
import { useWmpStore } from '@/lib/store/wmpStore';
import { computeTaskProgress } from '@/lib/utils/format';

export default function SubtasksManagementPage() {
  const params = useParams<{ id: string }>();
  const tasks = useWmpStore((s) => s.tasks);
  const createTask = useWmpStore((s) => s.createTask);
  const parent = tasks.find((t) => t.id === params.id);
  const [title, setTitle] = useState('');
  const [targetParentId, setTargetParentId] = useState<string>(params.id);

  if (!parent) {
    return (
      <AppShell breadcrumb={['Subtasks']}>
        <p className="text-body-md text-text-secondary">Parent task not found.</p>
      </AppShell>
    );
  }

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    createTask({
      projectId: parent.projectId,
      parentId: targetParentId,
      title: title.trim(),
      description: `Subtask under ${parent.key}`,
      priority: 'MEDIUM',
      labels: ['Subtask'],
      skillTags: [],
      assignMode: 'ONE',
      userIds: [parent.assignees[0]?.userId ?? 'u-teferi'],
      includeLateJoiners: false,
    });
    setTitle('');
  };

  const renderBranch = (parentId: string, depth: number) => {
    if (depth > 5) return null; // FR-TSK-08 max 5 levels
    const children = tasks.filter((t) => t.parentId === parentId && !t.archived);
    if (children.length === 0) return null;
    return (
      <div className={depth > 1 ? 'pl-6 border-l border-border ml-3 mt-2 flex flex-col gap-2' : 'flex flex-col gap-2'}>
        {children.map((child) => {
          const pct = computeTaskProgress(child, tasks);
          return (
            <div key={child.id} className="bg-surface border border-border rounded-md p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="px-1.5 py-0.5 rounded bg-surface-subtle font-mono text-label-sm text-text-secondary">
                    L{depth}
                  </span>
                  <Link href={`/tasks/${child.id}`} className="font-mono text-mono-sm text-primary hover:underline">
                    {child.key}
                  </Link>
                  <span className="font-title text-title-sm text-on-surface truncate">{child.title}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-label-sm text-text-secondary tabular-nums">{pct}%</span>
                  <StatusBadge label={child.statusName} category={child.statusCategory} />
                  {depth < 5 && (
                    <button
                      type="button"
                      onClick={() => setTargetParentId(child.id)}
                      className="px-2 py-1 rounded border border-border text-label-sm text-primary hover:bg-surface-subtle"
                    >
                      + Child
                    </button>
                  )}
                </div>
              </div>
              {renderBranch(child.id, depth + 1)}
            </div>
          );
        })}
      </div>
    );
  };

  const rolledUp = computeTaskProgress(parent, tasks);

  return (
    <AppShell breadcrumb={[parent.key, 'Subtasks']}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href={`/tasks/${parent.id}`} className="inline-flex items-center gap-1 font-label text-label-md text-text-secondary hover:text-on-surface mb-1">
            <ArrowLeft className="w-3.5 h-3.5" /> Back to {parent.key}
          </Link>
          <h1 className="font-headline text-headline-lg text-on-surface">{parent.title}</h1>
          <p className="font-body text-body-sm text-text-secondary mt-0.5">
            Subtask Hierarchy (Max 5 Levels) · Rolled-up progress: <strong className="tabular-nums">{rolledUp}%</strong> (FR-TSK-08)
          </p>
        </div>
      </div>

      <form onSubmit={handleAdd} className="bg-surface border border-border rounded-md p-4 flex flex-wrap items-center gap-3">
        <Layers className="w-4 h-4 text-primary shrink-0" />
        <span className="font-label text-label-md text-text-secondary">
          Parent: <strong className="font-mono text-on-surface">{tasks.find((t) => t.id === targetParentId)?.key ?? parent.key}</strong>
        </span>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="New subtask title..."
          className="flex-1 min-w-[220px] h-9 px-3 rounded border border-border-strong bg-surface text-body-sm"
        />
        <button type="submit" className="h-9 px-4 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md inline-flex items-center gap-1.5">
          <Plus className="w-4 h-4" /> Add Subtask
        </button>
      </form>

      <div>{renderBranch(parent.id, 1) ?? <p className="text-body-sm text-text-secondary">No subtasks yet.</p>}</div>
    </AppShell>
  );
}
