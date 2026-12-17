'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, FolderKanban, Plus, Search } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { AppShell } from '@/components/layout/AppShell';
import { ApiClientError } from '@/lib/api/client';
import { projectsApi } from '@/lib/api/projects';
import { queryKeys } from '@/lib/api/queryKeys';
import { hasPermission } from '@/lib/auth/permissions';
import { useAuthSession } from '@/lib/auth/tokenStore';
import { useFeedbackStore } from '@/lib/feedback/feedbackStore';
import { formatScheduleDateTimeAddis } from '@/lib/utils/dates';

export default function ProjectsListPage() {
  const queryClient = useQueryClient();
  const permissions = useAuthSession((s) => s.permissions);
  const pushToast = useFeedbackStore((s) => s.pushToast);

  const canCreate = hasPermission(permissions, 'projects', 'create');
  const canDelete = hasPermission(permissions, 'projects', 'delete') || hasPermission(permissions, 'projects', 'update');

  const [q, setQ] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [statusFilter, setStatusFilter] = useState('ACTIVE');
  const [page, setPage] = useState(1);
  const [archiveTarget, setArchiveTarget] = useState<{ id: string; name: string } | null>(null);

  const projectsQuery = useQuery({
    queryKey: queryKeys.projects({ page, pageSize: 20, q, status: statusFilter, categoryId }),
    queryFn: () =>
      projectsApi.list({
        page,
        pageSize: 20,
        q: q.trim() || undefined,
        status: statusFilter || undefined,
        categoryId: categoryId || undefined,
      }),
  });

  const categoriesQuery = useQuery({
    queryKey: queryKeys.projectCategories,
    queryFn: () => projectsApi.listCategories(),
  });

  const archiveMutation = useMutation({
    mutationFn: (id: string) => projectsApi.archiveOrDelete(id),
    onSuccess: (res) => {
      setArchiveTarget(null);
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      pushToast({
        kind: 'success',
        title: res.archived ? 'Project archived' : 'Project removed',
      });
    },
    onError: (err) => {
      pushToast({ kind: 'error', title: err instanceof ApiClientError ? err.title : 'Failed to archive project' });
    },
  });

  const projects = projectsQuery.data?.items ?? [];
  const total = projectsQuery.data?.total ?? 0;
  const categories = categoriesQuery.data?.items ?? [];

  return (
    <AppShell breadcrumb={['Projects']}>
      <div className="flex flex-wrap items-start justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Projects</h1>
          <p className="font-body text-body-sm text-text-secondary mt-0.5">
            Track accessible projects, categories, milestones, and completion progress.
          </p>
        </div>
        {canCreate && (
          <Link
            href="/projects/new"
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md"
          >
            <Plus className="w-4 h-4" />
            <span>Create Project</span>
          </Link>
        )}
      </div>

      {/* Filters */}
      <div className="bg-surface border border-border rounded-md p-3 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Search projects by name or key..."
            className="w-full h-9 pl-9 pr-3 rounded border border-border-strong bg-surface text-body-sm"
          />
        </div>
        <select
          aria-label="Filter by category"
          value={categoryId}
          onChange={(e) => {
            setCategoryId(e.target.value);
            setPage(1);
          }}
          className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
        >
          <option value="">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="PLANNED">Planned</option>
          <option value="ON_HOLD">On Hold</option>
          <option value="COMPLETED">Completed</option>
          <option value="ARCHIVED">Archived</option>
        </select>
      </div>

      {projectsQuery.isLoading ? (
        <LoadingState message="Loading projects..." />
      ) : projectsQuery.isError ? (
        <div role="alert" className="p-4 rounded border border-danger bg-danger-tint text-on-danger-tint font-label text-label-md">
          {projectsQuery.error instanceof ApiClientError ? projectsQuery.error.title : 'Failed to load projects.'}
        </div>
      ) : projects.length === 0 ? (
        <EmptyState
          title="No projects match your filters"
          description={canCreate ? 'Adjust filters or create a new project to start organizing tasks.' : 'No accessible projects were found.'}
          action={
            canCreate ? (
              <Link href="/projects/new" className="inline-flex items-center gap-1.5 h-9 px-4 rounded bg-primary text-on-primary font-label text-label-md">
                <Plus className="w-4 h-4" /> Create Project
              </Link>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
            {projects.map((p) => {
              const catName = categories.find((c) => c.id === p.categoryId)?.name;
              const pct = Math.round(p.percentComplete ?? 0);
              return (
                <div key={p.id} className="bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-mono-sm text-primary">{p.key}</span>
                        {catName && (
                          <span className="px-2 py-0.5 rounded bg-surface-subtle font-label text-label-sm text-text-secondary">
                            {catName}
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded bg-surface-subtle font-label text-label-sm text-text-secondary">
                          {p.visibility}
                        </span>
                      </div>
                      <Link
                        href={`/projects/${p.id}`}
                        className="font-headline text-headline-md text-on-surface hover:text-primary block mt-1"
                      >
                        <FolderKanban className="w-4 h-4 inline mr-1.5 text-primary" />
                        {p.name}
                      </Link>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-primary-tint text-on-primary-tint font-label text-label-sm">
                      {p.status}
                    </span>
                  </div>

                  <p className="font-body text-body-sm text-text-secondary line-clamp-2">
                    {p.description || 'No description provided.'}
                  </p>

                  <div>
                    <div className="flex items-center justify-between text-label-sm text-text-secondary mb-1">
                      <span>
                        Progress ({p.completedTaskCount ?? 0}/{p.taskCount ?? 0} tasks)
                      </span>
                      <span className="font-mono tabular-nums">{pct}%</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-surface-subtle overflow-hidden">
                      <div className="h-full bg-primary rounded-full" style={{ width: `${Math.min(100, pct)}%` }} />
                    </div>
                  </div>

                  <div className="pt-2 border-t border-border flex flex-wrap items-center justify-between gap-2 text-label-sm text-text-secondary">
                    <span className="tabular-nums">
                      {formatScheduleDateTimeAddis(p.startAt, p.startDate)} → {formatScheduleDateTimeAddis(p.dueAt, p.endDate)}
                    </span>
                    <div className="flex items-center gap-3">
                      <Link href={`/projects/${p.id}`} className="text-primary hover:underline font-label">
                        Overview
                      </Link>
                      <Link href={`/projects/${p.id}/settings`} className="text-primary hover:underline font-label">
                        Settings
                      </Link>
                      {canDelete && p.status !== 'ARCHIVED' && p.id && p.name && (
                        <button
                          type="button"
                          onClick={() => setArchiveTarget({ id: p.id!, name: p.name! })}
                          className="text-text-muted hover:text-danger inline-flex items-center gap-1"
                          title="Archive project"
                          aria-label={`Archive ${p.name}`}
                        >
                          <Archive className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between text-label-sm text-text-secondary">
            <span className="tabular-nums">Total: {total}</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1 rounded border border-border-strong bg-surface disabled:opacity-50"
              >
                Previous
              </button>
              <span className="tabular-nums">Page {page}</span>
              <button
                type="button"
                disabled={page * 20 >= total}
                onClick={() => setPage((p) => p + 1)}
                className="px-2.5 py-1 rounded border border-border-strong bg-surface disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}

      {archiveTarget && (
        <div className="fixed inset-0 z-50 bg-on-background/30 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-3">
            <h2 className="font-headline text-headline-md text-on-surface">
              Archive &ldquo;{archiveTarget.name}&rdquo;?
            </h2>
            <p className="font-body text-body-sm text-text-secondary">
              Once a project has tasks or logs, the server archives it instead of deleting so history is preserved (FR-PRJ-10).
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setArchiveTarget(null)} className="h-9 px-3.5 rounded border border-border-strong bg-surface font-label text-label-md">
                Cancel
              </button>
              <button
                type="button"
                disabled={archiveMutation.isPending}
                onClick={() => archiveMutation.mutate(archiveTarget.id)}
                className="h-9 px-3.5 rounded bg-danger text-on-danger disabled:opacity-50 font-label text-label-md"
              >
                {archiveMutation.isPending ? 'Archiving...' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
