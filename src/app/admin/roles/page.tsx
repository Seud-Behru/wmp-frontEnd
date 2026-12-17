'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Shield, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { ForbiddenState } from '@/components/feedback/ForbiddenState';
import { AppShell } from '@/components/layout/AppShell';
import { ApiClientError } from '@/lib/api/client';
import { queryKeys } from '@/lib/api/queryKeys';
import { rolesApi, type Role } from '@/lib/api/users';
import { canManageRoles, hasPermission } from '@/lib/auth/permissions';
import { useAuthSession } from '@/lib/auth/tokenStore';
import { useFeedbackStore } from '@/lib/feedback/feedbackStore';

interface EditablePermissionRow {
  resource: string;
  action: string;
  scope: string;
}

const SCOPE_OPTIONS = ['OWN', 'PROJECT', 'TEAM', 'DEPARTMENT', 'ORG'] as const;

const DEFAULT_PERMISSION_ROW: EditablePermissionRow = {
  resource: 'tasks',
  action: 'read',
  scope: 'PROJECT',
};

function toEditablePermissions(role?: Role): EditablePermissionRow[] {
  const list = role?.permissions ?? [];
  if (list.length === 0) return [{ ...DEFAULT_PERMISSION_ROW }];
  return list.map((p) => ({
    resource: p.resource ?? '',
    action: p.action ?? '',
    scope: p.scope ?? 'ORG',
  }));
}

export default function AdminRolesPermissionsPage() {
  const queryClient = useQueryClient();
  const permissions = useAuthSession((s) => s.permissions);
  const pushToast = useFeedbackStore((s) => s.pushToast);

  const canViewRoles = canManageRoles(permissions);
  const canCreateRole = hasPermission(permissions, 'roles', 'create');
  const canUpdateRole = hasPermission(permissions, 'roles', 'update');

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleDesc, setNewRoleDesc] = useState('');
  const [newRolePerms, setNewRolePerms] = useState<EditablePermissionRow[]>([{ ...DEFAULT_PERMISSION_ROW }]);
  const [createError, setCreateError] = useState<string | null>(null);

  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [editRoleName, setEditRoleName] = useState('');
  const [editRoleDesc, setEditRoleDesc] = useState('');
  const [editRolePerms, setEditRolePerms] = useState<EditablePermissionRow[]>([]);
  const [editError, setEditError] = useState<string | null>(null);

  useEffect(() => {
    if (!createOpen && !editingRole) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCreateOpen(false);
        setEditingRole(null);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [createOpen, editingRole]);

  const rolesQuery = useQuery({
    queryKey: queryKeys.roles,
    queryFn: () => rolesApi.list(),
    enabled: canViewRoles,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      rolesApi.create({
        name: newRoleName.trim(),
        description: newRoleDesc.trim() || undefined,
        permissions: newRolePerms
          .filter((p) => p.resource.trim() && p.action.trim())
          .map((p) => ({
            resource: p.resource.trim(),
            action: p.action.trim(),
            scope: p.scope.trim() || 'ORG',
          })),
      }),
    onSuccess: (created) => {
      setCreateOpen(false);
      setNewRoleName('');
      setNewRoleDesc('');
      setNewRolePerms([{ ...DEFAULT_PERMISSION_ROW }]);
      setCreateError(null);
      if (created.id) setSelectedId(created.id);
      queryClient.invalidateQueries({ queryKey: queryKeys.roles });
      pushToast({ kind: 'success', title: 'Custom role created' });
    },
    onError: (err) => {
      const msg = err instanceof ApiClientError ? err.title : 'Failed to create role';
      setCreateError(msg);
      pushToast({ kind: 'error', title: msg });
    },
  });

  const updateMutation = useMutation({
    mutationFn: (input: {
      id: string;
      name: string;
      description?: string;
      permissions: EditablePermissionRow[];
    }) =>
      rolesApi.update(input.id, {
        name: input.name,
        description: input.description,
        permissions: input.permissions.map((p) => ({
          resource: p.resource.trim(),
          action: p.action.trim(),
          scope: p.scope.trim() || 'ORG',
        })),
      }),
    onSuccess: (updated) => {
      setEditingRole(null);
      setEditError(null);
      if (updated.id) setSelectedId(updated.id);
      queryClient.invalidateQueries({ queryKey: queryKeys.roles });
      pushToast({ kind: 'success', title: 'Role updated' });
    },
    onError: (err) => {
      const msg = err instanceof ApiClientError ? err.title : 'Failed to update role';
      setEditError(msg);
      pushToast({ kind: 'error', title: msg });
    },
  });

  const openEditModal = (role: Role) => {
    setEditingRole(role);
    setEditRoleName(role.name ?? '');
    setEditRoleDesc(role.description ?? '');
    setEditRolePerms(toEditablePermissions(role));
    setEditError(null);
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRole?.id) return;
    if (!editRoleName.trim()) {
      setEditError('Role name is required.');
      return;
    }
    const validPerms = editRolePerms.filter((p) => p.resource.trim() && p.action.trim());
    if (validPerms.length === 0) {
      setEditError('At least one permission rule with resource and action is required.');
      return;
    }
    setEditError(null);
    updateMutation.mutate({
      id: editingRole.id,
      name: editRoleName.trim(),
      description: editRoleDesc.trim() || undefined,
      permissions: validPerms,
    });
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoleName.trim()) {
      setCreateError('Role name is required.');
      return;
    }
    const validPerms = newRolePerms.filter((p) => p.resource.trim() && p.action.trim());
    if (validPerms.length === 0) {
      setCreateError('At least one permission rule with resource and action is required.');
      return;
    }
    setCreateError(null);
    createMutation.mutate();
  };

  const roles = rolesQuery.data?.items ?? [];
  const activeRole = roles.find((r) => r.id === selectedId) ?? roles[0];

  if (permissions && !canViewRoles) {
    return (
      <AppShell breadcrumb={['Administration', 'Roles & Permissions']}>
        <ForbiddenState />
      </AppShell>
    );
  }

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
            onClick={() => {
              setCreateError(null);
              setCreateOpen(true);
            }}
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
                <div className="border-b border-border pb-3 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-headline text-headline-md text-on-surface">{activeRole.name}</h2>
                    <p className="font-body text-body-sm text-text-secondary mt-0.5">
                      {activeRole.description || 'No description'}
                    </p>
                  </div>
                  {canUpdateRole && activeRole.id && (
                    <button
                      type="button"
                      onClick={() => openEditModal(activeRole)}
                      className="h-9 px-3.5 rounded border border-border-strong hover:bg-surface-subtle font-label text-label-md inline-flex items-center gap-1.5"
                    >
                      <Pencil className="w-4 h-4" />
                      Edit role
                    </button>
                  )}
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
        <div
          className="fixed inset-0 z-50 bg-on-background/30 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-role-title"
          onClick={() => setCreateOpen(false)}
        >
          <form
            onSubmit={handleCreateSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-3 max-h-[90vh] overflow-y-auto"
          >
            <h2 id="create-role-title" className="font-headline text-headline-md text-on-surface">
              Create Custom Role
            </h2>
            {createError && (
              <div role="alert" className="p-2.5 rounded border border-danger bg-danger-tint text-on-danger-tint font-label text-label-sm">
                {createError}
              </div>
            )}
            <div>
              <label htmlFor="create-role-name" className="block font-label text-label-sm text-on-surface mb-1">
                Role Name <span className="text-danger">*</span>
              </label>
              <input
                id="create-role-name"
                type="text"
                autoFocus
                placeholder="Role name (e.g., Coordinator)"
                value={newRoleName}
                onChange={(e) => setNewRoleName(e.target.value)}
                className="w-full h-9 px-3 rounded border border-border-strong text-body-sm"
              />
            </div>
            <div>
              <label htmlFor="create-role-desc" className="block font-label text-label-sm text-on-surface mb-1">
                Description
              </label>
              <textarea
                id="create-role-desc"
                rows={2}
                placeholder="Description"
                value={newRoleDesc}
                onChange={(e) => setNewRoleDesc(e.target.value)}
                className="w-full p-2.5 rounded border border-border-strong text-body-sm"
              />
            </div>
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-sm text-on-surface">Permissions</span>
                <button
                  type="button"
                  onClick={() => setNewRolePerms((prev) => [...prev, { ...DEFAULT_PERMISSION_ROW }])}
                  className="font-label text-label-sm text-primary hover:underline inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add permission
                </button>
              </div>
              {newRolePerms.map((row, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    type="text"
                    aria-label={`Permission ${idx + 1} resource`}
                    placeholder="resource (e.g. tasks)"
                    value={row.resource}
                    onChange={(e) =>
                      setNewRolePerms((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, resource: e.target.value } : item))
                      )
                    }
                    className="col-span-4 h-8 px-2 rounded border border-border-strong font-mono text-mono-sm"
                  />
                  <input
                    type="text"
                    aria-label={`Permission ${idx + 1} action`}
                    placeholder="action (e.g. read)"
                    value={row.action}
                    onChange={(e) =>
                      setNewRolePerms((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, action: e.target.value } : item))
                      )
                    }
                    className="col-span-4 h-8 px-2 rounded border border-border-strong font-mono text-mono-sm"
                  />
                  <select
                    aria-label={`Permission ${idx + 1} scope`}
                    value={row.scope}
                    onChange={(e) =>
                      setNewRolePerms((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, scope: e.target.value } : item))
                      )
                    }
                    className="col-span-3 h-8 px-2 rounded border border-border-strong text-body-sm"
                  >
                    {SCOPE_OPTIONS.map((sc) => (
                      <option key={sc} value={sc}>
                        {sc}
                      </option>
                    ))}
                    {!SCOPE_OPTIONS.includes(row.scope as (typeof SCOPE_OPTIONS)[number]) && row.scope && (
                      <option value={row.scope}>{row.scope}</option>
                    )}
                  </select>
                  <button
                    type="button"
                    aria-label={`Remove permission ${idx + 1}`}
                    disabled={newRolePerms.length <= 1}
                    onClick={() => setNewRolePerms((prev) => prev.filter((_, i) => i !== idx))}
                    className="col-span-1 h-8 inline-flex items-center justify-center rounded border border-border hover:bg-danger-tint hover:text-danger disabled:opacity-40"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCreateOpen(false)} className="h-9 px-3 rounded border border-border-strong">
                Cancel
              </button>
              <button
                type="submit"
                disabled={!newRoleName.trim() || createMutation.isPending}
                className="h-9 px-4 rounded bg-primary text-on-primary disabled:opacity-50 font-label text-label-md"
              >
                {createMutation.isPending ? 'Creating...' : 'Create'}
              </button>
            </div>
          </form>
        </div>
      )}

      {editingRole && (
        <div
          className="fixed inset-0 z-50 bg-on-background/30 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-role-title"
          onClick={() => setEditingRole(null)}
        >
          <form
            onSubmit={handleEditSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-3 max-h-[90vh] overflow-y-auto"
          >
            <h2 id="edit-role-title" className="font-headline text-headline-md text-on-surface">
              Edit Role — {editingRole.name}
            </h2>
            {editingRole.isSystem && (
              <div className="p-2.5 rounded border border-warning bg-warning-tint text-on-warning-tint font-label text-label-sm">
                This is a built-in system role; editing may be restricted by server policy.
              </div>
            )}
            {editError && (
              <div role="alert" className="p-2.5 rounded border border-danger bg-danger-tint text-on-danger-tint font-label text-label-sm">
                {editError}
              </div>
            )}
            <div>
              <label htmlFor="edit-role-name" className="block font-label text-label-sm text-on-surface mb-1">
                Role Name <span className="text-danger">*</span>
              </label>
              <input
                id="edit-role-name"
                type="text"
                autoFocus
                value={editRoleName}
                onChange={(e) => {
                  setEditRoleName(e.target.value);
                  if (editError) setEditError(null);
                }}
                className="w-full h-9 px-3 rounded border border-border-strong text-body-sm"
              />
            </div>
            <div>
              <label htmlFor="edit-role-desc" className="block font-label text-label-sm text-on-surface mb-1">
                Description
              </label>
              <textarea
                id="edit-role-desc"
                rows={2}
                value={editRoleDesc}
                onChange={(e) => setEditRoleDesc(e.target.value)}
                className="w-full p-2.5 rounded border border-border-strong text-body-sm"
              />
            </div>
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-sm text-on-surface">Permissions</span>
                <button
                  type="button"
                  onClick={() => setEditRolePerms((prev) => [...prev, { ...DEFAULT_PERMISSION_ROW }])}
                  className="font-label text-label-sm text-primary hover:underline inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add permission
                </button>
              </div>
              {editRolePerms.map((row, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    type="text"
                    aria-label={`Edit permission ${idx + 1} resource`}
                    placeholder="resource"
                    value={row.resource}
                    onChange={(e) =>
                      setEditRolePerms((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, resource: e.target.value } : item))
                      )
                    }
                    className="col-span-4 h-8 px-2 rounded border border-border-strong font-mono text-mono-sm"
                  />
                  <input
                    type="text"
                    aria-label={`Edit permission ${idx + 1} action`}
                    placeholder="action"
                    value={row.action}
                    onChange={(e) =>
                      setEditRolePerms((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, action: e.target.value } : item))
                      )
                    }
                    className="col-span-4 h-8 px-2 rounded border border-border-strong font-mono text-mono-sm"
                  />
                  <select
                    aria-label={`Edit permission ${idx + 1} scope`}
                    value={row.scope}
                    onChange={(e) =>
                      setEditRolePerms((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, scope: e.target.value } : item))
                      )
                    }
                    className="col-span-3 h-8 px-2 rounded border border-border-strong text-body-sm"
                  >
                    {SCOPE_OPTIONS.map((sc) => (
                      <option key={sc} value={sc}>
                        {sc}
                      </option>
                    ))}
                    {!SCOPE_OPTIONS.includes(row.scope as (typeof SCOPE_OPTIONS)[number]) && row.scope && (
                      <option value={row.scope}>{row.scope}</option>
                    )}
                  </select>
                  <button
                    type="button"
                    aria-label={`Remove edit permission ${idx + 1}`}
                    disabled={editRolePerms.length <= 1}
                    onClick={() => setEditRolePerms((prev) => prev.filter((_, i) => i !== idx))}
                    className="col-span-1 h-8 inline-flex items-center justify-center rounded border border-border hover:bg-danger-tint hover:text-danger disabled:opacity-40"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingRole(null)}
                className="h-9 px-3 rounded border border-border-strong"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!editRoleName.trim() || updateMutation.isPending}
                className="h-9 px-4 rounded bg-primary text-on-primary disabled:opacity-50 font-label text-label-md"
              >
                {updateMutation.isPending ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
