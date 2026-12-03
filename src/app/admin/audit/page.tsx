'use client';

import { Search } from 'lucide-react';
import { useState } from 'react';
import { useCurrentUser } from '@/components/hooks/useCurrentUser';
import { AppShell } from '@/components/layout/AppShell';
import { useWmpStore } from '@/lib/store/wmpStore';
import type { AuditLogEntry } from '@/lib/types/wmp';
import { canViewAuditLog } from '@/lib/utils/permissions';

export default function AdminAuditLogPage() {
  const { user } = useCurrentUser();
  const auditLogs = useWmpStore((s) => s.auditLogs);
  const users = useWmpStore((s) => s.users);
  const [search, setSearch] = useState('');
  const [channel, setChannel] = useState('ALL');
  const [selected, setSelected] = useState<AuditLogEntry | null>(null);

  if (!canViewAuditLog(user.role)) {
    return (
      <AppShell breadcrumb={['Administration', 'Audit Log']}>
        <div className="bg-surface border border-border rounded-md p-8 text-center">
          <h1 className="font-headline text-headline-md text-on-surface">Audit Log Access Restricted</h1>
          <p className="font-body text-body-sm text-text-secondary mt-1">Only Owner, Admin, and scoped Managers can view the append-only audit log.</p>
        </div>
      </AppShell>
    );
  }

  const filtered = auditLogs.filter((ev) => {
    if (channel !== 'ALL' && ev.channel !== channel) return false;
    if (
      search &&
      !ev.id.toLowerCase().includes(search.toLowerCase()) &&
      !ev.action.toLowerCase().includes(search.toLowerCase()) &&
      !ev.entity.toLowerCase().includes(search.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  return (
    <AppShell breadcrumb={['Administration', 'Audit Log']}>
      <div>
        <h1 className="font-headline text-headline-lg text-on-surface">Audit Log</h1>
        <p className="font-body text-body-sm text-text-secondary mt-0.5">
          Append-only, 3-year retention log recording actor, IP, channel (web/telegram/ai/api), and before/after diffs (FR-AUD-01, AT-23).
        </p>
      </div>

      <div className="bg-surface border border-border rounded-md p-3 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search event ID, action, or entity..."
            className="w-full h-9 pl-9 pr-3 rounded border border-border-strong bg-surface text-body-sm"
          />
        </div>
        <select value={channel} onChange={(e) => setChannel(e.target.value)} className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm">
          <option value="ALL">All channels</option>
          <option value="web">web</option>
          <option value="telegram">telegram</option>
          <option value="ai">ai</option>
          <option value="api">api</option>
        </select>
      </div>

      <section className="bg-surface border border-border rounded-md overflow-x-auto">
        <table className="w-full min-w-[760px] text-left border-collapse">
          <thead className="bg-surface-subtle border-b border-border">
            <tr>
              <th className="px-4 py-2.5 font-label text-label-sm text-text-secondary uppercase">Event ID</th>
              <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Actor</th>
              <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Action</th>
              <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Entity</th>
              <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Channel</th>
              <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Diff</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border text-body-sm">
            {filtered.map((ev) => {
              const actor = users.find((u) => u.id === ev.userId);
              return (
                <tr key={ev.id} className="hover:bg-surface-subtle/50">
                  <td className="px-4 py-2.5 font-mono text-mono-sm text-primary">{ev.id}</td>
                  <td className="px-3 py-2.5 font-title text-title-sm text-on-surface">{actor?.fullName ?? ev.userId}</td>
                  <td className="px-3 py-2.5 font-mono text-label-sm">{ev.action}</td>
                  <td className="px-3 py-2.5 font-mono text-label-sm text-text-secondary">
                    {ev.entity} ({ev.entityId})
                  </td>
                  <td className="px-3 py-2.5">
                    <span className="px-2 py-0.5 rounded bg-surface-subtle font-mono text-label-sm">{ev.channel}</span>
                  </td>
                  <td className="px-3 py-2.5">
                    <button
                      type="button"
                      onClick={() => setSelected(ev)}
                      className="text-primary font-label text-label-sm hover:underline"
                    >
                      Inspect
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      {selected && (
        <div className="fixed inset-0 z-50 bg-on-background/30 flex items-center justify-center p-4" onClick={() => setSelected(null)}>
          <div className="w-full max-w-lg bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-3" onClick={(e) => e.stopPropagation()}>
            <h2 className="font-title text-title-md text-on-surface">Audit Event — {selected.id}</h2>
            <div className="font-mono text-label-sm text-text-secondary">
              IP: {selected.ip} · Channel: {selected.channel} · Time: {selected.at}
            </div>
            <pre className="p-3 rounded border border-border bg-background text-xs font-mono overflow-x-auto">
              {JSON.stringify({ before: selected.before ?? null, after: selected.after ?? null }, null, 2)}
            </pre>
            <div className="flex justify-end">
              <button type="button" onClick={() => setSelected(null)} className="h-9 px-4 rounded bg-primary text-on-primary font-label text-label-md">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
