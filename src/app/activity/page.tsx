'use client';

import { Activity } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { useWmpStore } from '@/lib/store/wmpStore';

export default function ActivityFeedPage() {
  const auditLogs = useWmpStore((s) => s.auditLogs);
  const users = useWmpStore((s) => s.users);

  return (
    <AppShell breadcrumb={['Activity']}>
      <div>
        <h1 className="font-headline text-headline-lg text-on-surface">Activity Feed</h1>
        <p className="font-body text-body-sm text-text-secondary mt-0.5">
          Live organization and project activity across web, Telegram bot, AI assistant, and API channels (FR-COL-02).
        </p>
      </div>

      <section className="bg-surface border border-border rounded-md divide-y divide-border">
        {auditLogs.map((ev) => {
          const actor = users.find((u) => u.id === ev.userId);
          return (
            <div key={ev.id} className="p-gutter-md flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded bg-primary-tint text-on-primary-tint flex items-center justify-center shrink-0">
                  <Activity className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-title text-title-sm text-on-surface">
                    {actor?.fullName ?? 'System'} · {ev.action.replaceAll('_', ' ')}
                  </div>
                  <div className="font-body text-body-sm text-text-secondary">
                    Entity: <span className="font-mono text-mono-sm">{ev.entity} ({ev.entityId})</span> · Channel: <strong>{ev.channel}</strong>
                  </div>
                </div>
              </div>
              <span className="font-mono text-label-sm text-text-muted shrink-0">{ev.id}</span>
            </div>
          );
        })}
      </section>
    </AppShell>
  );
}
