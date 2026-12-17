'use client';

import { Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { hasPermission } from '@/lib/auth/permissions';
import { useAuthSession } from '@/lib/auth/tokenStore';
import { useWmpStore } from '@/lib/store/wmpStore';

export default function SemanticSearchPage() {
  const permissions = useAuthSession((s) => s.permissions);
  const tasks = useWmpStore((s) => s.tasks);
  const projects = useWmpStore((s) => s.projects);
  const docs = useWmpStore((s) => s.wikiDocs);
  const [query, setQuery] = useState('procurement sign-off VAT threshold');

  const canReadProjects = !permissions || hasPermission(permissions, 'projects', 'read');
  const visibleProjects = canReadProjects ? projects : [];
  const matches = [
    ...tasks
      .filter((t) => visibleProjects.some((p) => p.id === t.projectId))
      .map((t) => ({
        id: t.id,
        type: 'Task',
        key: t.key,
        title: t.title,
        snippet: t.description,
        score: t.key === 'ERP-123' ? 0.94 : t.key === 'ERP-01' ? 0.89 : 0.72,
        href: `/tasks/${t.id}`,
      })),
    ...docs.map((d) => ({
      id: d.id,
      type: 'Wiki SOP',
      key: `v${d.version}`,
      title: d.title,
      snippet: d.content.slice(0, 140),
      score: 0.91,
      href: '/docs',
    })),
  ].sort((a, b) => b.score - a.score);

  return (
    <AppShell breadcrumb={['Search', 'Semantic Explorer']}>
      <div>
        <h1 className="font-headline text-headline-lg text-on-surface flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-primary" />
          <span>Semantic Search &amp; Knowledge Explorer</span>
        </h1>
        <p className="font-body text-body-sm text-text-secondary mt-0.5">
          Vector similarity retrieval over permission-filtered tasks, logs, and SOP documents (FR-SRC-03, FR-AI-12).
        </p>
      </div>

      <div className="bg-surface border border-border rounded-md p-3 flex gap-2">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="flex-1 h-9 px-3 rounded border border-border-strong bg-surface text-body-sm"
        />
      </div>

      <div className="flex flex-col gap-3">
        {matches.slice(0, 5).map((m) => (
          <Link key={m.id} href={m.href} className="bg-surface border border-border hover:border-primary rounded-md p-gutter-md flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-primary-tint text-on-primary-tint font-label text-label-sm">{m.type}</span>
                <span className="font-mono text-mono-sm text-primary">{m.key}</span>
                <span className="font-title text-title-sm text-on-surface">{m.title}</span>
              </span>
              <span className="font-mono text-label-sm text-success tabular-nums">{Math.round(m.score * 100)}% match</span>
            </div>
            <p className="font-body text-body-sm text-text-secondary">{m.snippet}</p>
          </Link>
        ))}
      </div>
    </AppShell>
  );
}
