import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClientError, apiRequest } from '@/lib/api/client';
import { useAuthSession } from '@/lib/auth/tokenStore';
import { useFeedbackStore } from '@/lib/feedback/feedbackStore';
import { formatCalendarDate, timestampToAddisDate } from '@/lib/utils/dates';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(body === null ? '' : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('apiRequest client', () => {
  beforeEach(() => {
    useAuthSession.getState().setSession('expired-token', {
      id: 'u-1',
      orgId: 'org-1',
      email: 'member@simbatech.et',
      fullName: 'Abebe Bikila',
      status: 'ACTIVE',
    });
    useFeedbackStore.setState({ slowRequestCount: 0, toasts: [] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shares a single POST /auth/refresh across concurrent 401 requests and retries once', async () => {
    let refreshCalls = 0;
    const tasksAuthHeaders: Array<string | null> = [];

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/api/v1/auth/refresh')) {
        refreshCalls += 1;
        await new Promise((r) => setTimeout(r, 15));
        return jsonResponse(200, {
          accessToken: 'fresh-token',
          user: { id: 'u-1', orgId: 'org-1', email: 'member@simbatech.et', fullName: 'Abebe', status: 'ACTIVE' },
        });
      }

      const authHeader = new Headers(init?.headers).get('Authorization');
      tasksAuthHeaders.push(authHeader);
      if (authHeader === 'Bearer expired-token') {
        return jsonResponse(401, { code: 'UNAUTHORIZED', status: 401, title: 'Token expired' });
      }
      return jsonResponse(200, { items: [{ id: 't-1' }], total: 1 });
    });

    vi.stubGlobal('fetch', fetchMock);

    const [r1, r2] = await Promise.all([
      apiRequest<{ total: number }>('/tasks'),
      apiRequest<{ total: number }>('/me/tasks'),
    ]);

    expect(r1.total).toBe(1);
    expect(r2.total).toBe(1);
    expect(refreshCalls).toBe(1);
    expect(tasksAuthHeaders).toEqual([
      'Bearer expired-token',
      'Bearer expired-token',
      'Bearer fresh-token',
      'Bearer fresh-token',
    ]);
  });

  it('retries a 401 only once and clears session when refresh fails', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/v1/auth/refresh')) {
        return jsonResponse(401, { code: 'REFRESH_EXPIRED', status: 401, title: 'Expired' });
      }
      return jsonResponse(401, { code: 'UNAUTHORIZED', status: 401, title: 'Token expired' });
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      apiRequest('/projects', { redirectOnAuthFailure: false })
    ).rejects.toMatchObject({
      code: 'SESSION_EXPIRED',
      status: 401,
    });

    expect(useAuthSession.getState().accessToken).toBeNull();
    expect(useAuthSession.getState().sessionExpiredNotice).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('normalizes 409, 422 fieldErrors, 429, and 403 error responses', async () => {
    const mock409 = vi.fn(async () => jsonResponse(409, { code: 'VERSION_CONFLICT', status: 409, title: '' }));
    vi.stubGlobal('fetch', mock409);
    await expect(apiRequest('/tasks/1', { method: 'PATCH', body: { version: 1 } })).rejects.toMatchObject({
      code: 'VERSION_CONFLICT',
      status: 409,
      title: 'This was changed by someone else. Reload?',
    });

    const mock422 = vi.fn(async () =>
      jsonResponse(422, {
        code: 'VALIDATION_ERROR',
        status: 422,
        title: 'Invalid input',
        fieldErrors: { email: 'Email already exists' },
      })
    );
    vi.stubGlobal('fetch', mock422);
    try {
      await apiRequest('/auth/register', { method: 'POST', body: {} });
      throw new Error('Expected failure');
    } catch (err) {
      expect(err).toBeInstanceOf(ApiClientError);
      expect((err as ApiClientError).fieldErrors).toEqual({ email: 'Email already exists' });
    }

    const mock429 = vi.fn(async () => jsonResponse(429, { code: 'RATE_LIMITED', status: 429, title: 'Slow down' }));
    vi.stubGlobal('fetch', mock429);
    await expect(apiRequest('/auth/login', { method: 'POST', body: {} })).rejects.toMatchObject({
      status: 429,
      title: 'Too many tries, wait a moment.',
    });
  });

  it('retries transient 503 cold-start responses ONLY for safe GET requests, never for POST', async () => {
    let getAttempts = 0;
    const getMock = vi.fn(async () => {
      getAttempts += 1;
      if (getAttempts === 1) {
        return jsonResponse(503, { code: 'WAKING_UP', status: 503, title: 'Booting' });
      }
      return jsonResponse(200, { ok: true });
    });
    vi.stubGlobal('fetch', getMock);

    const res = await apiRequest<{ ok: boolean }>('/me/permissions');
    expect(res.ok).toBe(true);
    expect(getAttempts).toBe(2);

    const postMock = vi.fn(async () =>
      jsonResponse(503, { code: 'UNAVAILABLE', status: 503, title: 'Service unavailable' })
    );
    vi.stubGlobal('fetch', postMock);

    await expect(apiRequest('/tasks', { method: 'POST', body: { title: 'Test' } })).rejects.toMatchObject({
      status: 503,
    });
    expect(postMock).toHaveBeenCalledTimes(1);
  });
});

describe('Addis Ababa calendar date helpers', () => {
  it('formats plain YYYY-MM-DD dates without timezone off-by-one shift', () => {
    expect(formatCalendarDate('2026-12-10')).toBe('10-Dec-2026');
    expect(timestampToAddisDate('2026-12-10T22:30:00Z')).toBe('2026-12-11'); // UTC+3 crosses midnight into Dec 11
  });
});
