import { apiRequest } from '@/lib/api/client';

export interface TelegramLinkStatus {
  linked: boolean;
}

export interface TelegramLinkResponse {
  linkUrl: string;
  expiresInSeconds: number;
}

export const telegramApi = {
  getStatus() {
    return apiRequest<TelegramLinkStatus>('/me/telegram');
  },

  createLink() {
    return apiRequest<TelegramLinkResponse>('/me/telegram/link', { method: 'POST' });
  },

  disconnect() {
    return apiRequest<void>('/me/telegram', { method: 'DELETE' });
  },
};

export type TelegramWebhookStatus = 'VERIFIED' | 'UNVERIFIED' | 'ERROR' | 'DISABLED';

export interface TelegramCommandSetting {
  command: string;
  description: string;
  enabled: boolean;
}

export interface TelegramAdminConfig {
  enabled: boolean;
  botUsername: string;
  hasBotToken: boolean;
  botTokenMasked?: string;
  hasWebhookSecret: boolean;
  webhookSecretMasked?: string;
  webhookUrl: string;
  webhookStatus: TelegramWebhookStatus;
  lastVerifiedAt?: string | null;
  lastError?: string | null;
  rateLimitPerMinute: number;
  linkCodeExpiryMinutes: number;
  blockConfidentialEvaluations: boolean;
  auditChannelTag: string;
  notifyTaskAssigned: boolean;
  notifyTaskOverdue: boolean;
  notifyWorkLogReview: boolean;
  notifyPenaltyApplied: boolean;
  allowedCommands: TelegramCommandSetting[];
  linkedMembersCount: number;
  updatedAt?: string | null;
  updatedByName?: string | null;
}

export interface UpdateTelegramConfigInput {
  enabled?: boolean;
  botUsername?: string;
  botToken?: string;
  webhookSecret?: string;
  webhookUrl?: string;
  rateLimitPerMinute?: number;
  linkCodeExpiryMinutes?: number;
  notifyTaskAssigned?: boolean;
  notifyTaskOverdue?: boolean;
  notifyWorkLogReview?: boolean;
  notifyPenaltyApplied?: boolean;
  allowedCommands?: TelegramCommandSetting[];
}

export interface TelegramTestResult {
  ok: boolean;
  webhookStatus: TelegramWebhookStatus;
  botUsername?: string;
  message: string;
  checkedAt: string;
  config: TelegramAdminConfig;
}

export interface TelegramLinkedMember {
  userId: string;
  fullName: string;
  email?: string;
  jobTitle?: string;
  telegramHandle?: string;
  telegramChatId?: string;
  linkedAt?: string;
  status: 'ACTIVE' | 'REVOKED';
}

export interface TelegramLinkedMembersPage {
  items: TelegramLinkedMember[];
  total: number;
}

function toQuery(params: Record<string, string | number | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}

export const telegramAdminApi = {
  getConfig(): Promise<TelegramAdminConfig> {
    return apiRequest<TelegramAdminConfig>('/admin/integrations/telegram');
  },

  updateConfig(input: UpdateTelegramConfigInput): Promise<TelegramAdminConfig> {
    return apiRequest<TelegramAdminConfig>('/admin/integrations/telegram', {
      method: 'PUT',
      body: input,
    });
  },

  async testConnection(): Promise<TelegramTestResult> {
    const cfg = await apiRequest<TelegramAdminConfig>('/admin/integrations/telegram/verify', {
      method: 'POST',
    });
    const ok = cfg.webhookStatus === 'VERIFIED';
    const message = ok
      ? `Connected to ${cfg.botUsername || 'Telegram bot'} and verified webhook readiness.`
      : cfg.lastError ||
        (cfg.webhookStatus === 'DISABLED'
          ? 'Telegram integration is disabled.'
          : 'Webhook verification did not succeed. Review bot token and webhook settings.');
    return {
      ok,
      webhookStatus: cfg.webhookStatus,
      botUsername: cfg.botUsername,
      message,
      checkedAt: cfg.lastVerifiedAt || cfg.updatedAt || new Date().toISOString(),
      config: cfg,
    };
  },

  listLinkedMembers(params: { q?: string; page?: number; pageSize?: number } = {}): Promise<TelegramLinkedMembersPage> {
    return apiRequest<TelegramLinkedMembersPage>(`/admin/integrations/telegram/links${toQuery(params)}`);
  },

  revokeMemberLink(userId: string): Promise<{ message?: string }> {
    return apiRequest<{ message?: string }>(
      `/admin/integrations/telegram/links/${encodeURIComponent(userId)}`,
      { method: 'DELETE' }
    );
  },
};
