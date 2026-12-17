'use client';

import { create } from 'zustand';

export interface AuthUserSummary {
  id: string;
  orgId: string;
  email: string;
  fullName: string;
  status: string;
  emailVerifiedAt?: string;
  mustChangePassword?: boolean;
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
  role?: string;
  roles: RoleAssignmentSummary[];
  permissions: PermissionRule[];
}

interface AuthSessionState {
  // In-memory only: NEVER stored in localStorage or sessionStorage
  accessToken: string | null;
  user: AuthUserSummary | null;
  permissions: EffectivePermissionsState | null;
  mustChangePassword: boolean;
  bootstrapped: boolean;
  sessionExpiredNotice: boolean;

  setSession: (accessToken: string, user: AuthUserSummary | null) => void;
  setPermissions: (permissions: EffectivePermissionsState | null) => void;
  setMustChangePassword: (required: boolean) => void;
  setBootstrapped: (done: boolean) => void;
  clearSession: (expired?: boolean) => void;
  clearExpiredNotice: () => void;
}

export const useAuthSession = create<AuthSessionState>((set) => ({
  accessToken: null,
  user: null,
  permissions: null,
  mustChangePassword: false,
  bootstrapped: false,
  sessionExpiredNotice: false,

  setSession: (accessToken, user) =>
    set({
      accessToken,
      user,
      mustChangePassword: Boolean(user?.mustChangePassword),
      bootstrapped: true,
      sessionExpiredNotice: false,
    }),

  setPermissions: (permissions) => set({ permissions }),

  setMustChangePassword: (required) =>
    set((state) => ({
      mustChangePassword: required,
      user: state.user ? { ...state.user, mustChangePassword: required } : null,
    })),

  setBootstrapped: (bootstrapped) => set({ bootstrapped }),

  clearSession: (expired = false) =>
    set({
      accessToken: null,
      user: null,
      permissions: null,
      mustChangePassword: false,
      bootstrapped: true,
      sessionExpiredNotice: expired,
    }),

  clearExpiredNotice: () => set({ sessionExpiredNotice: false }),
}));
