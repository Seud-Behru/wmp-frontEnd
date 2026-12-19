import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from './route';

describe('API proxy responses', () => {
  beforeEach(() => {
    vi.stubEnv('API_ORIGIN', 'https://api.example.test');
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

  it('forwards Evaluation requests to the configured backend', async () => {
    vi.stubEnv('WMP_USE_LOCAL_BACKEND', 'true');
    const body = { items: [{ id: 'model-1', name: 'Daily scoring' }] };
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    const request = new NextRequest('http://localhost/api/v1/evaluations/models');
    const response = await GET(request, {
      params: Promise.resolve({ path: ['evaluations', 'models'] }),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(body);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.example.test/api/v1/evaluations/models',
      expect.objectContaining({ method: 'GET' })
    );
  });

  it('returns an upstream error instead of falling back to local data', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')));

    const request = new NextRequest('http://localhost/api/v1/evaluations/models');
    const response = await GET(request, {
      params: Promise.resolve({ path: ['evaluations', 'models'] }),
    });

    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({
      code: 'UPSTREAM_UNAVAILABLE',
      status: 502,
      title: 'The deployed API is unavailable.',
    });
  });
});
