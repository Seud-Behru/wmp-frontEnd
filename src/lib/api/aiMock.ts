import type {
  AiChatRequest,
  AiChatResponse,
  AiProposalActionResponse,
  AiSettingsResponse,
  AiStatusResponse,
  AiUsageResponse,
  UpdateAiSettingsRequest,
} from '@/lib/api/ai';

const DEFAULT_MOCK_SETTINGS: AiSettingsResponse = {
  enabled: true,
  enabledFeatures: ['chat', 'proposals'],
  provider: 'mock',
  model: 'mock-assistant',
  monthlyTokenBudget: 100_000,
  perUserDailyRequests: 50,
  retentionDays: 30,
  storeContent: false,
  allowedDataClasses: ['tasks', 'projects'],
  mock: true,
};

let mockSettings: AiSettingsResponse = { ...DEFAULT_MOCK_SETTINGS };

export function resetAiMockState(): void {
  mockSettings = { ...DEFAULT_MOCK_SETTINGS };
}

export const aiMock = {
  async getStatus(): Promise<AiStatusResponse> {
    return {
      enabled: Boolean(mockSettings.enabled),
      features: mockSettings.enabledFeatures ?? ['chat', 'proposals'],
      mock: true,
    };
  },

  async chat(input: AiChatRequest): Promise<AiChatResponse> {
    const scope = input.context?.projectId ? ` for project ${input.context.projectId}` : '';
    return {
      requestId: `mock-req-${Date.now()}`,
      answer: `[MOCK] Simulated AI response${scope}: "${input.message}"`,
      sources: [],
      proposals: [],
      mock: true,
    };
  },

  async confirmProposal(proposalId: string): Promise<AiProposalActionResponse> {
    return {
      proposalId,
      status: 'CONFIRMED',
    };
  },

  async rejectProposal(proposalId: string): Promise<AiProposalActionResponse> {
    return {
      proposalId,
      status: 'REJECTED',
    };
  },

  async sendFeedback(): Promise<void> {
    return undefined;
  },

  async getSettings(): Promise<AiSettingsResponse> {
    return { ...mockSettings };
  },

  async updateSettings(input: UpdateAiSettingsRequest): Promise<AiSettingsResponse> {
    mockSettings = {
      ...mockSettings,
      ...input,
      mock: true,
    };
    return { ...mockSettings };
  },

  async getUsage(): Promise<AiUsageResponse> {
    return {
      orgId: 'mock-org',
      totalRequestsMonth: 0,
      failedRequestsMonth: 0,
      monthlyTokensUsed: 0,
      monthlyTokenBudget: mockSettings.monthlyTokenBudget ?? 100_000,
    };
  },
};
