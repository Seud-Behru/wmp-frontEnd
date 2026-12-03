'use client';

import { KeyRound, Laptop, ShieldCheck, Smartphone } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useCurrentUser } from '@/components/hooks/useCurrentUser';
import { AppShell } from '@/components/layout/AppShell';
import { useWmpStore } from '@/lib/store/wmpStore';

export default function SecuritySessionsPage() {
  const { user } = useCurrentUser();
  const updateUserPreferences = useWmpStore((s) => s.updateUserPreferences);
  const [sessions, setSessions] = useState([
    { id: 's-1', device: 'Chrome 131 · Windows 11 (Current)', ip: '196.188.12.44', lastActive: 'Just now', current: true },
    { id: 's-2', device: 'Mobile Safari · iOS 18', ip: '196.188.15.20', lastActive: '2h ago', current: false },
  ]);

  return (
    <AppShell breadcrumb={['Account Security & Sessions']}>
      <nav className="flex items-center gap-1 border-b border-border overflow-x-auto">
        <Link href="/profile" className="px-3 py-2 font-label text-label-md text-text-secondary hover:text-on-surface">Profile &amp; Preferences</Link>
        <Link href="/privacy" className="px-3 py-2 font-label text-label-md text-text-secondary hover:text-on-surface">Privacy &amp; Data</Link>
        <Link href="/security" className="px-3 py-2 font-label text-label-md text-primary border-b-2 border-primary">Security &amp; Sessions</Link>
      </nav>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <section className="lg:col-span-5 bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="font-title text-title-md text-on-surface flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-primary" /> Multi-Factor Auth (FR-AUTH-08)
            </h2>
            <span className={`px-2 py-0.5 rounded font-label text-label-sm ${user.mfaEnabled ? 'bg-success-tint text-on-success-tint' : 'bg-surface-subtle text-text-secondary'}`}>
              {user.mfaEnabled ? 'Enabled' : 'Disabled'}
            </span>
          </div>
          <p className="font-body text-body-sm text-text-secondary">
            Protect Admin and Manager accounts with TOTP authenticator verification.
          </p>
          <button
            type="button"
            onClick={() => updateUserPreferences(user.id, { mfaEnabled: !user.mfaEnabled })}
            className="h-9 px-4 rounded bg-primary text-on-primary font-label text-label-md inline-flex items-center justify-center gap-1.5"
          >
            <KeyRound className="w-4 h-4" />
            <span>{user.mfaEnabled ? 'Disable TOTP MFA' : 'Enable TOTP MFA'}</span>
          </button>
        </section>

        <section className="lg:col-span-7 bg-surface border border-border rounded-md overflow-hidden">
          <div className="px-gutter-lg py-3 border-b border-border">
            <h2 className="font-title text-title-md text-on-surface">Active Sessions &amp; Devices (FR-AUTH-10)</h2>
          </div>
          <div className="divide-y divide-border">
            {sessions.map((s) => (
              <div key={s.id} className="px-gutter-lg py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  {s.device.includes('iOS') ? <Smartphone className="w-4 h-4 text-text-secondary" /> : <Laptop className="w-4 h-4 text-primary" />}
                  <div>
                    <div className="font-title text-title-sm text-on-surface">{s.device}</div>
                    <div className="font-mono text-label-sm text-text-secondary">{s.ip} · {s.lastActive}</div>
                  </div>
                </div>
                {!s.current && (
                  <button
                    type="button"
                    onClick={() => setSessions((prev) => prev.filter((x) => x.id !== s.id))}
                    className="px-2.5 py-1 rounded border border-danger text-danger hover:bg-danger-tint font-label text-label-sm"
                  >
                    Revoke
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
