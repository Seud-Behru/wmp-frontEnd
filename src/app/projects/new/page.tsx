'use client';

import { ArrowLeft, Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useCurrentUser } from '@/components/hooks/useCurrentUser';
import { AppShell } from '@/components/layout/AppShell';
import { useWmpStore } from '@/lib/store/wmpStore';
import type { ProjectCompletionRule, ProjectVisibility } from '@/lib/types/wmp';

export default function CreateProjectPage() {
  const router = useRouter();
  const { user } = useCurrentUser();
  const teams = useWmpStore((s) => s.teams);
  const workflows = useWmpStore((s) => s.workflows);
  const createProject = useWmpStore((s) => s.createProject);

  const [key, setKey] = useState('ODOO');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Odoo');
  const [template, setTemplate] = useState('Software Development Project');
  const [visibility, setVisibility] = useState<ProjectVisibility>('TEAM');
  const [completionRule, setCompletionRule] = useState<ProjectCompletionRule>('ALL_ASSIGNEES_DONE');
  const [workflowId, setWorkflowId] = useState(workflows[0]?.id ?? 'wf-standard');
  const [startDate, setStartDate] = useState('2026-12-01');
  const [endDate, setEndDate] = useState('2027-01-30');
  const [estimatedHours, setEstimatedHours] = useState('160');
  const [noExternalAi, setNoExternalAi] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !key.trim()) return;
    const created = createProject({
      key: key.trim().toUpperCase(),
      name: name.trim(),
      description: description.trim() || `Created from ${template} template.`,
      category,
      type: template,
      ownerId: user.id,
      teamIds: [teams[0]?.id ?? 'team-erp'],
      members: [{ userId: user.id, projectRole: user.role }],
      workflowId,
      completionRule,
      visibility,
      status: 'ACTIVE',
      startDate,
      endDate,
      estimatedHours: Number(estimatedHours) || undefined,
      tags: [category],
      noExternalAi,
    });
    router.push(`/projects/${created.id}`);
  };

  return (
    <AppShell breadcrumb={['Projects', 'Create project']}>
      <div>
        <Link href="/projects" className="inline-flex items-center gap-1 font-label text-label-md text-text-secondary hover:text-on-surface mb-1">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to projects
        </Link>
        <h1 className="font-headline text-headline-lg text-on-surface">Create project</h1>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <div className="lg:col-span-8 flex flex-col gap-gutter-md">
          <section className="bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-4">
            <h2 className="font-title text-title-md text-on-surface border-b border-border pb-2">Basic information</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block font-label text-label-md text-on-surface mb-1">Project Key</label>
                <input
                  type="text"
                  maxLength={8}
                  value={key}
                  onChange={(e) => setKey(e.target.value.toUpperCase())}
                  className="w-full h-9 px-3 rounded border border-border-strong bg-surface font-mono text-mono-sm uppercase"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-label text-label-md text-on-surface mb-1">Project Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Bahir Dar Branch ERP Rollout"
                  className="w-full h-9 px-3 rounded border border-border-strong bg-surface text-body-sm"
                />
              </div>
            </div>
            <div>
              <label className="block font-label text-label-md text-on-surface mb-1">Description</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full p-3 rounded border border-border-strong bg-surface text-body-sm"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-label text-label-md text-on-surface mb-1">Category / Track (FR-PRJ-02)</label>
                <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm">
                  <option>Odoo</option>
                  <option>Golang</option>
                  <option>Flutter</option>
                  <option>Node.js</option>
                  <option>Full Stack</option>
                  <option>Operations</option>
                </select>
              </div>
              <div>
                <label className="block font-label text-label-md text-on-surface mb-1">Project Template (FR-PRJ-07)</label>
                <select value={template} onChange={(e) => setTemplate(e.target.value)} className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm">
                  <option>Software Development Project</option>
                  <option>ERP Implementation Project</option>
                  <option>Training Program Project</option>
                  <option>Internal Operations Project</option>
                </select>
              </div>
            </div>
          </section>

          <section className="bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-4">
            <h2 className="font-title text-title-md text-on-surface border-b border-border pb-2">Schedule, Workflow &amp; Visibility</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block font-label text-label-md text-on-surface mb-1">Start Date</label>
                <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm tabular-nums" />
              </div>
              <div>
                <label className="block font-label text-label-md text-on-surface mb-1">End Date</label>
                <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm tabular-nums" />
              </div>
              <div>
                <label className="block font-label text-label-md text-on-surface mb-1">Effort Budget (hours)</label>
                <input type="number" value={estimatedHours} onChange={(e) => setEstimatedHours(e.target.value)} className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface font-mono text-mono-sm" />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block font-label text-label-md text-on-surface mb-1">Visibility (FR-RBAC-05)</label>
                <select value={visibility} onChange={(e) => setVisibility(e.target.value as ProjectVisibility)} className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm">
                  <option value="PRIVATE">Private (members only)</option>
                  <option value="TEAM">Team</option>
                  <option value="DEPARTMENT">Department</option>
                  <option value="COMPANY">Company</option>
                </select>
              </div>
              <div>
                <label className="block font-label text-label-md text-on-surface mb-1">Workflow</label>
                <select value={workflowId} onChange={(e) => setWorkflowId(e.target.value)} className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm">
                  {workflows.map((w) => (
                    <option key={w.id} value={w.id}>{w.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-label text-label-md text-on-surface mb-1">Task Done Rule (FR-TSK-06)</label>
                <select value={completionRule} onChange={(e) => setCompletionRule(e.target.value as ProjectCompletionRule)} className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm">
                  <option value="ALL_ASSIGNEES_DONE">All assignees done</option>
                  <option value="ANY_ASSIGNEE_DONE">Any assignee done</option>
                  <option value="MANUAL">Manual</option>
                </select>
              </div>
            </div>

            <label className="flex items-center gap-2 pt-1 font-label text-label-md text-on-surface cursor-pointer">
              <input
                type="checkbox"
                checked={noExternalAi}
                onChange={(e) => setNoExternalAi(e.target.checked)}
                className="w-4 h-4 rounded-sm border-border-strong text-primary"
              />
              <span>Flag &ldquo;No external AI&rdquo; (FR-AI-19)</span>
            </label>
          </section>
        </div>

        <aside className="lg:col-span-4 bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-3">
          <h2 className="font-title text-title-md text-on-surface">Project Summary</h2>
          <div className="text-body-sm text-text-secondary flex flex-col gap-2">
            <div>Key: <span className="font-mono text-primary">{key || '—'}</span></div>
            <div>Category: <strong className="text-on-surface">{category}</strong></div>
            <div>Visibility: <strong className="text-on-surface">{visibility}</strong></div>
            <div>Template: <strong className="text-on-surface">{template}</strong></div>
          </div>
          <button
            type="submit"
            className="mt-2 h-10 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg inline-flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Create project
          </button>
        </aside>
      </form>
    </AppShell>
  );
}
