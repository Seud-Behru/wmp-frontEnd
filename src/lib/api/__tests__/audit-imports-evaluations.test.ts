import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { auditApi } from '@/lib/api/audit';
import { evaluationsApi } from '@/lib/api/evaluations';
import { importsApi } from '@/lib/api/imports';
import { useAuthSession } from '@/lib/auth/tokenStore';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(body === null ? '' : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Audit, Imports, and Evaluations API clients', () => {
  beforeEach(() => {
    useAuthSession.getState().setSession('test-token', {
      id: 'u-admin',
      orgId: 'org-1',
      email: 'admin@simbatech.et',
      fullName: 'Admin User',
      status: 'ACTIVE',
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('auditApi', () => {
    it('requests /api/v1/audit with query parameters and returns AuditPage', async () => {
      const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        expect(url).toContain('/api/v1/audit');
        expect(url).toContain('action=TASK_CREATED');
        expect(url).toContain('channel=web');
        expect(url).toContain('page=1');
        return jsonResponse(200, {
          items: [
            {
              id: 1,
              orgId: 'org-1',
              userId: 'u-samuel',
              action: 'TASK_CREATED',
              entity: 'task',
              entityId: 't-123',
              channel: 'web',
              ip: '196.189.44.12',
              at: '2026-11-23T08:00:00Z',
            },
          ],
          total: 1,
          page: 1,
          pageSize: 20,
        });
      });
      vi.stubGlobal('fetch', fetchMock);

      const res = await auditApi.list({ action: 'TASK_CREATED', channel: 'web', page: 1, pageSize: 20 });
      expect(res.total).toBe(1);
      expect(res.items?.[0]?.action).toBe('TASK_CREATED');
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('importsApi', () => {
    it('uploads multipart Excel file with mapping and returns validated batch', async () => {
      const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        expect(url).toContain('/api/v1/imports');
        expect(init?.method).toBe('POST');
        expect(init?.body).toBeInstanceOf(FormData);
        return jsonResponse(201, {
          id: 'imp-100',
          orgId: 'org-1',
          sourceFilename: 'Intern_Training_Tracker.xlsx',
          status: 'VALIDATED',
          validationReport: {
            valid: true,
            rowCounts: { Members: 4, Tasks: 6, WorkLogs: 18 },
            errors: [],
            warnings: [],
          },
          reconciliationReport: {
            matched: true,
            sourceCounts: { Members: 4, Tasks: 6 },
            committedCounts: { Members: 4, Tasks: 6 },
            sourceWeek1GroupAverage: 75.0,
          },
        });
      });
      vi.stubGlobal('fetch', fetchMock);

      const file = new File(['mock content'], 'Intern_Training_Tracker.xlsx', {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const res = await importsApi.upload(file, { Interns: 'users' });
      expect(res.id).toBe('imp-100');
      expect(res.status).toBe('VALIDATED');
      expect(res.validationReport?.valid).toBe(true);
    });

    it('fetches, commits, and rolls back an import batch', async () => {
      const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith('/api/v1/imports/imp-100/commit')) {
          expect(init?.method).toBe('POST');
          return jsonResponse(200, { id: 'imp-100', status: 'COMMITTED', committedAt: '2026-12-01T10:05:00Z' });
        }
        if (url.endsWith('/api/v1/imports/imp-100/rollback')) {
          expect(init?.method).toBe('POST');
          return jsonResponse(200, { id: 'imp-100', status: 'ROLLED_BACK', rolledBackAt: '2026-12-01T10:10:00Z' });
        }
        return jsonResponse(200, { id: 'imp-100', status: 'VALIDATED' });
      });
      vi.stubGlobal('fetch', fetchMock);

      const getRes = await importsApi.get('imp-100');
      expect(getRes.status).toBe('VALIDATED');

      const commitRes = await importsApi.commit('imp-100');
      expect(commitRes.status).toBe('COMMITTED');

      const rollbackRes = await importsApi.rollback('imp-100');
      expect(rollbackRes.status).toBe('ROLLED_BACK');
    });
  });

  describe('evaluationsApi', () => {
    it('manages scores, period status, models, and reports', async () => {
      const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.includes('/api/v1/evaluations/scores') && init?.method === 'POST') {
          const body = JSON.parse(String(init.body));
          return jsonResponse(200, { id: 'score-1', ...body });
        }
        if (url.includes('/api/v1/evaluations/scores')) {
          return jsonResponse(200, {
            items: [{ id: 'score-1', modelId: 'sm-daily', taskId: 't-1', userId: 'u-dawit', scoreDate: '2026-11-30', score: 18 }],
          });
        }
        if (url.includes('/api/v1/evaluations/period') && init?.method === 'PATCH') {
          const body = JSON.parse(String(init.body));
          return jsonResponse(200, { status: body.status, reopenReason: body.reopenReason, updatedAt: '2026-12-01T12:00:00Z' });
        }
        if (url.includes('/api/v1/evaluations/period')) {
          return jsonResponse(200, { status: 'OPEN', updatedAt: '2026-12-01T10:00:00Z' });
        }
        if (url.includes('/api/v1/evaluations/reports')) {
          return jsonResponse(200, {
            cohortMembers: [
              { userId: 'u-dawit', fullName: 'Dawit Kebede', week1Score: 75, dayCappedScore: 18, dayRawScore: 18, strongestCategory: 'Odoo' },
            ],
            skillAnalytics: [{ category: 'Odoo', avgPercent: 86 }],
            groupAverage: 75.0,
          });
        }
        return jsonResponse(200, { items: [] });
      });
      vi.stubGlobal('fetch', fetchMock);

      const scores = await evaluationsApi.getScores({ scoreDate: '2026-11-30' });
      expect(scores.items.length).toBe(1);

      const saved = await evaluationsApi.upsertScore({
        modelId: 'sm-daily',
        taskId: 't-1',
        userId: 'u-dawit',
        scoreDate: '2026-11-30',
        score: 19,
        remark: 'Great test coverage',
      });
      expect(saved.score).toBe(19);

      const period = await evaluationsApi.getPeriodStatus();
      expect(period.status).toBe('OPEN');

      const updatedPeriod = await evaluationsApi.setPeriodStatus('FINALIZED');
      expect(updatedPeriod.status).toBe('FINALIZED');

      const reports = await evaluationsApi.getReports();
      expect(reports.groupAverage).toBe(75.0);
      expect(reports.cohortMembers[0]?.fullName).toBe('Dawit Kebede');
    });
  });
});
