'use client';

import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, RefreshCw, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { ForbiddenState } from '@/components/feedback/ForbiddenState';
import { AppShell } from '@/components/layout/AppShell';
import { auditApi, type AuditLogRecord } from '@/lib/api/audit';
import { queryKeys } from '@/lib/api/queryKeys';
import { usersApi } from '@/lib/api/users';
import { canViewAuditLogPermission } from '@/lib/auth/permissions';
import { useAuthSession } from '@/lib/auth/tokenStore';
import { formatTimestampAddis } from '@/lib/utils/dates';

export default function AdminAuditLogPage() {
  const permissions = useAuthSession((s) => s.permissions);
  const canView = canViewAuditLogPermission(permissions);

  const [search, setSearch] = useState('');
  const [channel, setChannel] = useState('ALL');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<AuditLogRecord | null>(null);

  const auditQuery = useQuery({
    queryKey: queryKeys.auditLogs({ search, channel, page }),
    queryFn: () =>
      auditApi.list({
        action: search.trim() || undefined,
        channel: channel !== 'ALL' ? channel : undefined,
        page,
        pageSize: 20,
      }),
    enabled: canView,
  });

  const usersQuery = useQuery({
    queryKey: queryKeys.users(),
    queryFn: () => usersApi.list({ pageSize: 100 }),
    enabled: canView,
  });

  const usersMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const u of usersQuery.data?.items ?? []) {
      if (u.id && u.fullName) map.set(u.id, u.fullName);
    }
    return map;
  }, [usersQuery.data]);

  const auditLogs = auditQuery.data?.items ?? [];
  const total = auditQuery.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / 20));

  if (permissions && !canView) {
    return (
      <AppShell breadcrumb={['Administration', 'Audit Log']}>
        <ForbiddenState
          title="Audit Log Access Restricted"
          description="Only authorized administrators and managers can view the audit log."
        />
      </AppShell>
    );
  }

  return (
    <AppShell breadcrumb={['Administration', 'Audit Log']}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Audit Log</h1>
          <p className="font-body text-body-sm text-text-secondary mt-0.5">
            Append-only, 3-year retention log recording actor, IP, channel (web/telegram/ai/api), and before/after diffs (FR-AUD-01, AT-23).
          </p>
        </div>
        <button
          type="button"
          onClick={() => auditQuery.refetch()}
          disabled={auditQuery.isFetching}
          className="h-9 px-3 rounded border border-border bg-surface hover:bg-surface-subtle font-label text-label-sm inline-flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${auditQuery.isFetching ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <div className="bg-surface border border-border rounded-md p-3 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search event ID, action, or entity..."
            className="w-full h-9 pl-9 pr-3 rounded border border-border-strong bg-surface text-body-sm"
          />
        </div>
        <select
          value={channel}
          onChange={(e) => {
            setChannel(e.target.value);
            setPage(1);
          }}
          className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
          aria-label="Filter by channel"
        >
          <option value="ALL">All channels</option>
          <option value="web">web</option>
          <option value="telegram">telegram</option>
          <option value="ai">ai</option>
          <option value="api">api</option>
          <option value="system">system</option>
        </select>
      </div>

      {auditQuery.isLoading ? (
        <LoadingState message="Loading audit events..." />
      ) : auditLogs.length === 0 ? (
        <EmptyState
          title="No audit events found"
          description="No audit records matched your search or channel filter."
        />
      ) : (
        <section className="bg-surface border border-border rounded-md overflow-x-auto">
          <table className="w-full min-w-[760px] text-left border-collapse">
            <thead className="bg-surface-subtle border-b border-border">
              <tr>
                <th className="px-4 py-2.5 font-label text-label-sm text-text-secondary uppercase">Event ID</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Actor</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Action</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Entity</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Channel</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Timestamp (EAT)</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Diff</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-body-sm">
              {auditLogs.map((ev) => {
                const actorName = (ev.userId && usersMap.get(ev.userId)) || ev.userId || 'System';
                return (
                  <tr key={ev.id} className="hover:bg-surface-subtle/50">
                    <td className="px-4 py-2.5 font-mono text-mono-sm text-primary">#{ev.id}</td>
                    <td className="px-3 py-2.5 font-title text-title-sm text-on-surface">{actorName}</td>
                    <td className="px-3 py-2.5 font-mono text-label-sm">{ev.action}</td>
                    <td className="px-3 py-2.5 font-mono text-label-sm text-text-secondary">
                      {ev.entity} {ev.entityId ? `(${ev.entityId})` : ''}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="px-2 py-0.5 rounded bg-surface-subtle font-mono text-label-sm uppercase">
                        {ev.channel ?? 'api'}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-mono-sm text-text-secondary tabular-nums">
                      {ev.at ? formatTimestampAddis(ev.at) : '—'}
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

          {totalPages > 1 && (
            <div className="p-3 border-t border-border flex items-center justify-between">
              <span className="font-body text-body-sm text-text-secondary">
                Page {page} of {totalPages} ({total} events)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="h-8 px-2.5 rounded border border-border bg-surface disabled:opacity-40 inline-flex items-center gap-1 font-label text-label-sm"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> Previous
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="h-8 px-2.5 rounded border border-border bg-surface disabled:opacity-40 inline-flex items-center gap-1 font-label text-label-sm"
                >
                  Next <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 bg-on-background/30 flex items-center justify-center p-4" onClick={() => setSelected(null)}>
          <div className="w-full max-w-lg bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-3" onClick={(e) => e.stopPropagation()}>
            <h2 className="font-title text-title-md text-on-surface">Audit Event — #{selected.id}</h2>
            <div className="font-mono text-label-sm text-text-secondary">
              IP: {selected.ip ?? '—'} · Channel: {selected.channel ?? 'api'} · Time: {selected.at ? formatTimestampAddis(selected.at) : '—'}
            </div>
            <pre className="p-3 rounded border border-border bg-background text-xs font-mono overflow-x-auto max-h-64">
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
