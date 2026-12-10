'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Shield } from 'lucide-react';
import { useState } from 'react';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { AppShell } from '@/components/layout/AppShell';
import { ApiClientError } from '@/lib/api/client';
import { queryKeys } from '@/lib/api/queryKeys';
import { rolesApi } from '@/lib/api/users';
import { hasPermission } from '@/lib/auth/permissions';
import { useAuthSession } from '@/lib/auth/tokenStore';
import { useFeedbackStore } from '@/lib/feedback/feedbackStore';

export default function AdminRolesPermissionsPage() {
  const queryClient = useQueryClient();
  const permissions = useAuthSession((s) => s.permissions);
  const pushToast = useFeedbackStore((s) => s.pushToast);

  const canCreateRole = hasPermission(permissions, 'roles', 'create');

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleDesc, setNewRoleDesc] = useState('');

  const rolesQuery = useQuery({
    queryKey: queryKeys.roles,
    queryFn: () => rolesApi.list(),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      rolesApi.create({
        name: newRoleName.trim(),
        description: newRoleDesc.trim() || undefined,
        permissions: [{ resource: 'tasks', action: 'read', scope: 'PROJECT' }],
      }),
    onSuccess: (created) => {
      setCreateOpen(false);
      setNewRoleName('');
      setNewRoleDesc('');
      if (created.id) setSelectedId(created.id);
      queryClient.invalidateQueries({ queryKey: queryKeys.roles });
      pushToast({ kind: 'success', title: 'Custom role created' });
    },
    onError: (err) => {
      pushToast({ kind: 'error', title: err instanceof ApiClientError ? err.title : 'Failed to create role' });
    },
  });

  const roles = rolesQuery.data?.items ?? [];
  const activeRole = roles.find((r) => r.id === selectedId) ?? roles[0];

  return (
    <AppShell breadcrumb={['Administration', 'Roles & Permissions']}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Roles &amp; Permissions</h1>
          <p className="font-body text-body-sm text-text-secondary mt-0.5">
            System and organization custom roles returned by <code className="font-mono">/api/v1/roles</code>.
          </p>
        </div>
        {canCreateRole && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="h-9 px-4 rounded bg-primary text-on-primary font-label text-label-md inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Create custom role
          </button>
        )}
      </div>

      {rolesQuery.isLoading ? (
        <LoadingState message="Loading roles..." />
      ) : rolesQuery.isError ? (
        <div role="alert" className="p-4 rounded border border-danger bg-danger-tint text-on-danger-tint font-label text-label-md">
          {rolesQuery.error instanceof ApiClientError ? rolesQuery.error.title : 'Unable to load roles.'}
        </div>
      ) : roles.length === 0 ? (
        <EmptyState title="No roles found" description="Roles are seeded on the backend." />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
          <div className="lg:col-span-4 flex flex-col gap-1.5">
            {roles.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => r.id && setSelectedId(r.id)}
                className={`p-3 rounded-md border text-left flex items-center justify-between ${
                  activeRole?.id === r.id
                    ? 'bg-primary-tint border-primary text-on-primary-tint'
                    : 'bg-surface border-border hover:bg-surface-subtle'
                }`}
              >
                <span className="inline-flex items-center gap-2 font-title text-title-sm">
                  <Shield className="w-4 h-4 shrink-0" />
                  <span>{r.name}</span>
                </span>
                <span className="font-label text-label-sm opacity-80">
                  {r.isSystem ? 'System' : 'Custom'}
                </span>
              </button>
            ))}
          </div>

          <section className="lg:col-span-8 bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-3">
            {activeRole && (
              <>
                <div className="border-b border-border pb-3">
                  <h2 className="font-headline text-headline-md text-on-surface">{activeRole.name}</h2>
                  <p className="font-body text-body-sm text-text-secondary mt-0.5">
                    {activeRole.description || 'No description'}
                  </p>
                </div>

                <table className="w-full text-left border-collapse">
                  <thead className="bg-surface-subtle border-b border-border">
                    <tr>
                      <th className="px-3 py-2 font-label text-label-sm text-text-secondary uppercase">Resource</th>
                      <th className="px-3 py-2 font-label text-label-sm text-text-secondary uppercase">Action</th>
                      <th className="px-3 py-2 font-label text-label-sm text-text-secondary uppercase">Scope</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border text-body-sm">
                    {(activeRole.permissions ?? []).map((p, idx) => (
                      <tr key={idx}>
                        <td className="px-3 py-2 font-mono text-mono-sm">{p.resource}</td>
                        <td className="px-3 py-2 font-mono text-mono-sm text-primary">{p.action}</td>
                        <td className="px-3 py-2 text-text-secondary">{p.scope || 'ORG'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
          </section>
        </div>
      )}

      {createOpen && (
        <div className="fixed inset-0 z-50 bg-on-background/30 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-3">
            <h2 className="font-headline text-headline-md text-on-surface">Create Custom Role</h2>
            <input
              type="text"
              placeholder="Role name (e.g., Coordinator)"
              value={newRoleName}
              onChange={(e) => setNewRoleName(e.target.value)}
              className="h-9 px-3 rounded border border-border-strong text-body-sm"
            />
            <textarea
              rows={2}
              placeholder="Description"
              value={newRoleDesc}
              onChange={(e) => setNewRoleDesc(e.target.value)}
              className="p-2.5 rounded border border-border-strong text-body-sm"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCreateOpen(false)} className="h-9 px-3 rounded border border-border-strong">
                Cancel
              </button>
              <button
                type="button"
                disabled={!newRoleName.trim() || createMutation.isPending}
                onClick={() => createMutation.mutate()}
                className="h-9 px-4 rounded bg-primary text-on-primary disabled:opacity-50 font-label text-label-md"
              >
                Create
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
