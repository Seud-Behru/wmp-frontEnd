'use client';

import { Play, Zap } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { useWmpStore } from '@/lib/store/wmpStore';

export default function AutomationRulesPage() {
  const rules = useWmpStore((s) => s.automationRules);
  const toggleRule = useWmpStore((s) => s.toggleAutomationRule);
  const [dryRunResult, setDryRunResult] = useState<string | null>(null);

  return (
    <AppShell breadcrumb={['Workflows', 'Automation Rules']}>
      <nav aria-label="Workflow sections" className="flex items-center gap-1 border-b border-border overflow-x-auto">
        <Link href="/workflows" className="px-3 py-2 font-label text-label-md text-text-secondary hover:text-on-surface">Workflows</Link>
        <Link href="/automation" className="px-3 py-2 font-label text-label-md text-primary border-b-2 border-primary">Automation Rules</Link>
        <Link href="/approvals" className="px-3 py-2 font-label text-label-md text-text-secondary hover:text-on-surface">Approvals</Link>
      </nav>

      <div>
        <h1 className="font-headline text-headline-lg text-on-surface">Automation Rules</h1>
        <p className="font-body text-body-sm text-text-secondary mt-0.5">
          Trigger → Condition → Action rules with dry run and execution logs (FR-WFL-04, FR-WFL-05).
        </p>
      </div>

      {dryRunResult && (
        <div role="status" className="p-3 rounded border border-success bg-success-tint text-on-success-tint font-label text-label-md">
          {dryRunResult}
        </div>
      )}

      <div className="flex flex-col gap-3">
        {rules.map((r) => (
          <div key={r.id} className="bg-surface border border-border rounded-md p-gutter-lg flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-primary" />
                <span className="font-title text-title-md text-on-surface">{r.name}</span>
                <span className={`px-2 py-0.5 rounded font-label text-label-sm ${r.enabled ? 'bg-success-tint text-on-success-tint' : 'bg-surface-subtle text-text-muted'}`}>
                  {r.enabled ? 'Enabled' : 'Disabled'}
                </span>
              </div>
              <div className="font-body text-body-sm text-text-secondary">
                <strong>When:</strong> {r.trigger} · <strong>If:</strong> {r.condition} · <strong>Then:</strong> {r.action}
              </div>
              <div className="font-mono text-label-sm text-text-muted">Runs: {r.runCount}</div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDryRunResult(`Dry run for "${r.name}": matched 2 open items, would dispatch 1 notification.`)}
                className="h-9 px-3 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-sm inline-flex items-center gap-1"
              >
                <Play className="w-3.5 h-3.5" /> Dry run
              </button>
              <button
                type="button"
                onClick={() => toggleRule(r.id)}
                className="h-9 px-3 rounded bg-primary text-on-primary font-label text-label-sm"
              >
                {r.enabled ? 'Disable' : 'Enable'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </AppShell>
  );
}
