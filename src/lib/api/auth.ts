import { ApiClientError, apiRequest, refreshAccessTokenSingleFlight } from '@/lib/api/client';
import type { components } from '@/lib/api/generated/schema';
import type { AcceptInviteInput } from '@/lib/api/invitations';
import {
  useAuthSession,
  type AuthUserSummary,
  type EffectivePermissionsState,
} from '@/lib/auth/tokenStore';

export type ChangePasswordInput = components['schemas']['auth.ChangePasswordInput'];

export interface AuthTokensResponse {
  accessToken: string;
  expiresIn: number;
  tokenType: string;
  user: AuthUserSummary;
}

export interface MessageResponse {
  message: string;
}

export const authApi = {
  async acceptInvite(input: AcceptInviteInput): Promise<AuthTokensResponse> {
    const res = await apiRequest<AuthTokensResponse>('/auth/accept-invite', {
      method: 'POST',
      body: input,
      skipAuthRefresh: true,
      redirectOnAuthFailure: false,
    });
    useAuthSession.getState().setSession(res.accessToken, res.user);
    return res;
  },

  async verifyOtp(input: { email: string; code: string }): Promise<MessageResponse> {
    return apiRequest<MessageResponse>('/auth/verify-otp', {
      method: 'POST',
      body: input,
      skipAuthRefresh: true,
    });
  },

  async resendOtp(input: { email: string }): Promise<MessageResponse> {
    return apiRequest<MessageResponse>('/auth/resend-otp', {
      method: 'POST',
      body: input,
      skipAuthRefresh: true,
    });
  },

  async login(input: { email: string; password: string }): Promise<AuthTokensResponse> {
    const res = await apiRequest<AuthTokensResponse>('/auth/login', {
      method: 'POST',
      body: input,
      skipAuthRefresh: true,
    });
    useAuthSession.getState().setSession(res.accessToken, res.user);
    return res;
  },

  async forgotPassword(input: { email: string }): Promise<MessageResponse> {
    return apiRequest<MessageResponse>('/auth/forgot-password', {
      method: 'POST',
      body: input,
      skipAuthRefresh: true,
    });
  },

  async resetPassword(input: { email: string; code: string; newPassword: string }): Promise<MessageResponse> {
    return apiRequest<MessageResponse>('/auth/reset-password', {
      method: 'POST',
      body: input,
      skipAuthRefresh: true,
    });
  },

  async changePassword(input: ChangePasswordInput): Promise<MessageResponse> {
    return apiRequest<MessageResponse>('/auth/change-password', {
      method: 'POST',
      body: input,
      skipAuthRefresh: true,
    });
  },

  async logout(): Promise<void> {
    try {
      await apiRequest<MessageResponse>('/auth/logout', {
        method: 'POST',
        skipAuthRefresh: true,
      });
    } finally {
      useAuthSession.getState().clearSession(false);
    }
  },

  async getMe(): Promise<AuthUserSummary> {
    const me = await apiRequest<AuthUserSummary>('/me');
    const store = useAuthSession.getState();
    if (store.accessToken) {
      store.setSession(store.accessToken, me);
    }
    return me;
  },

  async getMyPermissions(): Promise<EffectivePermissionsState> {
    return apiRequest<EffectivePermissionsState>('/me/permissions');
  },

  async bootstrapSession(): Promise<boolean> {
    const token = await refreshAccessTokenSingleFlight();
    if (!token) {
      useAuthSession.getState().clearSession(false);
      return false;
    }
    try {
      const me = await authApi.getMe();
      useAuthSession.getState().setSession(token, me);
      if (me.mustChangePassword) {
        useAuthSession.getState().setPermissions(null);
        return true;
      }
      try {
        const perms = await authApi.getMyPermissions();
        useAuthSession.getState().setPermissions(perms);
      } catch (permErr) {
        if (
          permErr instanceof ApiClientError &&
          permErr.status === 403 &&
          permErr.code === 'PASSWORD_CHANGE_REQUIRED'
        ) {
          useAuthSession.getState().setMustChangePassword(true);
          useAuthSession.getState().setPermissions(null);
          return true;
        }
        throw permErr;
      }
      return true;
    } catch {
      useAuthSession.getState().clearSession(false);
      return false;
    }
  },
};
