'use client';

import { Clock, Star } from 'lucide-react';
import Link from 'next/link';
import { AppShell } from '@/components/layout/AppShell';
import { useWmpStore } from '@/lib/store/wmpStore';

export default function FavoritesHistoryPage() {
  const favorites = useWmpStore((s) => s.favorites);
  const recentViewed = useWmpStore((s) => s.recentViewed);
  const tasks = useWmpStore((s) => s.tasks);
  const projects = useWmpStore((s) => s.projects);

  const favItems = [
    ...tasks.filter((t) => favorites.includes(t.id)).map((t) => ({ id: t.id, key: t.key, title: t.title, href: `/tasks/${t.id}` })),
    ...projects.filter((p) => favorites.includes(p.id)).map((p) => ({ id: p.id, key: p.key, title: p.name, href: `/projects/${p.id}` })),
  ];

  return (
    <AppShell breadcrumb={['Favorites & Recent']}>
      <div>
        <h1 className="font-headline text-headline-lg text-on-surface">Recently Viewed &amp; Favorites</h1>
        <p className="font-body text-body-sm text-text-secondary mt-0.5">
          Quick access to starred tasks, projects, and recent navigation history (FR-SRC-04).
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg items-start">
        <section className="bg-surface border border-border rounded-md overflow-hidden">
          <div className="px-4 py-3 border-b border-border flex items-center gap-2">
            <Star className="w-4 h-4 text-warning" />
            <h2 className="font-title text-title-md text-on-surface">Favorites ({favItems.length})</h2>
          </div>
          <div className="divide-y divide-border">
            {favItems.length === 0 ? (
              <div className="p-6 text-body-sm text-text-secondary">No favorites yet. Star any task or project to pin it here.</div>
            ) : (
              favItems.map((item) => (
                <Link key={item.id} href={item.href} className="px-4 py-3 flex items-center justify-between hover:bg-surface-subtle">
                  <span className="font-title text-title-sm text-on-surface">{item.title}</span>
                  <span className="font-mono text-mono-sm text-primary">{item.key}</span>
                </Link>
              ))
            )}
          </div>
        </section>

        <section className="bg-surface border border-border rounded-md overflow-hidden">
          <div className="px-4 py-3 border-b border-border flex items-center gap-2">
            <Clock className="w-4 h-4 text-primary" />
            <h2 className="font-title text-title-md text-on-surface">Recently Viewed ({recentViewed.length})</h2>
          </div>
          <div className="divide-y divide-border">
            {recentViewed.map((item) => (
              <Link key={item.id} href={item.href} className="px-4 py-3 flex items-center justify-between hover:bg-surface-subtle">
                <span className="font-title text-title-sm text-on-surface">{item.title}</span>
                <span className="font-mono text-mono-sm text-text-secondary">{item.key}</span>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
