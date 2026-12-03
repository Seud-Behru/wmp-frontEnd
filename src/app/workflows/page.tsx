'use client';

import { GitBranch, Zap } from 'lucide-react';
import Link from 'next/link';
import { AppShell } from '@/components/layout/AppShell';
import { useWmpStore } from '@/lib/store/wmpStore';

export default function WorkflowsPage() {
  const workflows = useWmpStore((s) => s.workflows);

  return (
    <AppShell breadcrumb={['Workflows']}>
      <nav aria-label="Workflow sections" className="flex items-center gap-1 border-b border-border overflow-x-auto">
        <Link href="/workflows" className="px-3 py-2 font-label text-label-md text-primary border-b-2 border-primary">Workflows</Link>
        <Link href="/automation" className="px-3 py-2 font-label text-label-md text-text-secondary hover:text-on-surface">Automation Rules</Link>
        <Link href="/approvals" className="px-3 py-2 font-label text-label-md text-text-secondary hover:text-on-surface">Approvals</Link>
      </nav>

      <div>
        <h1 className="font-headline text-headline-lg text-on-surface">Workflows</h1>
        <p className="font-body text-body-sm text-text-secondary mt-0.5">
          Configurable statuses, allowed transitions, and role/comment rules (BR-09, FR-WFL-01, FR-WFL-02).
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
        {workflows.map((wf) => (
          <Link
            key={wf.id}
            href={`/workflows/${wf.id}`}
            className="bg-surface border border-border hover:border-primary rounded-md p-gutter-lg flex flex-col gap-3"
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-title text-title-md text-on-surface">
                <GitBranch className="w-4 h-4 text-primary" /> {wf.name}
              </span>
              {wf.isDefault && (
                <span className="px-2 py-0.5 rounded bg-primary-tint text-on-primary-tint font-label text-label-sm">
                  Default
                </span>
              )}
            </div>
            <p className="font-body text-body-sm text-text-secondary">{wf.description}</p>
            <div className="flex flex-wrap gap-1.5">
              {wf.statuses.map((st) => (
                <span key={st.id} className="px-2 py-0.5 rounded bg-surface-subtle border border-border font-label text-label-sm">
                  {st.name}
                </span>
              ))}
            </div>
            <div className="pt-2 border-t border-border text-label-sm text-text-secondary flex items-center justify-between">
              <span>{wf.transitions.length} transition rules</span>
              <span className="text-primary inline-flex items-center gap-1">
                <Zap className="w-3.5 h-3.5" /> Configure →
              </span>
            </div>
          </Link>
        ))}
      </div>
    </AppShell>
  );
}
