'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { AppShell } from '@/components/layout/AppShell';
import { useWmpStore } from '@/lib/store/wmpStore';

export default function EditWorkflowPage() {
  const params = useParams<{ id: string }>();
  const workflows = useWmpStore((s) => s.workflows);
  const wf = workflows.find((w) => w.id === params.id) ?? workflows[0];

  return (
    <AppShell breadcrumb={['Workflows', wf.name]}>
      <div>
        <Link href="/workflows" className="inline-flex items-center gap-1 font-label text-label-md text-text-secondary hover:text-on-surface mb-1">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Workflows
        </Link>
        <h1 className="font-headline text-headline-lg text-on-surface">Edit Workflow — {wf.name}</h1>
      </div>

      <section className="bg-surface border border-border rounded-md p-gutter-lg">
        <h2 className="font-title text-title-md text-on-surface mb-3">Status Sequence &amp; Categories</h2>
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
          {wf.statuses.map((st) => (
            <div key={st.id} className="p-3 rounded border border-border bg-background">
              <div className="font-mono text-label-sm text-text-muted">#{st.order} · {st.category}</div>
              <div className="font-title text-title-sm text-on-surface mt-1">{st.name}</div>
              {st.wipLimit && (
                <div className="font-label text-label-sm text-primary mt-1">WIP limit: {st.wipLimit}</div>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="bg-surface border border-border rounded-md overflow-x-auto">
        <div className="px-gutter-lg py-3 border-b border-border">
          <h2 className="font-title text-title-md text-on-surface">Allowed Transitions &amp; Rules (FR-WFL-02)</h2>
        </div>
        <table className="w-full min-w-[640px] text-left border-collapse">
          <thead className="bg-surface-subtle border-b border-border">
            <tr>
              <th className="px-4 py-2.5 font-label text-label-sm text-text-secondary uppercase">From</th>
              <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">To</th>
              <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Requires Comment</th>
              <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Requires Approval</th>
              <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Allowed Roles</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border text-body-sm">
            {wf.transitions.map((tr, i) => {
              const fromName = wf.statuses.find((s) => s.id === tr.fromStatusId)?.name ?? tr.fromStatusId;
              const toName = wf.statuses.find((s) => s.id === tr.toStatusId)?.name ?? tr.toStatusId;
              return (
                <tr key={i}>
                  <td className="px-4 py-2.5 font-medium">{fromName}</td>
                  <td className="px-3 py-2.5 font-medium text-primary">{toName}</td>
                  <td className="px-3 py-2.5">{tr.requiresComment ? 'Yes (AT-12)' : 'No'}</td>
                  <td className="px-3 py-2.5">{tr.requiresApproval ? 'Yes' : 'No'}</td>
                  <td className="px-3 py-2.5 font-mono text-label-sm text-text-secondary">{tr.allowedRoles.join(', ')}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </AppShell>
  );
}
