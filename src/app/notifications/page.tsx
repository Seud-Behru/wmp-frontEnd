'use client';

import { Bell, CheckCircle2, Mail, MessageSquare, ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { useWmpStore } from '@/lib/store/wmpStore';

export default function NotificationsPage() {
  const notifications = useWmpStore((s) => s.notifications);
  const markRead = useWmpStore((s) => s.markNotificationRead);
  const markAllRead = useWmpStore((s) => s.markAllNotificationsRead);

  const [tab, setTab] = useState<'INBOX' | 'PREFS' | 'DELIVERY' | 'TEMPLATES'>('INBOX');
  const [quietStart, setQuietStart] = useState('21:00');
  const [quietEnd, setQuietEnd] = useState('07:30');
  const [digest, setDigest] = useState('DAILY');
  const [tplLang, setTplLang] = useState<'en' | 'am'>('en');

  return (
    <AppShell breadcrumb={['Notifications']}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Notifications</h1>
          <p className="font-body text-body-sm text-text-secondary mt-0.5">
            In-app notification center, quiet hours, delivery queue, and localized templates (FR-NTF-01 to FR-NTF-09).
          </p>
        </div>
        {tab === 'INBOX' && (
          <button
            type="button"
            onClick={() => markAllRead()}
            className="h-9 px-3.5 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-md"
          >
            Mark all read
          </button>
        )}
      </div>

      <nav className="flex items-center gap-1 border-b border-border overflow-x-auto">
        {(
          [
            { id: 'INBOX', label: 'Notification Center' },
            { id: 'PREFS', label: 'Preferences & Quiet Hours' },
            { id: 'DELIVERY', label: 'Delivery Queue' },
            { id: 'TEMPLATES', label: 'Message Templates' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3 py-2 font-label text-label-md border-b-2 whitespace-nowrap ${
              tab === t.id ? 'border-primary text-primary' : 'border-transparent text-text-secondary hover:text-on-surface'
            }`}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {tab === 'INBOX' && (
        <section className="bg-surface border border-border rounded-md divide-y divide-border">
          {notifications.map((n) => (
            <div key={n.id} className={`p-gutter-md flex items-start justify-between gap-3 ${n.read ? '' : 'bg-primary-tint/20'}`}>
              <div className="flex items-start gap-3">
                <Bell className="w-4 h-4 text-primary mt-1 shrink-0" />
                <div>
                  <div className="font-title text-title-sm text-on-surface">{n.title}</div>
                  <p className="font-body text-body-sm text-text-secondary mt-0.5">{n.body}</p>
                  <div className="flex items-center gap-3 mt-1 text-label-sm text-text-muted">
                    <span>Channel: {n.channel}</span>
                    {n.taskId && (
                      <Link href={`/tasks/${n.taskId}`} className="text-primary hover:underline font-mono">
                        Open {n.taskKey}
                      </Link>
                    )}
                  </div>
                </div>
              </div>
              {!n.read && (
                <button
                  type="button"
                  onClick={() => markRead(n.id)}
                  className="px-2.5 py-1 rounded border border-border bg-surface text-label-sm hover:bg-surface-subtle shrink-0"
                >
                  Mark read
                </button>
              )}
            </div>
          ))}
        </section>
      )}

      {tab === 'PREFS' && (
        <section className="bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-4 max-w-2xl">
          <div className="p-3 rounded border border-border bg-surface-subtle flex items-center gap-2 text-body-sm text-text-secondary">
            <ShieldAlert className="w-4 h-4 text-primary shrink-0" />
            <span>Security notices cannot be turned off (BR-12).</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-label text-label-md mb-1">Quiet Hours Start</label>
              <input type="time" value={quietStart} onChange={(e) => setQuietStart(e.target.value)} className="w-full h-9 px-2.5 rounded border border-border-strong" />
            </div>
            <div>
              <label className="block font-label text-label-md mb-1">Quiet Hours End</label>
              <input type="time" value={quietEnd} onChange={(e) => setQuietEnd(e.target.value)} className="w-full h-9 px-2.5 rounded border border-border-strong" />
            </div>
            <div>
              <label className="block font-label text-label-md mb-1">Digest Cadence</label>
              <select value={digest} onChange={(e) => setDigest(e.target.value)} className="w-full h-9 px-2.5 rounded border border-border-strong text-body-sm">
                <option value="DAILY">Daily summary (18:00 EAT)</option>
                <option value="WEEKLY">Weekly summary (Fri 17:00)</option>
                <option value="OFF">Disabled</option>
              </select>
            </div>
          </div>
        </section>
      )}

      {tab === 'DELIVERY' && (
        <section className="bg-surface border border-border rounded-md overflow-x-auto">
          <table className="w-full min-w-[600px] text-left border-collapse">
            <thead className="bg-surface-subtle border-b border-border">
              <tr>
                <th className="px-4 py-2.5 font-label text-label-sm text-text-secondary uppercase">Channel</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Event</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Status</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Retries</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-body-sm">
              <tr>
                <td className="px-4 py-2.5 flex items-center gap-1.5"><Mail className="w-4 h-4 text-primary" /> Email</td>
                <td className="px-3 py-2.5">Missing work log reminder</td>
                <td className="px-3 py-2.5 text-success inline-flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> Delivered</td>
                <td className="px-3 py-2.5 font-mono">0</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 flex items-center gap-1.5"><MessageSquare className="w-4 h-4 text-primary" /> Telegram</td>
                <td className="px-3 py-2.5">ERP-05 Blocker Alert</td>
                <td className="px-3 py-2.5 text-success inline-flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> Delivered</td>
                <td className="px-3 py-2.5 font-mono">0</td>
              </tr>
            </tbody>
          </table>
        </section>
      )}

      {tab === 'TEMPLATES' && (
        <section className="bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-3 max-w-2xl">
          <div className="flex items-center justify-between">
            <h2 className="font-title text-title-md text-on-surface">Localized Notification Template (FR-NTF-09)</h2>
            <select value={tplLang} onChange={(e) => setTplLang(e.target.value as 'en' | 'am')} className="h-8 px-2.5 rounded border border-border-strong text-label-sm">
              <option value="en">English (en)</option>
              <option value="am">Amharic (am)</option>
            </select>
          </div>
          <textarea
            rows={4}
            readOnly
            value={
              tplLang === 'en'
                ? 'Reminder: Your daily work log for {{date}} is still open. Reply with /log {{taskKey}} 2h <activity>.'
                : 'ማሳሰቢያ፡ የ{{date}} የዕለት ተዕለት የሥራ መዝገብዎ ገና አልተሞላም። /log {{taskKey}} 2h <activity> በመላክ ያስመዝግቡ።'
            }
            className="w-full p-3 rounded border border-border-strong bg-surface-subtle text-body-sm"
          />
        </section>
      )}
    </AppShell>
  );
}
