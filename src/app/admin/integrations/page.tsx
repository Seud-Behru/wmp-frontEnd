'use client';

import { Activity, Bot, CheckCircle2, Cpu, ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AppShell } from '@/components/layout/AppShell';
import { useWmpStore } from '@/lib/store/wmpStore';

const AI_USAGE_DATA = [
  { day: 'Mon', requests: 34, costUsd: 0.42 },
  { day: 'Tue', requests: 48, costUsd: 0.58 },
  { day: 'Wed', requests: 41, costUsd: 0.51 },
  { day: 'Thu', requests: 56, costUsd: 0.69 },
  { day: 'Fri', requests: 39, costUsd: 0.47 },
];

export default function AdminIntegrationsAndHealthPage() {
  const featureFlags = useWmpStore((s) => s.featureFlags);
  const updateFeatureFlags = useWmpStore((s) => s.updateFeatureFlags);
  const users = useWmpStore((s) => s.users);

  const [tab, setTab] = useState<'OVERVIEW' | 'AI_GATEWAY' | 'AI_GOVERNANCE' | 'AI_BUDGETS' | 'HEALTH'>('OVERVIEW');
  const [provider, setProvider] = useState('Internal Self-Hosted Gateway (vLLM)');
  const [monthlyBudget, setMonthlyBudget] = useState('150');

  return (
    <AppShell breadcrumb={['Administration', 'Integrations & AI Governance']}>
      <div>
        <h1 className="font-headline text-headline-lg text-on-surface">Integrations, AI Gateway &amp; System Health</h1>
        <p className="font-body text-body-sm text-text-secondary mt-0.5">
          Manage Telegram Bot, provider-neutral AI gateway, data governance, usage budgets, and infrastructure health (FR-TGM-23, FR-AI-15..23, FR-SET-05).
        </p>
      </div>

      <nav className="flex items-center gap-1 border-b border-border overflow-x-auto">
        {[
          { id: 'OVERVIEW' as const, label: 'Integrations' },
          { id: 'AI_GATEWAY' as const, label: 'AI Provider Gateway' },
          { id: 'AI_GOVERNANCE' as const, label: 'AI Data Governance' },
          { id: 'AI_BUDGETS' as const, label: 'AI Usage & Budgets' },
          { id: 'HEALTH' as const, label: 'System Health' },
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

      {tab === 'OVERVIEW' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
          <div className="bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 font-title text-title-md text-on-surface">
                <Bot className="w-4 h-4 text-primary" /> Telegram Bot (FR-TGM-23)
              </span>
              <span className={`px-2 py-0.5 rounded font-label text-label-sm ${featureFlags.telegramBotEnabled ? 'bg-success-tint text-on-success-tint' : 'bg-surface-subtle text-text-muted'}`}>
                {featureFlags.telegramBotEnabled ? 'Active (Webhook verified)' : 'Disabled'}
              </span>
            </div>
            <p className="font-body text-body-sm text-text-secondary">
              {users.filter((u) => u.telegramLinked).length} linked users · 30 msg/min rate limit active.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => updateFeatureFlags({ telegramBotEnabled: !featureFlags.telegramBotEnabled })}
                className="h-9 px-3.5 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-sm"
              >
                {featureFlags.telegramBotEnabled ? 'Disable Telegram Bot' : 'Enable Telegram Bot'}
              </button>
              <Link
                href="/admin/telegram"
                className="h-9 px-3.5 rounded bg-primary text-on-primary font-label text-label-sm inline-flex items-center"
              >
                Configure Telegram Bot
              </Link>
            </div>
          </div>

          <div className="bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 font-title text-title-md text-on-surface">
                <Cpu className="w-4 h-4 text-primary" /> AI Assistant Feature Flag (AT-21)
              </span>
              <span className={`px-2 py-0.5 rounded font-label text-label-sm ${featureFlags.aiAssistantEnabled ? 'bg-success-tint text-on-success-tint' : 'bg-surface-subtle text-text-muted'}`}>
                {featureFlags.aiAssistantEnabled ? 'Enabled' : 'Hidden / Off'}
              </span>
            </div>
            <p className="font-body text-body-sm text-text-secondary">
              Optional module. Switching off hides all AI panels cleanly across WMP without disrupting workflows.
            </p>
            <button
              type="button"
              onClick={() => updateFeatureFlags({ aiAssistantEnabled: !featureFlags.aiAssistantEnabled })}
              className="self-start h-9 px-3.5 rounded bg-primary text-on-primary font-label text-label-sm"
            >
              {featureFlags.aiAssistantEnabled ? 'Switch AI Off (Test AT-21)' : 'Enable AI Assistant'}
            </button>
          </div>
        </div>
      )}

      {tab === 'AI_GATEWAY' && (
        <section className="bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-4 max-w-2xl">
          <h2 className="font-title text-title-md text-on-surface">Provider-Neutral AI Gateway (FR-AI-15, FR-AI-20)</h2>
          <div>
            <label className="block font-label text-label-md mb-1">Active Model Provider</label>
            <select value={provider} onChange={(e) => setProvider(e.target.value)} className="w-full h-9 px-2.5 rounded border border-border-strong text-body-sm">
              <option>Internal Self-Hosted Gateway (vLLM)</option>
              <option>Google Gemini Enterprise (Zero-Data-Retention)</option>
              <option>Azure OpenAI (EU Data Residency)</option>
            </select>
          </div>
          <div className="p-3 rounded border border-success bg-success-tint text-on-success-tint font-label text-label-sm flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Zero-training guarantee active: no Simbatech data is used to train provider models (FR-AI-20).</span>
          </div>
        </section>
      )}

      {tab === 'AI_GOVERNANCE' && (
        <section className="bg-surface border border-border rounded-md overflow-x-auto">
          <div className="px-4 py-3 border-b border-border flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-primary" />
            <h2 className="font-title text-title-md text-on-surface">Data Classification Policy Matrix (FR-AI-18, FR-AI-19)</h2>
          </div>
          <table className="w-full min-w-[600px] text-left border-collapse">
            <thead className="bg-surface-subtle border-b border-border">
              <tr>
                <th className="px-4 py-2.5 font-label text-label-sm text-text-secondary uppercase">Data Class</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">AI Retrieval Allowed</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">PII Redaction</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-body-sm">
              <tr><td className="px-4 py-2.5 font-medium">Tasks &amp; Work Logs</td><td className="px-3 py-2.5 text-success">Yes (Permission-filtered)</td><td className="px-3 py-2.5">Strip emails/phones</td></tr>
              <tr><td className="px-4 py-2.5 font-medium">Confidential Evaluations (BR-07)</td><td className="px-3 py-2.5 text-danger">Evaluators only · Never peers</td><td className="px-3 py-2.5">Strict isolation</td></tr>
              <tr><td className="px-4 py-2.5 font-medium">Projects tagged &ldquo;No external AI&rdquo;</td><td className="px-3 py-2.5 text-warning">Blocked from external models</td><td className="px-3 py-2.5">On-prem only</td></tr>
            </tbody>
          </table>
        </section>
      )}

      {tab === 'AI_BUDGETS' && (
        <section className="bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-title text-title-md text-on-surface">AI Usage &amp; Monthly Budget Cap (FR-AI-23)</h2>
            <div className="flex items-center gap-2">
              <span className="font-label text-label-sm text-text-secondary">Monthly Cap (USD):</span>
              <input type="number" value={monthlyBudget} onChange={(e) => setMonthlyBudget(e.target.value)} className="w-24 h-8 px-2 rounded border border-border-strong font-mono text-mono-sm" />
            </div>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={AI_USAGE_DATA}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E7E9EE" vertical={false} />
                <XAxis dataKey="day" />
                <YAxis />
                <Tooltip />
                <Bar dataKey="requests" name="AI Requests" fill="#5146D8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      {tab === 'HEALTH' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
          {[
            { name: 'API & Service Layer', status: 'Healthy · 42ms p95' },
            { name: 'PostgreSQL 16 + pgvector', status: 'Healthy · WAL active' },
            { name: 'Job Queue (pg-boss)', status: 'Healthy · 0 failed' },
            { name: 'Nightly Backup & Storage', status: 'Last backup: 02:00 EAT' },
          ].map((svc) => (
            <div key={svc.name} className="bg-surface border border-border rounded-md p-4 flex flex-col gap-1.5">
              <div className="flex items-center gap-2 font-title text-title-sm text-on-surface">
                <Activity className="w-4 h-4 text-success" /> {svc.name}
              </div>
              <span className="font-mono text-label-sm text-success">{svc.status}</span>
            </div>
          ))}
        </div>
      )}
    </AppShell>
  );
}
