import { apiRequest } from '@/lib/api/client';
import type { components } from '@/lib/api/generated/schema';

export type AuditLogRecord = components['schemas']['audit.AuditLogRecord'];
export type AuditPage = components['schemas']['audit.AuditPage'];

export interface AuditQueryParams {
  entity?: string;
  entityId?: string;
  action?: string;
  userId?: string;
  channel?: string;
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
  dir?: 'asc' | 'desc';
}

function toQuery(params: Record<string, string | number | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}

export const auditApi = {
  list(params: AuditQueryParams = {}) {
    return apiRequest<AuditPage>(`/audit${toQuery(params as Record<string, string | number | undefined>)}`);
  },
};
