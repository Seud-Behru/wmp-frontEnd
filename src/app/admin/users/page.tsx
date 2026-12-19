'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, CheckCircle2, Clock, MailPlus, Search, Shield, Trash2, UserMinus } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { ForbiddenState } from '@/components/feedback/ForbiddenState';
import { AppShell } from '@/components/layout/AppShell';
import { AvatarCircle } from '@/components/ui/Badges';
import { ApiClientError } from '@/lib/api/client';
import { queryKeys } from '@/lib/api/queryKeys';
import { rolesApi, usersApi, type UserRecord } from '@/lib/api/users';
import { canCreateEmployees, canManageInvitations, canManageRoles, canManageUsers } from '@/lib/auth/permissions';
import { useAuthSession } from '@/lib/auth/tokenStore';
import { useFeedbackStore } from '@/lib/feedback/feedbackStore';

function toInitials(name?: string): string {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function AdminUsersPage() {
  const queryClient = useQueryClient();
  const permissions = useAuthSession((s) => s.permissions);
  const pushToast = useFeedbackStore((s) => s.pushToast);

  const canAccessUsers = canManageUsers(permissions);
  const canManageUsersState = canAccessUsers;
  const canManageRolesState = canManageRoles(permissions) || canAccessUsers;
  const canInvite = canCreateEmployees(permissions) && canManageInvitations(permissions);

  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [editingUser, setEditingUser] = useState<UserRecord | null>(null);
  const [editJobTitle, setEditJobTitle] = useState('');
  const [editStatus, setEditStatus] = useState('ACTIVE');
  const [rolesUser, setRolesUser] = useState<UserRecord | null>(null);
  const [assignRoleId, setAssignRoleId] = useState('');
  const [confirmRemoveAssignmentId, setConfirmRemoveAssignmentId] = useState<string | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<UserRecord | null>(null);

  const usersQuery = useQuery({
    queryKey: queryKeys.users({ page, pageSize: 20, q, status }),
    queryFn: () => usersApi.list({ page, pageSize: 20, q: q.trim() || undefined, status: status || undefined }),
    enabled: canAccessUsers,
  });

  const rolesQuery = useQuery({
    queryKey: queryKeys.roles,
    queryFn: () => rolesApi.list(),
    enabled: canManageRolesState,
  });

  const userRolesQuery = useQuery({
    queryKey: rolesUser?.id ? queryKeys.userRoles(rolesUser.id) : ['users', 'none', 'roles'],
    queryFn: () => usersApi.listRoles(rolesUser!.id!),
    enabled: Boolean(rolesUser?.id),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, jobTitle, userStatus }: { id: string; jobTitle: string; userStatus: string }) =>
      usersApi.update(id, { jobTitle: jobTitle.trim() || undefined, status: userStatus }),
    onSuccess: () => {
      setEditingUser(null);
      queryClient.invalidateQueries({ queryKey: ['users'] });
      pushToast({ kind: 'success', title: 'User updated' });
    },
    onError: (err) => {
      pushToast({ kind: 'error', title: err instanceof ApiClientError ? err.title : 'Update failed' });
    },
  });

  const deactivateMutation = useMutation({
    mutationFn: (id: string) => usersApi.deactivate(id),
    onSuccess: () => {
      setDeactivateTarget(null);
      queryClient.invalidateQueries({ queryKey: ['users'] });
      pushToast({ kind: 'success', title: 'User deactivated (history preserved)' });
    },
    onError: (err) => {
      pushToast({ kind: 'error', title: err instanceof ApiClientError ? err.title : 'Failed to deactivate user' });
    },
  });

  const assignRoleMutation = useMutation({
    mutationFn: ({ userId, roleId }: { userId: string; roleId: string }) =>
      usersApi.assignRole(userId, { roleId, scopeType: 'ORG' }),
    onSuccess: () => {
      setAssignRoleId('');
      if (rolesUser?.id) {
        queryClient.invalidateQueries({ queryKey: queryKeys.userRoles(rolesUser.id) });
      }
      pushToast({ kind: 'success', title: 'Role assigned' });
    },
    onError: (err) => {
      pushToast({ kind: 'error', title: err instanceof ApiClientError ? err.title : 'Failed to assign role' });
    },
  });

  const removeRoleMutation = useMutation({
    mutationFn: ({ userId, assignmentId }: { userId: string; assignmentId: string }) =>
      usersApi.removeRole(userId, assignmentId),
    onSuccess: () => {
      if (rolesUser?.id) {
        queryClient.invalidateQueries({ queryKey: queryKeys.userRoles(rolesUser.id) });
      }
      pushToast({ kind: 'success', title: 'Role removed' });
    },
    onError: (err) => {
      pushToast({ kind: 'error', title: err instanceof ApiClientError ? err.title : 'Failed to remove role' });
    },
  });

  const users = usersQuery.data?.items ?? [];
  const total = usersQuery.data?.total ?? 0;

  if (permissions && !canAccessUsers) {
    return (
      <AppShell breadcrumb={['Administration', 'Users']}>
        <ForbiddenState />
      </AppShell>
    );
  }

  return (
    <AppShell breadcrumb={['Administration', 'Users']}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Users</h1>
          <p className="font-body text-body-sm text-text-secondary mt-0.5">
            Organization directory, status management, role assignments, and history-preserving deactivation.
          </p>
        </div>
        {canInvite ? (
          <Link
            href="/admin/invitations"
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md"
          >
            <MailPlus className="w-4 h-4" />
            <span>Manage Invitations</span>
          </Link>
        ) : (
          <span className="px-3 py-1.5 rounded bg-surface-subtle border border-border font-label text-label-sm text-text-secondary">
            New users join via organization invitation
          </span>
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
            placeholder="Search name, email, or job title..."
            className="w-full h-9 pl-9 pr-3 rounded border border-border-strong bg-surface text-body-sm"
          />
        </div>
        <select
          aria-label="Filter by status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
        >
          <option value="">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="INVITED">Invited</option>
          <option value="ON_LEAVE">On leave</option>
          <option value="DEACTIVATED">Deactivated</option>
        </select>
      </div>

      {usersQuery.isLoading ? (
        <LoadingState message="Loading users..." />
      ) : usersQuery.isError ? (
        <div role="alert" className="p-4 rounded border border-danger bg-danger-tint text-on-danger-tint font-label text-label-md">
          {usersQuery.error instanceof ApiClientError ? usersQuery.error.title : 'Unable to load users.'}
        </div>
      ) : users.length === 0 ? (
        <EmptyState title="No users found" description="Try clearing the search query or status filter." />
      ) : (
        <section className="bg-surface border border-border rounded-md overflow-x-auto">
          <table className="w-full min-w-[760px] text-left border-collapse">
            <thead className="bg-surface-subtle border-b border-border">
              <tr>
                <th className="px-4 py-2.5 font-label text-label-sm text-text-secondary uppercase">User</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Job Title</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Status</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-body-sm">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <AvatarCircle initials={toInitials(u.fullName)} size="sm" />
                      <div>
                        <div className="font-title text-title-sm text-on-surface">{u.fullName}</div>
                        <div className="font-body text-body-sm text-text-secondary">{u.email}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3 text-text-secondary">{u.jobTitle || '—'}</td>
                  <td className="px-3 py-3">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-label text-label-sm ${
                        u.status === 'ACTIVE'
                          ? 'bg-success-tint text-on-success-tint'
                          : u.status === 'DEACTIVATED'
                          ? 'bg-surface-muted text-text-secondary'
                          : 'bg-warning-tint text-on-warning-tint'
                      }`}
                    >
                      {u.status === 'ACTIVE' ? (
                        <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                      ) : u.status === 'DEACTIVATED' ? (
                        <Ban className="w-3 h-3 shrink-0" aria-hidden="true" />
                      ) : (
                        <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                      )}
                      {u.status}
                    </span>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {canManageUsersState && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingUser(u);
                            setEditJobTitle(u.jobTitle ?? '');
                            setEditStatus(u.status ?? 'ACTIVE');
                          }}
                          className="px-2.5 py-1 rounded border border-border-strong hover:bg-surface-subtle font-label text-label-sm"
                        >
                          Edit
                        </button>
                      )}
                      {canManageRolesState && (
                        <button
                          type="button"
                          onClick={() => setRolesUser(u)}
                          className="px-2.5 py-1 rounded border border-border-strong hover:bg-surface-subtle font-label text-label-sm inline-flex items-center gap-1"
                        >
                          <Shield className="w-3.5 h-3.5 text-primary" /> Roles
                        </button>
                      )}
                      {canManageUsersState && u.status !== 'DEACTIVATED' && (
                        <button
                          type="button"
                          onClick={() => setDeactivateTarget(u)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-border-strong hover:border-danger hover:text-danger font-label text-label-sm"
                        >
                          <UserMinus className="w-3.5 h-3.5" /> Deactivate
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="px-4 py-3 border-t border-border flex items-center justify-between text-label-sm text-text-secondary">
            <span className="tabular-nums">Total: {total}</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1 rounded border border-border-strong disabled:opacity-50"
              >
                Previous
              </button>
              <span className="tabular-nums">Page {page}</span>
              <button
                type="button"
                disabled={page * 20 >= total}
                onClick={() => setPage((p) => p + 1)}
                className="px-2.5 py-1 rounded border border-border-strong disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Edit Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 bg-on-background/30 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-3">
            <h2 className="font-headline text-headline-md text-on-surface">Edit {editingUser.fullName}</h2>
            <div>
              <label className="block font-label text-label-sm mb-1">Job Title</label>
              <input type="text" value={editJobTitle} onChange={(e) => setEditJobTitle(e.target.value)} className="w-full h-9 px-3 rounded border border-border-strong text-body-sm" />
            </div>
            <div>
              <label className="block font-label text-label-sm mb-1">Status</label>
              <select value={editStatus} onChange={(e) => setEditStatus(e.target.value)} className="w-full h-9 px-2.5 rounded border border-border-strong text-body-sm">
                <option value="ACTIVE">ACTIVE</option>
                <option value="ON_LEAVE">ON_LEAVE</option>
                <option value="INVITED">INVITED</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingUser(null)} className="h-9 px-3 rounded border border-border-strong">Cancel</button>
              <button
                type="button"
                disabled={updateMutation.isPending}
                onClick={() =>
                  editingUser.id &&
                  updateMutation.mutate({ id: editingUser.id, jobTitle: editJobTitle, userStatus: editStatus })
                }
                className="h-9 px-4 rounded bg-primary text-on-primary disabled:opacity-50 font-label text-label-md"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* User Roles Modal */}
      {rolesUser && (
        <div className="fixed inset-0 z-50 bg-on-background/30 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-3">
            <h2 className="font-headline text-headline-md text-on-surface">Roles — {rolesUser.fullName}</h2>
            {userRolesQuery.isLoading ? (
              <LoadingState message="Loading role assignments..." />
            ) : (
              <div className="divide-y divide-border border border-border rounded">
                {(userRolesQuery.data?.items ?? []).length === 0 ? (
                  <p className="p-3 text-body-sm text-text-secondary">No roles assigned.</p>
                ) : (
                  (userRolesQuery.data?.items ?? []).map((a) => (
                    <div key={a.id} className="px-3 py-2 flex items-center justify-between text-body-sm">
                      <span>
                        <strong>{a.roleName}</strong> ({a.scopeType ?? 'ORG'})
                      </span>
                      {a.id && rolesUser.id && (
                        confirmRemoveAssignmentId === a.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                removeRoleMutation.mutate({ userId: rolesUser.id!, assignmentId: a.id! });
                                setConfirmRemoveAssignmentId(null);
                              }}
                              className="px-2 py-0.5 rounded bg-danger text-on-danger font-label text-label-sm"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveAssignmentId(null)}
                              className="px-2 py-0.5 rounded border border-border-strong font-label text-label-sm"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveAssignmentId(a.id!)}
                            className="text-danger p-1 hover:bg-danger-tint/40 rounded"
                            aria-label={`Remove role ${a.roleName}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )
                      )}
                    </div>
                  ))
                )}
              </div>
            )}

            <div className="flex gap-2">
              <select
                value={assignRoleId}
                onChange={(e) => setAssignRoleId(e.target.value)}
                className="flex-1 h-9 px-2.5 rounded border border-border-strong text-body-sm"
              >
                <option value="">Assign a role...</option>
                {(rolesQuery.data?.items ?? []).map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!assignRoleId || assignRoleMutation.isPending}
                onClick={() =>
                  rolesUser.id &&
                  assignRoleId &&
                  assignRoleMutation.mutate({ userId: rolesUser.id, roleId: assignRoleId })
                }
                className="h-9 px-3 rounded bg-primary text-on-primary disabled:opacity-50 font-label text-label-sm"
              >
                Assign
              </button>
            </div>

            <div className="flex justify-end pt-2">
              <button type="button" onClick={() => setRolesUser(null)} className="h-9 px-4 rounded border border-border-strong">
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Deactivate Confirmation Modal */}
      {deactivateTarget && (
        <div className="fixed inset-0 z-50 bg-on-background/30 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-3">
            <h2 className="font-headline text-headline-md text-on-surface">
              Deactivate {deactivateTarget.fullName}?
            </h2>
            <p className="font-body text-body-sm text-text-secondary">
              Deactivating revokes active refresh sessions without deleting historical tasks, work logs, or audit records (FR-ORG-08).
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setDeactivateTarget(null)} className="h-9 px-3 rounded border border-border-strong">
                Cancel
              </button>
              <button
                type="button"
                disabled={deactivateMutation.isPending}
                onClick={() => deactivateTarget.id && deactivateMutation.mutate(deactivateTarget.id)}
                className="h-9 px-4 rounded bg-danger text-on-danger disabled:opacity-50 font-label text-label-md"
              >
                Confirm Deactivate
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
