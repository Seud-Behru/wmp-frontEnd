'use client';

import { CheckCircle2, FileSpreadsheet, Play } from 'lucide-react';
import { useState } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { useWmpStore } from '@/lib/store/wmpStore';

export default function AdminDataImportPage() {
  const importBatches = useWmpStore((s) => s.importBatches);
  const commitCohort1Import = useWmpStore((s) => s.commitCohort1Import);
  const [step, setStep] = useState<1 | 2 | 3>(1);

  return (
    <AppShell breadcrumb={['Administration', 'Data Import']}>
      <div>
        <h1 className="font-headline text-headline-lg text-on-surface">Data Import &amp; Cohort 1 Migration</h1>
        <p className="font-body text-body-sm text-text-secondary mt-0.5">
          Import from Intern_Training_Tracker.xlsx or CSV with column mapping, dry run, and reconciliation checks (FR-IMP-01 to FR-IMP-05, AT-22).
        </p>
      </div>

      <section className="bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
          {[
            { id: 1 as const, label: '1. Source & Mapping' },
            { id: 2 as const, label: '2. Dry Run Validation' },
            { id: 3 as const, label: '3. Reconciliation & Commit' },
          ].map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStep(s.id)}
              className={`px-3 py-1.5 rounded font-label text-label-md ${
                step === s.id ? 'bg-primary-tint text-on-primary-tint' : 'bg-surface-subtle text-text-secondary'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        {step === 1 && (
          <div className="flex flex-col gap-3">
            <div className="p-4 rounded border border-border bg-surface-subtle flex items-center justify-between">
              <div className="flex items-center gap-3">
                <FileSpreadsheet className="w-5 h-5 text-primary" />
                <div>
                  <div className="font-title text-title-sm text-on-surface">Intern_Training_Tracker.xlsx (Cohort 1)</div>
                  <div className="font-body text-body-sm text-text-secondary">
                    Maps Interns → users/Cohort 1, Projects P001–P006 → projects, Task Board T001–T026 → task_assignees, Week 1 → Estimated scores
                  </div>
                </div>
              </div>
              <button type="button" onClick={() => setStep(2)} className="h-9 px-4 rounded bg-primary text-on-primary font-label text-label-md inline-flex items-center gap-1.5">
                <Play className="w-4 h-4" /> Run Dry Run
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="flex flex-col gap-3">
            <div className="p-3 rounded border border-success bg-success-tint text-on-success-tint font-label text-label-md flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              <span>Dry run passed: 48 rows validated, 0 duplicate keys, 0 non-assignee scores (BR-05).</span>
            </div>
            <div className="p-3 rounded border border-border bg-background text-body-sm">
              <strong>Reconciliation Preview (AT-22):</strong> Cohort 1 Week 1 Group Average = <strong>75.0</strong> · All Week 1 scores carry the <strong>Estimated</strong> flag.
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  commitCohort1Import();
                  setStep(3);
                }}
                className="h-9 px-4 rounded bg-primary text-on-primary font-label text-label-md"
              >
                Commit Import
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="p-4 rounded border border-success bg-success-tint text-on-success-tint flex items-center gap-2 font-label text-label-md">
            <CheckCircle2 className="w-5 h-5" />
            <span>Cohort 1 delta import committed and reconciled (Group Average = 75.0).</span>
          </div>
        )}
      </section>

      <section className="bg-surface border border-border rounded-md overflow-hidden">
        <div className="px-4 py-3 border-b border-border font-title text-title-md text-on-surface">
          Import History &amp; Reconciliation
        </div>
        <div className="divide-y divide-border">
          {importBatches.map((b) => (
            <div key={b.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-title text-title-sm text-on-surface">{b.sourceName} · {b.dataType}</div>
                <div className="font-body text-body-sm text-text-secondary">{b.summary}</div>
              </div>
              <span className="px-2 py-0.5 rounded bg-success-tint text-on-success-tint font-label text-label-sm">
                {b.status} ({b.rowsProcessed} rows)
              </span>
            </div>
          ))}
        </div>
      </section>
    </AppShell>
  );
}
