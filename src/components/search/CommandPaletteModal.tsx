'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowRight, FileText, FolderKanban, Search, Sparkles, Star, CheckSquare, Users, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useCurrentUser } from '@/components/hooks/useCurrentUser';
import { mockApi } from '@/lib/api/mockApi';
import { useWmpStore } from '@/lib/store/wmpStore';

export function CommandPaletteModal() {
  const open = useWmpStore((s) => s.commandPaletteOpen);
  const setOpen = useWmpStore((s) => s.setCommandPaletteOpen);
  const featureFlags = useWmpStore((s) => s.featureFlags);
  const { user } = useCurrentUser();
  const [query, setQuery] = useState('');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(!open);
      } else if (e.key === 'Escape' && open) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, setOpen]);

  const { data, isFetching } = useQuery({
    queryKey: ['global-search', query, user.id, user.role],
    queryFn: () => mockApi.searchGlobal(query, user),
    enabled: open,
  });

  if (!open) return null;

  const hasResults =
    data &&
    (data.tasks.length > 0 || data.projects.length > 0 || data.people.length > 0 || data.docs.length > 0);

  return (
    <div
      className="fixed inset-0 z-50 bg-on-background/30 flex items-start justify-center p-4 pt-16 sm:pt-24"
      onClick={() => setOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Global search"
        className="w-full max-w-[680px] bg-surface border border-border rounded-lg shadow-lg overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-border flex items-center gap-2.5">
          <Search className="w-4 h-4 text-text-muted shrink-0" />
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tasks (e.g. ERP-123), projects, people, or wiki..."
            className="flex-1 border-0 bg-transparent p-0 font-body text-body-md text-on-surface placeholder:text-text-muted focus:ring-0"
          />
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close search"
            className="p-1 rounded text-text-muted hover:bg-surface-subtle"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[420px] overflow-y-auto p-3 flex flex-col gap-3">
          {isFetching && (
            <p className="px-2 py-1 font-body text-body-sm text-text-muted">Searching workspace...</p>
          )}

          {data && !hasResults && (
            <div className="py-8 text-center">
              <p className="font-title text-title-sm text-on-surface">No matching records found</p>
              <p className="font-body text-body-sm text-text-secondary mt-1">
                Try a task key like <span className="font-mono text-mono-sm">ERP-123</span> or open full search.
              </p>
            </div>
          )}

          {data && data.tasks.length > 0 && (
            <div>
              <div className="px-2 pb-1 font-label text-label-sm text-text-muted uppercase tracking-wider">
                Tasks
              </div>
              <div className="flex flex-col gap-0.5">
                {data.tasks.slice(0, 5).map((t) => (
                  <Link
                    key={t.id}
                    href={`/tasks/${t.id}`}
                    onClick={() => setOpen(false)}
                    className="px-2.5 py-2 rounded hover:bg-surface-subtle flex items-center justify-between gap-3"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <CheckSquare className="w-4 h-4 text-primary shrink-0" />
                      <span className="font-mono text-mono-sm text-primary shrink-0">{t.key}</span>
                      <span className="font-body text-body-sm text-on-surface truncate">{t.title}</span>
                    </span>
                    <span className="font-label text-label-sm text-text-secondary shrink-0">{t.statusName}</span>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {data && data.projects.length > 0 && (
            <div>
              <div className="px-2 pb-1 font-label text-label-sm text-text-muted uppercase tracking-wider">
                Projects
              </div>
              <div className="flex flex-col gap-0.5">
                {data.projects.slice(0, 3).map((p) => (
                  <Link
                    key={p.id}
                    href={`/projects/${p.id}`}
                    onClick={() => setOpen(false)}
                    className="px-2.5 py-2 rounded hover:bg-surface-subtle flex items-center justify-between gap-3"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <FolderKanban className="w-4 h-4 text-primary shrink-0" />
                      <span className="font-mono text-mono-sm text-text-secondary">{p.key}</span>
                      <span className="font-body text-body-sm text-on-surface truncate">{p.name}</span>
                    </span>
                    <span className="font-label text-label-sm text-text-secondary">{p.category}</span>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {data && data.people.length > 0 && (
            <div>
              <div className="px-2 pb-1 font-label text-label-sm text-text-muted uppercase tracking-wider">
                People
              </div>
              <div className="flex flex-col gap-0.5">
                {data.people.slice(0, 3).map((u) => (
                  <Link
                    key={u.id}
                    href="/teams"
                    onClick={() => setOpen(false)}
                    className="px-2.5 py-2 rounded hover:bg-surface-subtle flex items-center justify-between gap-3"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Users className="w-4 h-4 text-text-secondary shrink-0" />
                      <span className="font-body text-body-sm text-on-surface truncate">{u.fullName}</span>
                    </span>
                    <span className="font-label text-label-sm text-text-secondary">{u.jobTitle}</span>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {data && data.docs.length > 0 && (
            <div>
              <div className="px-2 pb-1 font-label text-label-sm text-text-muted uppercase tracking-wider">
                Documents &amp; Wiki
              </div>
              <div className="flex flex-col gap-0.5">
                {data.docs.slice(0, 2).map((d) => (
                  <Link
                    key={d.id}
                    href="/docs"
                    onClick={() => setOpen(false)}
                    className="px-2.5 py-2 rounded hover:bg-surface-subtle flex items-center justify-between gap-3"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <FileText className="w-4 h-4 text-text-secondary shrink-0" />
                      <span className="font-body text-body-sm text-on-surface truncate">{d.title}</span>
                    </span>
                    <span className="font-mono text-label-sm text-text-muted">v{d.version}</span>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="px-4 py-2.5 bg-surface-subtle border-t border-border flex flex-wrap items-center justify-between gap-2 text-label-sm">
          <div className="flex items-center gap-3">
            <Link
              href={`/search?q=${encodeURIComponent(query)}`}
              onClick={() => setOpen(false)}
              className="inline-flex items-center gap-1 font-label text-label-md text-primary hover:underline"
            >
              <span>Advanced search &amp; filters</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            {featureFlags.aiAssistantEnabled && featureFlags.aiSemanticSearch && !user.aiOptOut && (
              <Link
                href="/search/semantic"
                onClick={() => setOpen(false)}
                className="inline-flex items-center gap-1 font-label text-label-md text-text-secondary hover:text-on-surface"
              >
                <Sparkles className="w-3.5 h-3.5 text-primary" />
                <span>Semantic Explorer</span>
              </Link>
            )}
          </div>
          <Link
            href="/favorites"
            onClick={() => setOpen(false)}
            className="inline-flex items-center gap-1 font-label text-label-sm text-text-secondary hover:text-on-surface"
          >
            <Star className="w-3.5 h-3.5" />
            <span>Recently Viewed &amp; Favorites</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
