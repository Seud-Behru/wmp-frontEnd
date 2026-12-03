'use client';

import { Code2, Key, Plus, Webhook } from 'lucide-react';
import { useState } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { useWmpStore } from '@/lib/store/wmpStore';

const ENDPOINTS = [
  { method: 'GET', path: '/api/v1/tasks', desc: 'List tasks with pagination, sorting, and permission filters' },
  { method: 'PUT', path: '/api/v1/tasks/{id}/assignees', desc: 'Resolve ONE / SELECTED / GROUP into individual task_assignees' },
  { method: 'POST', path: '/api/v1/work-logs', desc: 'Create daily work log (enforces BR-05 & 24h cap)' },
  { method: 'POST', path: '/api/v1/ai/chat', desc: 'Permission-filtered AI query returning sources and draft proposals' },
];

export default function DeveloperPortalPage() {
  const apiTokens = useWmpStore((s) => s.apiTokens);
  const webhooks = useWmpStore((s) => s.webhooks);
  const createApiToken = useWmpStore((s) => s.createApiToken);
  const revokeApiToken = useWmpStore((s) => s.revokeApiToken);

  const [tab, setTab] = useState<'PORTAL' | 'TOKENS' | 'WEBHOOKS' | 'SERVICES'>('PORTAL');
  const [tokenName, setTokenName] = useState('');

  return (
    <AppShell breadcrumb={['Administration', 'API & Developer']}>
      <div>
        <h1 className="font-headline text-headline-lg text-on-surface">API Developer Portal &amp; Connected Services</h1>
        <p className="font-body text-body-sm text-text-secondary mt-0.5">
          Versioned REST OpenAPI specification (/api/v1), scoped access tokens, HMAC webhooks, and external services (FR-API-01 to FR-API-10).
        </p>
      </div>

      <nav className="flex items-center gap-1 border-b border-border overflow-x-auto">
        {[
          { id: 'PORTAL' as const, label: 'OpenAPI Reference' },
          { id: 'TOKENS' as const, label: 'API Tokens & OAuth' },
          { id: 'WEBHOOKS' as const, label: 'Webhooks & Delivery Logs' },
          { id: 'SERVICES' as const, label: 'Connected Services' },
        ].map((t) => (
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

      {tab === 'PORTAL' && (
        <section className="bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 font-title text-title-md text-on-surface">
              <Code2 className="w-4 h-4 text-primary" /> Base URL: <code className="font-mono text-primary">/api/v1</code>
            </span>
            <span className="font-mono text-label-sm text-text-secondary">Rate limit: 100 req/min/token</span>
          </div>
          <div className="divide-y divide-border">
            {ENDPOINTS.map((ep) => (
              <div key={ep.path} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-primary-tint text-on-primary-tint font-mono text-label-sm">{ep.method}</span>
                  <span className="font-mono text-mono-sm text-on-surface">{ep.path}</span>
                </div>
                <span className="font-body text-body-sm text-text-secondary">{ep.desc}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === 'TOKENS' && (
        <section className="bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={tokenName}
              onChange={(e) => setTokenName(e.target.value)}
              placeholder="New personal access token name..."
              className="flex-1 min-w-[200px] h-9 px-3 rounded border border-border-strong text-body-sm"
            />
            <button
              type="button"
              onClick={() => {
                if (!tokenName.trim()) return;
                createApiToken(tokenName.trim(), ['tasks:read', 'work_logs:write']);
                setTokenName('');
              }}
              className="h-9 px-4 rounded bg-primary text-on-primary font-label text-label-md inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> Generate Token
            </button>
          </div>
          <div className="divide-y divide-border">
            {apiTokens.map((t) => (
              <div key={t.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Key className="w-4 h-4 text-primary" />
                  <div>
                    <div className="font-title text-title-sm text-on-surface">{t.name}</div>
                    <div className="font-mono text-label-sm text-text-secondary">
                      {t.prefix} · Scopes: {t.scopes.join(', ')} · Expires {t.expiresAt}
                    </div>
                  </div>
                </div>
                {t.revoked ? (
                  <span className="px-2 py-0.5 rounded bg-danger-tint text-on-danger-tint font-label text-label-sm">Revoked</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => revokeApiToken(t.id)}
                    className="px-2.5 py-1 rounded border border-danger text-danger font-label text-label-sm"
                  >
                    Revoke
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === 'WEBHOOKS' && (
        <section className="bg-surface border border-border rounded-md divide-y divide-border">
          {webhooks.map((w) => (
            <div key={w.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Webhook className="w-4 h-4 text-primary" />
                <div>
                  <div className="font-title text-title-sm text-on-surface">{w.name}</div>
                  <div className="font-mono text-label-sm text-text-secondary">{w.url}</div>
                  <div className="font-label text-label-sm text-text-muted">Events: {w.events.join(', ')} (HMAC-SHA256)</div>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded bg-success-tint text-on-success-tint font-mono text-label-sm">
                HTTP {w.lastStatus}
              </span>
            </div>
          ))}
        </section>
      )}

      {tab === 'SERVICES' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
          {[
            { name: 'GitHub / GitLab (FR-API-05)', detail: 'Links commits & PRs by task key (e.g. ERP-123).' },
            { name: 'ICS & Google/Microsoft Calendar (FR-API-06)', detail: 'Per-user ICS task feed with optional two-way sync.' },
            { name: 'Odoo 18 ERP (FR-API-08)', detail: 'Optional link between WMP tasks and Odoo helpdesk/projects.' },
            { name: 'Email-to-Task Ingestion (FR-API-07)', detail: 'Create tasks from emails sent to project aliases.' },
          ].map((svc) => (
            <div key={svc.name} className="bg-surface border border-border rounded-md p-4">
              <h2 className="font-title text-title-sm text-on-surface">{svc.name}</h2>
              <p className="font-body text-body-sm text-text-secondary mt-1">{svc.detail}</p>
            </div>
          ))}
        </div>
      )}
    </AppShell>
  );
}
