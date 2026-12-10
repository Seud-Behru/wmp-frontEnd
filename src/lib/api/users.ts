import { apiRequest } from '@/lib/api/client';
import type { components } from '@/lib/api/generated/schema';

export type UserRecord = components['schemas']['org.UserRecord'];
export type UsersPage = components['schemas']['org.UsersPage'];
export type UpdateUserInput = components['schemas']['org.UpdateUserInput'];
export type Role = components['schemas']['rbac.Role'];
export type RolesListResponse = components['schemas']['rbac.RolesListResponse'];
export type CreateRoleInput = components['schemas']['rbac.CreateRoleInput'];
export type UpdateRoleInput = components['schemas']['rbac.UpdateRoleInput'];
export type UserRoleAssignment = components['schemas']['rbac.UserRoleAssignment'];
export type UserRolesResponse = components['schemas']['rbac.UserRolesResponse'];
export type AssignUserRoleInput = components['schemas']['rbac.AssignUserRoleInput'];

function toQuery(params: Record<string, string | number | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}

export const usersApi = {
  async list(params: {
    page?: number;
    pageSize?: number;
    sort?: string;
    q?: string;
    status?: string;
  } = {}): Promise<UsersPage> {
    return apiRequest<UsersPage>(`/users${toQuery(params)}`);
  },

  async getById(id: string): Promise<UserRecord> {
    return apiRequest<UserRecord>(`/users/${encodeURIComponent(id)}`);
  },

  async update(id: string, input: UpdateUserInput): Promise<UserRecord> {
    return apiRequest<UserRecord>(`/users/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: input,
    });
  },

  async deactivate(id: string): Promise<UserRecord> {
    return apiRequest<UserRecord>(`/users/${encodeURIComponent(id)}/deactivate`, {
      method: 'POST',
    });
  },

  async listRoles(userId: string): Promise<UserRolesResponse> {
    return apiRequest<UserRolesResponse>(`/users/${encodeURIComponent(userId)}/roles`);
  },

  async assignRole(userId: string, input: AssignUserRoleInput): Promise<UserRoleAssignment> {
    return apiRequest<UserRoleAssignment>(`/users/${encodeURIComponent(userId)}/roles`, {
      method: 'PUT',
      body: input,
    });
  },

  async removeRole(userId: string, assignmentId: string): Promise<void> {
    await apiRequest(`/users/${encodeURIComponent(userId)}/roles/${encodeURIComponent(assignmentId)}`, {
      method: 'DELETE',
    });
  },
};

export const rolesApi = {
  async list(): Promise<RolesListResponse> {
    return apiRequest<RolesListResponse>('/roles');
  },

  async create(input: CreateRoleInput): Promise<Role> {
    return apiRequest<Role>('/roles', {
      method: 'POST',
      body: input,
    });
  },

  async update(id: string, input: UpdateRoleInput): Promise<Role> {
    return apiRequest<Role>(`/roles/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: input,
    });
  },
};
