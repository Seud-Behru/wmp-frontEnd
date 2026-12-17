import { apiRequest } from '@/lib/api/client';

export interface EvaluationScore {
  id?: string;
  modelId: string;
  taskId: string;
  userId: string;
  scoreDate: string;
  score: number;
  remark?: string;
  isEstimated?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface UpsertScoreInput {
  modelId: string;
  taskId: string;
  userId: string;
  scoreDate: string;
  score: number;
  remark?: string;
}

export interface ScoringModel {
  id: string;
  name: string;
  description: string;
  min: number;
  max: number;
  capPerDay: number;
  maxPerPeriod: number;
  capPolicy: 'CAP' | 'REJECT';
}

export interface PeriodStatusState {
  status: 'OPEN' | 'IN_REVIEW' | 'FINALIZED';
  reopenReason?: string;
  updatedAt: string;
}

export interface EvaluationReportItem {
  userId: string;
  fullName: string;
  week1Score?: number;
  week1Estimated?: boolean;
  dayCappedScore: number;
  dayRawScore: number;
  strongestCategory: string;
}

export interface EvaluationReportsResponse {
  cohortMembers: EvaluationReportItem[];
  skillAnalytics: Array<{ category: string; avgPercent: number }>;
  groupAverage: number;
}

function toQuery(params: Record<string, string | number | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}

export const evaluationsApi = {
  getScores(params: { modelId?: string; projectId?: string; scoreDate?: string; userId?: string } = {}) {
    return apiRequest<{ items: EvaluationScore[] }>(`/evaluations/scores${toQuery(params)}`);
  },

  upsertScore(input: UpsertScoreInput) {
    return apiRequest<EvaluationScore>('/evaluations/scores', {
      method: 'POST',
      body: input,
    });
  },

  getPeriodStatus() {
    return apiRequest<PeriodStatusState>('/evaluations/period');
  },

  setPeriodStatus(status: 'OPEN' | 'IN_REVIEW' | 'FINALIZED', reopenReason?: string) {
    return apiRequest<PeriodStatusState>('/evaluations/period', {
      method: 'PATCH',
      body: { status, reopenReason },
    });
  },

  getModels() {
    return apiRequest<{ items: ScoringModel[] }>('/evaluations/models');
  },

  updateModel(id: string, input: Partial<ScoringModel>) {
    return apiRequest<ScoringModel>(`/evaluations/models/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: input,
    });
  },

  getReports(params: { date?: string; period?: string } = {}) {
    return apiRequest<EvaluationReportsResponse>(`/evaluations/reports${toQuery(params)}`);
  },
};
