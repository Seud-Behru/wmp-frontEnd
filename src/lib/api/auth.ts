import { apiRequest, refreshAccessTokenSingleFlight } from '@/lib/api/client';
import {
  useAuthSession,
  type AuthUserSummary,
  type EffectivePermissionsState,
} from '@/lib/auth/tokenStore';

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
  async register(input: { email: string; fullName: string; password: string }): Promise<MessageResponse> {
    return apiRequest<MessageResponse>('/auth/register', {
      method: 'POST',
      body: input,
      skipAuthRefresh: true,
    });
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
    return apiRequest<AuthUserSummary>('/me');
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
      const [me, perms] = await Promise.all([
        authApi.getMe(),
        authApi.getMyPermissions(),
      ]);
      useAuthSession.getState().setSession(token, me);
      useAuthSession.getState().setPermissions(perms);
      return true;
    } catch {
      useAuthSession.getState().clearSession(false);
      return false;
    }
  },
};
