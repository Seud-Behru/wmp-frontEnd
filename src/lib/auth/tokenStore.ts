'use client';

import { create } from 'zustand';

export interface AuthUserSummary {
  id: string;
  orgId: string;
  email: string;
  fullName: string;
  status: string;
  emailVerifiedAt?: string;
}

export interface RoleAssignmentSummary {
  id?: string;
  roleId?: string;
  roleName?: string;
  scopeType?: string;
  scopeId?: string;
}

export interface PermissionRule {
  resource?: string;
  action?: string;
  scope?: string;
}

export interface EffectivePermissionsState {
  userId?: string;
  orgId?: string;
  roles: RoleAssignmentSummary[];
  permissions: PermissionRule[];
}

interface AuthSessionState {
  // In-memory only: NEVER stored in localStorage or sessionStorage
  accessToken: string | null;
  user: AuthUserSummary | null;
  permissions: EffectivePermissionsState | null;
  bootstrapped: boolean;
  sessionExpiredNotice: boolean;

  setSession: (accessToken: string, user: AuthUserSummary | null) => void;
  setPermissions: (permissions: EffectivePermissionsState | null) => void;
  setBootstrapped: (done: boolean) => void;
  clearSession: (expired?: boolean) => void;
  clearExpiredNotice: () => void;
}

export const useAuthSession = create<AuthSessionState>((set) => ({
  accessToken: null,
  user: null,
  permissions: null,
  bootstrapped: false,
  sessionExpiredNotice: false,

  setSession: (accessToken, user) =>
    set({
      accessToken,
      user,
      bootstrapped: true,
      sessionExpiredNotice: false,
    }),

  setPermissions: (permissions) => set({ permissions }),

  setBootstrapped: (bootstrapped) => set({ bootstrapped }),

  clearSession: (expired = false) =>
    set({
      accessToken: null,
      user: null,
      permissions: null,
      bootstrapped: true,
      sessionExpiredNotice: expired,
    }),

  clearExpiredNotice: () => set({ sessionExpiredNotice: false }),
}));
