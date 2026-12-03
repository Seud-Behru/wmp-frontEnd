'use client';

import { FileText, History } from 'lucide-react';
import { useState } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { useWmpStore } from '@/lib/store/wmpStore';

export default function DocsWikiPage() {
  const docs = useWmpStore((s) => s.wikiDocs);
  const projects = useWmpStore((s) => s.projects);
  const users = useWmpStore((s) => s.users);
  const [selectedId, setSelectedId] = useState(docs[0]?.id ?? '');
  const active = docs.find((d) => d.id === selectedId) ?? docs[0];

  return (
    <AppShell breadcrumb={['Documents & Wiki']}>
      <div>
        <h1 className="font-headline text-headline-lg text-on-surface">Documents &amp; Wiki</h1>
        <p className="font-body text-body-sm text-text-secondary mt-0.5">
          Project SOPs and team knowledge pages with version history (FR-COL-06).
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <aside className="lg:col-span-4 bg-surface border border-border rounded-md p-3 flex flex-col gap-1">
          {docs.map((d) => {
            const p = projects.find((x) => x.id === d.projectId);
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => setSelectedId(d.id)}
                className={`p-3 rounded text-left ${
                  d.id === active?.id ? 'bg-primary-tint text-on-primary-tint' : 'hover:bg-surface-subtle'
                }`}
              >
                <div className="flex items-center gap-2 font-title text-title-sm">
                  <FileText className="w-4 h-4 shrink-0" />
                  <span className="truncate">{d.title}</span>
                </div>
                <div className="font-label text-label-sm opacity-80 mt-0.5">
                  {p?.name ?? 'General'} · v{d.version}
                </div>
              </button>
            );
          })}
        </aside>

        {active && (
          <section className="lg:col-span-8 bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-4">
            <div className="border-b border-border pb-3">
              <h2 className="font-headline text-headline-md text-on-surface">{active.title}</h2>
              <span className="font-label text-label-sm text-text-secondary">
                Version {active.version} · Last edited by {users.find((u) => u.id === active.updatedBy)?.fullName}
              </span>
            </div>
            <pre className="font-body text-body-md text-on-surface whitespace-pre-wrap leading-relaxed">
              {active.content}
            </pre>

            <div className="pt-4 border-t border-border">
              <h3 className="font-title text-title-sm text-on-surface flex items-center gap-1.5 mb-2">
                <History className="w-4 h-4 text-primary" /> Version History
              </h3>
              <div className="divide-y divide-border">
                {active.versions.map((v) => (
                  <div key={v.version} className="py-2 flex items-center justify-between text-body-sm">
                    <span>
                      <strong className="font-mono">v{v.version}</strong> — {v.summary}
                    </span>
                    <span className="text-text-secondary">
                      {users.find((u) => u.id === v.updatedBy)?.fullName}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}
      </div>
    </AppShell>
  );
}
