'use client';

import { CheckCircle2, Moon, Sun } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useCurrentUser } from '@/components/hooks/useCurrentUser';
import { AppShell } from '@/components/layout/AppShell';
import { AvatarCircle } from '@/components/ui/Badges';
import { useWmpStore } from '@/lib/store/wmpStore';
import { ROLE_LABELS } from '@/lib/utils/permissions';

export default function MyProfilePreferencesPage() {
  const { user } = useCurrentUser();
  const darkMode = useWmpStore((s) => s.darkMode);
  const toggleDarkMode = useWmpStore((s) => s.toggleDarkMode);
  const updateUserPreferences = useWmpStore((s) => s.updateUserPreferences);
  const [saved, setSaved] = useState(false);

  return (
    <AppShell breadcrumb={['My Profile & Preferences']}>
      <nav className="flex items-center gap-1 border-b border-border overflow-x-auto">
        <Link href="/profile" className="px-3 py-2 font-label text-label-md text-primary border-b-2 border-primary">Profile &amp; Preferences</Link>
        <Link href="/privacy" className="px-3 py-2 font-label text-label-md text-text-secondary hover:text-on-surface">Privacy &amp; Data</Link>
        <Link href="/security" className="px-3 py-2 font-label text-label-md text-text-secondary hover:text-on-surface">Security &amp; Sessions</Link>
      </nav>

      <div className="bg-surface border border-border rounded-md p-gutter-lg flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <AvatarCircle initials={user.initials} size="lg" highlight />
          <div>
            <h1 className="font-headline text-headline-lg text-on-surface">{user.fullName}</h1>
            <p className="font-body text-body-sm text-text-secondary">
              {user.jobTitle} · {ROLE_LABELS[user.role]} · {user.email}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={toggleDarkMode}
          className="h-9 px-3.5 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-md inline-flex items-center gap-2"
        >
          {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          <span>{darkMode ? 'Light mode' : 'Dark mode (FR-GEN-04)'}</span>
        </button>
      </div>

      {saved && (
        <div className="p-3 rounded border border-success bg-success-tint text-on-success-tint font-label text-label-md flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" /> Personal preferences updated.
        </div>
      )}

      <section className="bg-surface border border-border rounded-md p-gutter-lg grid grid-cols-1 md:grid-cols-2 gap-4 max-w-3xl">
        <div>
          <label className="block font-label text-label-md text-on-surface mb-1">Interface Language (FR-GEN-02)</label>
          <select
            value={user.locale}
            onChange={(e) => {
              updateUserPreferences(user.id, { locale: e.target.value as 'en' | 'am' });
              setSaved(true);
            }}
            className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
          >
            <option value="en">English (en)</option>
            <option value="am">አማርኛ — Amharic (Ready)</option>
          </select>
        </div>

        <div>
          <label className="block font-label text-label-md text-on-surface mb-1">Calendar Display (FR-GEN-03)</label>
          <select
            value={user.calendarMode}
            onChange={(e) => {
              updateUserPreferences(user.id, { calendarMode: e.target.value as 'gregorian' | 'ethiopian' });
              setSaved(true);
            }}
            className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
          >
            <option value="gregorian">Gregorian (DD-MMM-YYYY)</option>
            <option value="ethiopian">Ethiopian Calendar (EC)</option>
          </select>
        </div>

        <label className="flex items-center gap-2 font-label text-label-md text-on-surface cursor-pointer md:col-span-2 pt-2">
          <input
            type="checkbox"
            checked={Boolean(user.aiOptOut)}
            onChange={(e) => {
              updateUserPreferences(user.id, { aiOptOut: e.target.checked });
              setSaved(true);
            }}
            className="w-4 h-4 rounded-sm border-border-strong text-primary"
          />
          <span>Opt out of AI Assistant features personally (FR-AI-24)</span>
        </label>
      </section>
    </AppShell>
  );
}
