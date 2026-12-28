import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET, POST } from '@/app/api/v1/[...path]/route';

describe('/api/v1/[...path] proxy route', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('rejects proxy loops with 502 PROXY_LOOP', async () => {
    const req = new NextRequest('http://localhost:3000/api/v1/me/telegram', {
      method: 'GET',
      headers: { 'x-wmp-proxy': '1' },
    });

    const res = await GET(req, { params: Promise.resolve({ path: ['me', 'telegram'] }) });
    const body = await res.json();

    expect(res.status).toBe(502);
    expect(body.code).toBe('PROXY_LOOP');
  });

  it('forwards telegram webhook secret header to upstream backend', async () => {
    const fetchSpy = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    );
    global.fetch = fetchSpy as unknown as typeof fetch;

    const req = new NextRequest('http://localhost:3000/api/v1/telegram/webhook', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-telegram-bot-api-secret-token': 'secret-123',
      },
      body: JSON.stringify({ update_id: 1 }),
    });

    const res = await POST(req, { params: Promise.resolve({ path: ['telegram', 'webhook'] }) });
    expect(res.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    const [, init] = fetchSpy.mock.calls[0];
    const forwardedHeaders = init.headers as Headers;
    expect(forwardedHeaders.get('x-telegram-bot-api-secret-token')).toBe('secret-123');
    expect(forwardedHeaders.get('x-wmp-proxy')).toBe('1');
  });
});
