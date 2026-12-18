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
