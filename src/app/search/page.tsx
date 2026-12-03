'use client';

import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useCurrentUser } from '@/components/hooks/useCurrentUser';
import { AppShell } from '@/components/layout/AppShell';
import { StatusBadge } from '@/components/ui/Badges';
import { mockApi } from '@/lib/api/mockApi';

export default function SearchResultsPage() {
  const { user } = useCurrentUser();
  const [query, setQuery] = useState('');
  const [entityType, setEntityType] = useState<'ALL' | 'TASKS' | 'PROJECTS' | 'DOCS'>('ALL');

  const { data } = useQuery({
    queryKey: ['search-page', query, user.id, user.role],
    queryFn: () => mockApi.searchGlobal(query, user),
  });

  return (
    <AppShell breadcrumb={['Global Search']}>
      <div>
        <h1 className="font-headline text-headline-lg text-on-surface">Search Results &amp; Filters</h1>
        <p className="font-body text-body-sm text-text-secondary mt-0.5">
          Permission-filtered full-text search across tasks, projects, comments, and wiki documents (FR-SRC-01, FR-SRC-02).
        </p>
      </div>

      <div className="bg-surface border border-border rounded-md p-3 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by key, title, label, or document..."
            className="w-full h-9 pl-9 pr-3 rounded border border-border-strong bg-surface text-body-sm"
          />
        </div>
        <select value={entityType} onChange={(e) => setEntityType(e.target.value as 'ALL' | 'TASKS' | 'PROJECTS' | 'DOCS')} className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm">
          <option value="ALL">All types</option>
          <option value="TASKS">Tasks only</option>
          <option value="PROJECTS">Projects only</option>
          <option value="DOCS">Documents only</option>
        </select>
        <Link href="/search/semantic" className="h-9 px-3 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-md inline-flex items-center">
          Semantic Explorer →
        </Link>
      </div>

      {data && (
        <div className="flex flex-col gap-4">
          {(entityType === 'ALL' || entityType === 'TASKS') && (
            <section className="bg-surface border border-border rounded-md overflow-hidden">
              <div className="px-4 py-2.5 border-b border-border font-title text-title-sm">Tasks ({data.tasks.length})</div>
              <div className="divide-y divide-border">
                {data.tasks.map((t) => (
                  <Link key={t.id} href={`/tasks/${t.id}`} className="px-4 py-3 flex items-center justify-between hover:bg-surface-subtle">
                    <span>
                      <span className="font-mono text-mono-sm text-primary mr-2">{t.key}</span>
                      <span className="font-title text-title-sm text-on-surface">{t.title}</span>
                    </span>
                    <StatusBadge label={t.statusName} category={t.statusCategory} />
                  </Link>
                ))}
              </div>
            </section>
          )}

          {(entityType === 'ALL' || entityType === 'PROJECTS') && (
            <section className="bg-surface border border-border rounded-md overflow-hidden">
              <div className="px-4 py-2.5 border-b border-border font-title text-title-sm">Projects ({data.projects.length})</div>
              <div className="divide-y divide-border">
                {data.projects.map((p) => (
                  <Link key={p.id} href={`/projects/${p.id}`} className="px-4 py-3 flex items-center justify-between hover:bg-surface-subtle">
                    <span className="font-title text-title-sm text-on-surface">{p.name}</span>
                    <span className="font-mono text-mono-sm text-text-secondary">{p.key}</span>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </AppShell>
  );
}
