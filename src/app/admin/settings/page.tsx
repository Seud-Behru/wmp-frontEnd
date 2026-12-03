'use client';

import { CheckCircle2, Download } from 'lucide-react';
import { useState } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { useWmpStore } from '@/lib/store/wmpStore';
import type { EvaluationVisibilityPolicy } from '@/lib/types/wmp';

export default function AdminSystemSettingsPage() {
  const settings = useWmpStore((s) => s.settings);
  const updateSettings = useWmpStore((s) => s.updateSettings);
  const projects = useWmpStore((s) => s.projects);
  const tasks = useWmpStore((s) => s.tasks);
  const users = useWmpStore((s) => s.users);

  const [orgName, setOrgName] = useState(settings.orgName);
  const [timezone, setTimezone] = useState(settings.timezone);
  const [evalPolicy, setEvalPolicy] = useState<EvaluationVisibilityPolicy>(settings.evalVisibilityPolicy);
  const [maxUploadMb, setMaxUploadMb] = useState(String(settings.maxUploadMb));
  const [saved, setSaved] = useState(false);

  const exportFullOrgJson = () => {
    const payload = { settings, users, projects, tasks };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'simbatech_wmp_full_export.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AppShell breadcrumb={['Administration', 'System Settings']}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">System Settings</h1>
          <p className="font-body text-body-sm text-text-secondary mt-0.5">
            Regional defaults, evaluation visibility policy (FR-EVL-11), security, and open-format portability export (FR-SET-01, FR-IMP-06).
          </p>
        </div>
        <button
          type="button"
          onClick={exportFullOrgJson}
          className="h-9 px-3.5 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-md inline-flex items-center gap-1.5"
        >
          <Download className="w-4 h-4" /> Export All Org Data (JSON)
        </button>
      </div>

      {saved && (
        <div className="p-3 rounded border border-success bg-success-tint text-on-success-tint font-label text-label-md flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" /> Organization-wide settings saved.
        </div>
      )}

      <section className="bg-surface border border-border rounded-md p-gutter-lg grid grid-cols-1 md:grid-cols-2 gap-4 max-w-4xl">
        <div>
          <label className="block font-label text-label-md mb-1">Organization Name</label>
          <input type="text" value={orgName} onChange={(e) => setOrgName(e.target.value)} className="w-full h-9 px-3 rounded border border-border-strong text-body-sm" />
        </div>
        <div>
          <label className="block font-label text-label-md mb-1">Default Time Zone</label>
          <select value={timezone} onChange={(e) => setTimezone(e.target.value)} className="w-full h-9 px-2.5 rounded border border-border-strong text-body-sm">
            <option value="Africa/Addis_Ababa">Africa/Addis_Ababa (EAT, UTC+3)</option>
            <option value="UTC">UTC</option>
          </select>
        </div>
        <div>
          <label className="block font-label text-label-md mb-1">Evaluation Visibility Policy (FR-EVL-11)</label>
          <select
            value={evalPolicy}
            onChange={(e) => setEvalPolicy(e.target.value as EvaluationVisibilityPolicy)}
            className="w-full h-9 px-2.5 rounded border border-border-strong text-body-sm"
          >
            <option value="HIDDEN">Hidden from evaluated member (Default)</option>
            <option value="REMARKS_ONLY">Remarks only</option>
            <option value="TOTALS_ONLY">Totals only</option>
            <option value="FULL">Full visibility</option>
          </select>
        </div>
        <div>
          <label className="block font-label text-label-md mb-1">Attachment Max Size (MB)</label>
          <input type="number" value={maxUploadMb} onChange={(e) => setMaxUploadMb(e.target.value)} className="w-full h-9 px-3 rounded border border-border-strong font-mono text-mono-sm" />
        </div>
        <div className="md:col-span-2 flex justify-end pt-2 border-t border-border">
          <button
            type="button"
            onClick={() => {
              updateSettings({
                orgName,
                timezone,
                evalVisibilityPolicy: evalPolicy,
                maxUploadMb: Number(maxUploadMb) || 10,
              });
              setSaved(true);
            }}
            className="h-9 px-4 rounded bg-primary text-on-primary font-label text-label-md"
          >
            Save Settings
          </button>
        </div>
      </section>
    </AppShell>
  );
}
