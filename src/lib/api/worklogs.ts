import { apiRequest } from '@/lib/api/client';
import type { components } from '@/lib/api/generated/schema';

export type ApiWorkLog = components['schemas']['worklogs.WorkLog'];
export type WorkLogsPage = components['schemas']['worklogs.WorkLogsPage'];
export type CreateWorkLogInput = components['schemas']['worklogs.CreateWorkLogInput'];
export type UpdateWorkLogInput = components['schemas']['worklogs.UpdateWorkLogInput'];
export type ApproveWorkLogInput = components['schemas']['worklogs.ApproveWorkLogInput'];
export type RejectWorkLogInput = components['schemas']['worklogs.RejectWorkLogInput'];
export type MissingLogsResponse = components['schemas']['worklogs.MissingLogsResponse'];
export type ApiTimeEntry = components['schemas']['worklogs.TimeEntry'];
export type TimeEntriesPage = components['schemas']['worklogs.TimeEntriesPage'];
export type CreateTimeEntryInput = components['schemas']['worklogs.CreateTimeEntryInput'];
export type UpdateTimeEntryInput = components['schemas']['worklogs.UpdateTimeEntryInput'];
export type ApiWorkPeriod = components['schemas']['worklogs.WorkPeriod'];
export type WorkPeriodsPage = components['schemas']['worklogs.WorkPeriodsPage'];
export type CreateWorkPeriodInput = components['schemas']['worklogs.CreateWorkPeriodInput'];
export type UpdateWorkPeriodInput = components['schemas']['worklogs.UpdateWorkPeriodInput'];

function toQuery(params: Record<string, string | number | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}

export const worklogsApi = {
  list(params: {
    taskId?: string;
    userId?: string;
    from?: string;
    to?: string;
    page?: number;
    pageSize?: number;
    sort?: string;
    dir?: string;
  } = {}) {
    return apiRequest<WorkLogsPage>(`/work-logs${toQuery(params)}`);
  },

  listMine(params: {
    taskId?: string;
    from?: string;
    to?: string;
    page?: number;
    pageSize?: number;
  } = {}) {
    return apiRequest<WorkLogsPage>(`/me/work-logs${toQuery(params)}`);
  },

  listMissing(params: { from?: string; to?: string } = {}) {
    return apiRequest<MissingLogsResponse>(`/me/missing-logs${toQuery(params)}`);
  },

  create(input: CreateWorkLogInput) {
    return apiRequest<ApiWorkLog>('/work-logs', { method: 'POST', body: input });
  },

  update(id: string, input: UpdateWorkLogInput) {
    return apiRequest<ApiWorkLog>(`/work-logs/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: input,
    });
  },

  delete(id: string, version: number) {
    return apiRequest<void>(
      `/work-logs/${encodeURIComponent(id)}?version=${encodeURIComponent(String(version))}`,
      { method: 'DELETE' }
    );
  },

  listReviewQueue(params: {
    status?: string;
    teamId?: string;
    departmentId?: string;
    userId?: string;
    from?: string;
    to?: string;
    page?: number;
    pageSize?: number;
  } = {}) {
    return apiRequest<WorkLogsPage>(`/work-logs/review-queue${toQuery(params)}`);
  },

  approve(id: string, input: ApproveWorkLogInput = {}) {
    return apiRequest<ApiWorkLog>(`/work-logs/${encodeURIComponent(id)}/approve`, {
      method: 'POST',
      body: input,
    });
  },

  reject(id: string, input: RejectWorkLogInput) {
    return apiRequest<ApiWorkLog>(`/work-logs/${encodeURIComponent(id)}/reject`, {
      method: 'POST',
      body: input,
    });
  },

  listTimeEntries(params: {
    taskId?: string;
    userId?: string;
    page?: number;
    pageSize?: number;
  } = {}) {
    return apiRequest<TimeEntriesPage>(`/time-entries${toQuery(params)}`);
  },

  startTimer(input: CreateTimeEntryInput) {
    return apiRequest<ApiTimeEntry>('/time-entries', { method: 'POST', body: input });
  },

  updateTimeEntry(id: string, input: UpdateTimeEntryInput) {
    return apiRequest<ApiTimeEntry>(`/time-entries/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: input,
    });
  },

  listWorkPeriods(page = 1, pageSize = 20) {
    return apiRequest<WorkPeriodsPage>(`/work-periods${toQuery({ page, pageSize })}`);
  },

  createWorkPeriod(input: CreateWorkPeriodInput) {
    return apiRequest<ApiWorkPeriod>('/work-periods', { method: 'POST', body: input });
  },

  updateWorkPeriod(id: string, input: UpdateWorkPeriodInput) {
    return apiRequest<ApiWorkPeriod>(`/work-periods/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: input,
    });
  },
};
