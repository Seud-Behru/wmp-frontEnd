import { aiMock } from '@/lib/api/aiMock';
import { apiRequest } from '@/lib/api/client';

export const AI_CHAT_TIMEOUT_MS = 30_000;

export function isAiMockEnabled(): boolean {
  return process.env.NEXT_PUBLIC_AI_MOCK === 'true';
}

export interface AiStatusResponse {
  enabled: boolean;
  features?: string[];
  mock?: boolean;
}

export interface AiSourceRef {
  type: string;
  key: string;
  title?: string;
}

export interface AiProposal {
  proposalId: string;
  action: string;
  preview: Record<string, unknown>;
  expiresAt?: string;
  status?: string;
}

export interface AiChatRequest {
  message: string;
  context?: {
    projectId?: string;
    taskId?: string;
  };
}

export interface AiChatResponse {
  requestId: string;
  answer: string;
  sources?: AiSourceRef[];
  proposals?: AiProposal[];
  mock?: boolean;
}

export interface AiProposalActionResponse {
  proposalId?: string;
  action?: string;
  entityId?: string;
  entityKey?: string;
  status?: string;
}

export interface AiFeedbackRequest {
  requestId: string;
  rating: 1 | -1;
}

export interface AiSettingsResponse {
  enabled: boolean;
  enabledFeatures?: string[];
  provider?: string;
  model?: string;
  monthlyTokenBudget?: number;
  perUserDailyRequests?: number;
  retentionDays?: number;
  storeContent?: boolean;
  allowedDataClasses?: string[];
  mock?: boolean;
  [key: string]: unknown;
}

export interface UpdateAiSettingsRequest {
  enabled?: boolean;
  enabledFeatures?: string[];
  provider?: string;
  model?: string;
  monthlyTokenBudget?: number;
  perUserDailyRequests?: number;
  retentionDays?: number;
  storeContent?: boolean;
  allowedDataClasses?: string[];
}

export interface AiUsageResponse {
  orgId?: string;
  totalRequestsMonth?: number;
  failedRequestsMonth?: number;
  monthlyTokensUsed?: number;
  monthlyTokenBudget?: number;
}

export const aiApi = {
  getStatus(options?: { signal?: AbortSignal }): Promise<AiStatusResponse> {
    if (isAiMockEnabled()) {
      return aiMock.getStatus();
    }
    return apiRequest<AiStatusResponse>('/ai/status', { signal: options?.signal });
  },

  chat(
    input: AiChatRequest,
    options?: { signal?: AbortSignal; timeoutMs?: number }
  ): Promise<AiChatResponse> {
    if (isAiMockEnabled()) {
      return aiMock.chat(input);
    }
    return apiRequest<AiChatResponse>('/ai/chat', {
      method: 'POST',
      body: input,
      signal: options?.signal,
      timeoutMs: options?.timeoutMs ?? AI_CHAT_TIMEOUT_MS,
    });
  },

  confirmProposal(proposalId: string): Promise<AiProposalActionResponse> {
    if (isAiMockEnabled()) {
      return aiMock.confirmProposal(proposalId);
    }
    return apiRequest<AiProposalActionResponse>(
      `/ai/proposals/${encodeURIComponent(proposalId)}/confirm`,
      { method: 'POST' }
    );
  },

  rejectProposal(proposalId: string): Promise<AiProposalActionResponse> {
    if (isAiMockEnabled()) {
      return aiMock.rejectProposal(proposalId);
    }
    return apiRequest<AiProposalActionResponse>(
      `/ai/proposals/${encodeURIComponent(proposalId)}/reject`,
      { method: 'POST' }
    );
  },

  sendFeedback(input: AiFeedbackRequest): Promise<void> {
    if (isAiMockEnabled()) {
      return aiMock.sendFeedback();
    }
    return apiRequest<void>('/ai/feedback', {
      method: 'POST',
      body: input,
    });
  },

  getSettings(): Promise<AiSettingsResponse> {
    if (isAiMockEnabled()) {
      return aiMock.getSettings();
    }
    return apiRequest<AiSettingsResponse>('/admin/ai/settings');
  },

  updateSettings(input: UpdateAiSettingsRequest): Promise<AiSettingsResponse> {
    if (isAiMockEnabled()) {
      return aiMock.updateSettings(input);
    }
    return apiRequest<AiSettingsResponse>('/admin/ai/settings', {
      method: 'PUT',
      body: input,
    });
  },

  getUsage(): Promise<AiUsageResponse> {
    if (isAiMockEnabled()) {
      return aiMock.getUsage();
    }
    return apiRequest<AiUsageResponse>('/admin/ai/usage');
  },
};
