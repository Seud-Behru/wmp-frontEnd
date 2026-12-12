'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Edit3, FolderTree, Plus, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { AppShell } from '@/components/layout/AppShell';
import { ApiClientError } from '@/lib/api/client';
import { projectsApi, type ProjectCategory } from '@/lib/api/projects';
import { queryKeys } from '@/lib/api/queryKeys';
import { hasAnyRole, hasPermission } from '@/lib/auth/permissions';
import { useAuthSession } from '@/lib/auth/tokenStore';
import { useFeedbackStore } from '@/lib/feedback/feedbackStore';
import { formatTimestampAddis } from '@/lib/utils/dates';

export default function AdminProjectCategoriesPage() {
  const queryClient = useQueryClient();
  const permissions = useAuthSession((s) => s.permissions);
  const pushToast = useFeedbackStore((s) => s.pushToast);

  const canManage =
    hasPermission(permissions, 'projects', 'create') ||
    hasPermission(permissions, 'projects', 'update') ||
    hasPermission(permissions, 'project_categories', 'create') ||
    hasPermission(permissions, 'project_categories', 'update') ||
    hasAnyRole(permissions, ['OWNER', 'ADMIN', 'MANAGER']);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ProjectCategory | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const categoriesQuery = useQuery({
    queryKey: queryKeys.projectCategories,
    queryFn: () => projectsApi.listCategories(),
    enabled: canManage,
    retry: false,
  });

  const openCreateModal = () => {
    setEditing(null);
    setName('');
    setDescription('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (cat: ProjectCategory) => {
    setEditing(cat);
    setName(cat.name ?? '');
    setDescription(cat.description ?? '');
    setFormError(null);
    setModalOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        name: name.trim(),
        description: description.trim() || undefined,
      };
      if (editing?.id) {
        return projectsApi.updateCategory(editing.id, payload);
      }
      return projectsApi.createCategory(payload);
    },
    onSuccess: () => {
      setModalOpen(false);
      setEditing(null);
      setFormError(null);
      queryClient.invalidateQueries({ queryKey: queryKeys.projectCategories });
      pushToast({
        kind: 'success',
        title: editing ? 'Category updated' : 'Category created',
      });
    },
    onError: (err) => {
      setFormError(err instanceof ApiClientError ? err.title : 'Could not save category.');
    },
  });

  if (permissions && !canManage) {
    return (
      <AppShell breadcrumb={['Administration', 'Project Categories']}>
        <EmptyState
          title="Permission required"
          description="Only administrators and managers can manage project categories."
        />
      </AppShell>
    );
  }

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (name.trim().length < 2) {
      setFormError('Category name must be at least 2 characters.');
      return;
    }
    if (saveMutation.isPending) return;
    saveMutation.mutate();
  };

  const categories = categoriesQuery.data?.items ?? [];

  return (
    <AppShell breadcrumb={['Administration', 'Project Categories']}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Project Categories</h1>
          <p className="font-body text-body-sm text-text-secondary mt-0.5">
            Manage categories used when creating and filtering projects. Data is loaded from{' '}
            <code className="font-mono text-mono-sm">/api/v1/project-categories</code>.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="h-9 px-4 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md inline-flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> New Category
        </button>
      </div>

      {categoriesQuery.isLoading ? (
        <LoadingState message="Loading categories from database..." />
      ) : categoriesQuery.isError ? (
        <EmptyState
          title="Could not load categories"
          description={
            categoriesQuery.error instanceof ApiClientError
              ? categoriesQuery.error.title
              : 'An error occurred while loading project categories.'
          }
          action={
            <button
              type="button"
              onClick={() => categoriesQuery.refetch()}
              className="h-9 px-4 rounded border border-border-strong bg-surface font-label text-label-md inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-4 h-4" /> Retry
            </button>
          }
        />
      ) : categories.length === 0 ? (
        <EmptyState
          title="No project categories yet"
          description="Create categories so project owners can classify work (e.g. ERP, Web, Logistics)."
          action={
            <button
              type="button"
              onClick={openCreateModal}
              className="h-9 px-4 rounded bg-primary text-on-primary font-label text-label-md"
            >
              Create Category
            </button>
          }
        />
      ) : (
        <section className="bg-surface border border-border rounded-md overflow-x-auto">
          <table className="w-full min-w-[560px] text-left border-collapse">
            <thead className="bg-surface-subtle border-b border-border">
              <tr>
                <th className="px-4 py-2.5 font-label text-label-sm text-text-secondary uppercase">
                  Category
                </th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">
                  Description
                </th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">
                  Created
                </th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-body-sm">
              {categories.map((cat) => (
                <tr key={cat.id} className="hover:bg-surface-subtle/50">
                  <td className="px-4 py-3">
                    <div className="inline-flex items-center gap-2">
                      <FolderTree className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                      <span className="font-title text-title-sm text-on-surface">{cat.name}</span>
                    </div>
                    <div className="font-mono text-label-sm text-text-muted mt-0.5">{cat.id}</div>
                  </td>
                  <td className="px-3 py-3 text-text-secondary max-w-md">
                    {cat.description || <span className="text-text-muted">—</span>}
                  </td>
                  <td className="px-3 py-3 font-label text-label-sm text-text-secondary whitespace-nowrap">
                    {cat.createdAt ? formatTimestampAddis(cat.createdAt) : '—'}
                  </td>
                  <td className="px-3 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => openEditModal(cat)}
                      className="h-8 px-2.5 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-sm inline-flex items-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-on-background/30 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSave}
            className="w-full max-w-md bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-3"
          >
            <h2 className="font-headline text-headline-md text-on-surface">
              {editing ? 'Edit Category' : 'Create Category'}
            </h2>

            {formError && (
              <div
                role="alert"
                className="p-3 rounded border border-danger bg-danger-tint text-on-danger-tint font-label text-label-sm flex items-center gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div>
              <label htmlFor="cat-name" className="block font-label text-label-sm mb-1">
                Name
              </label>
              <input
                id="cat-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., ERP, Web, Logistics"
                autoFocus
                className="w-full h-9 px-3 rounded border border-border-strong bg-surface text-body-sm"
              />
            </div>

            <div>
              <label htmlFor="cat-desc" className="block font-label text-label-sm mb-1">
                Description (optional)
              </label>
              <textarea
                id="cat-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Short description of this category"
                className="w-full p-2.5 rounded border border-border-strong bg-surface text-body-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="h-9 px-3 rounded border border-border-strong font-label text-label-md"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!name.trim() || saveMutation.isPending}
                className="h-9 px-4 rounded bg-primary text-on-primary disabled:opacity-50 font-label text-label-md"
              >
                {saveMutation.isPending ? 'Saving…' : editing ? 'Save changes' : 'Create'}
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
