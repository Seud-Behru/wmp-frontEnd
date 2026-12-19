import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from './route';

describe('API proxy authorization responses', () => {
  beforeEach(() => {
    vi.stubEnv('API_ORIGIN', 'https://api.example.test');
    vi.stubEnv('WMP_USE_LOCAL_BACKEND', 'false');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it.each([403, 404])('preserves upstream %s responses', async (status) => {
    const body = {
      code: status === 403 ? 'FORBIDDEN' : 'NOT_FOUND',
      status,
      title: 'Project access denied.',
    };
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    const request = new NextRequest('http://localhost/api/v1/projects/project-1');
    const response = await GET(request, {
      params: Promise.resolve({ path: ['projects', 'project-1'] }),
    });

    expect(response.status).toBe(status);
    expect(await response.json()).toEqual(body);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.example.test/api/v1/projects/project-1',
      expect.objectContaining({ method: 'GET' })
    );
  });
});
