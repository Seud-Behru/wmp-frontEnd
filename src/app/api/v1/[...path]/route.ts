import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const DEFAULT_API_ORIGIN = 'https://wmp-1.onrender.com';
const PROXY_TIMEOUT_MS = 65_000;

function getApiOrigin(): string {
  const configuredOrigin = (process.env.API_ORIGIN || '').trim().replace(/\/+$/, '');
  return configuredOrigin || DEFAULT_API_ORIGIN;
}

function rewriteSetCookie(cookieHeader: string, isHttpDev: boolean): string {
  // Strip any backend Domain attribute so the cookie binds to the frontend same-origin host.
  let updated = cookieHeader.replace(/;\s*Domain=[^;]+/gi, '');
  // On plain HTTP localhost dev, strip Secure so the browser stores and sends the httpOnly SameSite=Lax cookie.
  if (isHttpDev) {
    updated = updated.replace(/;\s*Secure\b/gi, '');
  }
  return updated;
}

async function handleProxy(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
): Promise<NextResponse> {
  const { path } = await context.params;
  const origin = getApiOrigin();

  if (req.headers.get('x-wmp-proxy') === '1') {
    return NextResponse.json(
      {
        code: 'PROXY_LOOP',
        status: 502,
        title: 'API proxy target points back to this server.',
      },
      { status: 502 }
    );
  }

  const targetPath = path.map(encodeURIComponent).join('/');
  const targetUrl = `${origin}/api/v1/${targetPath}${req.nextUrl.search}`;

  const forwardHeaders = new Headers();
  const passthroughHeaderNames = [
    'accept',
    'authorization',
    'content-type',
    'cookie',
    'x-request-id',
    'x-telegram-bot-api-secret-token',
  ];
  for (const name of passthroughHeaderNames) {
    const val = req.headers.get(name);
    if (val) forwardHeaders.set(name, val);
  }
  forwardHeaders.set('x-wmp-proxy', '1');

  const hasBody = !['GET', 'HEAD'].includes(req.method.toUpperCase());
  const body = hasBody ? await req.arrayBuffer() : undefined;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), PROXY_TIMEOUT_MS);

  try {
    const upstream = await fetch(targetUrl, {
      method: req.method,
      headers: forwardHeaders,
      body,
      redirect: 'manual',
      signal: controller.signal,
    });

    const responseHeaders = new Headers();
    const contentType = upstream.headers.get('content-type');
    if (contentType) responseHeaders.set('content-type', contentType);
    const requestId = upstream.headers.get('x-request-id');
    if (requestId) responseHeaders.set('x-request-id', requestId);

    const forwardedProto = req.headers.get('x-forwarded-proto');
    const isHttps = req.nextUrl.protocol === 'https:' || forwardedProto === 'https';
    const isHttpDev = !isHttps;
    const setCookies =
      typeof upstream.headers.getSetCookie === 'function'
        ? upstream.headers.getSetCookie()
        : [];
    for (const cookie of setCookies) {
      responseHeaders.append('set-cookie', rewriteSetCookie(cookie, isHttpDev));
    }

    const resBody = upstream.status === 204 ? null : await upstream.arrayBuffer();
    return new NextResponse(resBody, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch (error) {
    const timedOut = error instanceof Error && error.name === 'AbortError';
    return NextResponse.json(
      {
        code: timedOut ? 'UPSTREAM_TIMEOUT' : 'UPSTREAM_UNAVAILABLE',
        status: 502,
        title: timedOut ? 'The deployed API timed out.' : 'The deployed API is unavailable.',
      },
      { status: 502 }
    );
  } finally {
    clearTimeout(timeout);
  }
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  return handleProxy(req, ctx);
}
export async function POST(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  return handleProxy(req, ctx);
}
export async function PUT(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  return handleProxy(req, ctx);
}
export async function PATCH(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  return handleProxy(req, ctx);
}
export async function DELETE(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  return handleProxy(req, ctx);
}
