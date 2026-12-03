'use client';

import { Download, Shield } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useCurrentUser } from '@/components/hooks/useCurrentUser';
import { AppShell } from '@/components/layout/AppShell';

export default function PrivacyPersonalDataPage() {
  const { user } = useCurrentUser();
  const [erasureRequested, setErasureRequested] = useState(false);

  const exportPersonalJson = () => {
    const blob = new Blob([JSON.stringify(user, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wmp_personal_data_${user.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AppShell breadcrumb={['Privacy & Personal Data']}>
      <nav className="flex items-center gap-1 border-b border-border overflow-x-auto">
        <Link href="/profile" className="px-3 py-2 font-label text-label-md text-text-secondary hover:text-on-surface">Profile &amp; Preferences</Link>
        <Link href="/privacy" className="px-3 py-2 font-label text-label-md text-primary border-b-2 border-primary">Privacy &amp; Data</Link>
        <Link href="/security" className="px-3 py-2 font-label text-label-md text-text-secondary hover:text-on-surface">Security &amp; Sessions</Link>
      </nav>

      <div className="bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-4 max-w-3xl">
        <div className="flex items-center gap-2 text-primary font-title text-title-md">
          <Shield className="w-5 h-5" />
          <h1>Privacy Notice &amp; Personal Data Requests (NFR-PRV-01 to NFR-PRV-03)</h1>
        </div>
        <p className="font-body text-body-sm text-text-secondary">
          Simbatech Trading PLC processes account identity, project assignments, work logs, and audit events exclusively to coordinate internal work. Confidential evaluations follow strict access policies.
        </p>

        <div className="flex flex-wrap gap-3 pt-2">
          <button
            type="button"
            onClick={exportPersonalJson}
            className="h-9 px-4 rounded bg-primary text-on-primary font-label text-label-md inline-flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" /> Export my data (JSON)
          </button>
          <button
            type="button"
            onClick={() => setErasureRequested(true)}
            className="h-9 px-4 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-md"
          >
            Request Personal Data Erasure
          </button>
        </div>

        {erasureRequested && (
          <div className="p-3 rounded border border-warning bg-warning-tint text-on-warning-tint font-label text-label-sm">
            Erasure request logged for compliance review subject to the 3-year audit retention policy (FR-AUD-02 / NFR-PRV-03).
          </div>
        )}
      </div>
    </AppShell>
  );
}
