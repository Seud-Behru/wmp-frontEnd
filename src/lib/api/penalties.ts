import { apiRequest } from '@/lib/api/client';
import type { components } from '@/lib/api/generated/schema';

export type MyPenalty = components['schemas']['penalties.MyPenalty'];
export type MyPenaltiesPage = components['schemas']['penalties.MyPenaltiesPage'];
export type ScoreAdjustment = components['schemas']['penalties.ScoreAdjustment'];
export type ScoreAdjustmentsPage = components['schemas']['penalties.ScoreAdjustmentsPage'];
export type PenaltyPolicy = components['schemas']['penalties.PenaltyPolicy'];
export type PenaltyPoliciesPage = components['schemas']['penalties.PenaltyPoliciesPage'];
export type CreatePolicyInput = components['schemas']['penalties.CreatePolicyInput'];
export type UpdatePolicyInput = components['schemas']['penalties.UpdatePolicyInput'];
export type WaivePenaltyInput = components['schemas']['penalties.WaivePenaltyInput'];

function toQuery(params: Record<string, string | number | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}

export const penaltiesApi = {
  listMine(params: { page?: number; pageSize?: number } = {}) {
    return apiRequest<MyPenaltiesPage>(`/me/penalties${toQuery(params)}`);
  },

  list(params: {
    projectId?: string;
    userId?: string;
    status?: string;
    page?: number;
    pageSize?: number;
    sort?: string;
    dir?: string;
  } = {}) {
    return apiRequest<ScoreAdjustmentsPage>(`/penalties${toQuery(params)}`);
  },

  apply(id: string) {
    return apiRequest<ScoreAdjustment>(`/penalties/${encodeURIComponent(id)}/apply`, {
      method: 'POST',
    });
  },

  waive(id: string, input: WaivePenaltyInput) {
    return apiRequest<ScoreAdjustment>(`/penalties/${encodeURIComponent(id)}/waive`, {
      method: 'POST',
      body: input,
    });
  },

  listPolicies(params: {
    page?: number;
    pageSize?: number;
    sort?: string;
    dir?: string;
  } = {}) {
    return apiRequest<PenaltyPoliciesPage>(`/penalty-policies${toQuery(params)}`);
  },

  createPolicy(input: CreatePolicyInput) {
    return apiRequest<PenaltyPolicy>('/penalty-policies', {
      method: 'POST',
      body: input,
    });
  },

  updatePolicy(id: string, input: UpdatePolicyInput) {
    return apiRequest<PenaltyPolicy>(`/penalty-policies/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: input,
    });
  },
};
