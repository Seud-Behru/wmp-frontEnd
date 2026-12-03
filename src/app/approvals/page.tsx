'use client';

import { Check, X } from 'lucide-react';
import Link from 'next/link';
import { AppShell } from '@/components/layout/AppShell';
import { useWmpStore } from '@/lib/store/wmpStore';

export default function ApprovalsPage() {
  const approvals = useWmpStore((s) => s.approvals);
  const users = useWmpStore((s) => s.users);
  const projects = useWmpStore((s) => s.projects);
  const decideApproval = useWmpStore((s) => s.decideApproval);

  return (
    <AppShell breadcrumb={['Approvals']}>
      <nav aria-label="Workflow sections" className="flex items-center gap-1 border-b border-border overflow-x-auto">
        <Link href="/workflows" className="px-3 py-2 font-label text-label-md text-text-secondary hover:text-on-surface">Workflows</Link>
        <Link href="/automation" className="px-3 py-2 font-label text-label-md text-text-secondary hover:text-on-surface">Automation Rules</Link>
        <Link href="/approvals" className="px-3 py-2 font-label text-label-md text-primary border-b-2 border-primary">Approvals</Link>
      </nav>

      <div>
        <h1 className="font-headline text-headline-lg text-on-surface">Approvals</h1>
        <p className="font-body text-body-sm text-text-secondary mt-0.5">
          Scope changes, task completions, reassignments, and timesheet sign-offs (FR-WFL-03).
        </p>
      </div>

      <div className="flex flex-col gap-3">
        {approvals.map((apr) => {
          const req = users.find((u) => u.id === apr.requestedBy);
          const proj = projects.find((p) => p.id === apr.projectId);
          return (
            <div key={apr.id} className="bg-surface border border-border rounded-md p-gutter-lg flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-surface-subtle font-mono text-label-sm">{apr.type}</span>
                  <span className="font-label text-label-sm text-text-secondary">{proj?.name}</span>
                  <span className={`px-2 py-0.5 rounded font-label text-label-sm ${
                    apr.status === 'APPROVED'
                      ? 'bg-success-tint text-on-success-tint'
                      : apr.status === 'REJECTED'
                      ? 'bg-danger-tint text-on-danger-tint'
                      : 'bg-warning-tint text-on-warning-tint'
                  }`}>
                    {apr.status}
                  </span>
                </div>
                <h2 className="font-title text-title-md text-on-surface mt-1">{apr.title}</h2>
                <p className="font-body text-body-sm text-text-secondary mt-0.5">{apr.description}</p>
                <span className="font-label text-label-sm text-text-muted mt-1 block">Requested by {req?.fullName}</span>
              </div>

              {apr.status === 'PENDING' && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => decideApproval(apr.id, 'APPROVED', 'Approved in WMP web')}
                    className="h-9 px-3.5 rounded bg-success text-on-success font-label text-label-md inline-flex items-center gap-1"
                  >
                    <Check className="w-4 h-4" /> Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => decideApproval(apr.id, 'REJECTED', 'Needs revision')}
                    className="h-9 px-3.5 rounded border border-border-strong bg-surface hover:bg-danger-tint hover:text-danger font-label text-label-md inline-flex items-center gap-1"
                  >
                    <X className="w-4 h-4" /> Reject
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </AppShell>
  );
}
