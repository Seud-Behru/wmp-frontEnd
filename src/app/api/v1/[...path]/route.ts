import { NextRequest, NextResponse } from 'next/server';
import { handleLocalApiRequest } from '@/lib/api/localBackend';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const DEFAULT_API_ORIGIN = 'https://wmp-1.onrender.com';
const PROXY_TIMEOUT_MS = 65_000;

function getDeployedApiOrigin(): string {
  return (process.env.API_ORIGIN || DEFAULT_API_ORIGIN).trim().replace(/\/+$/, '');
}

function getApiOrigin(): string {
  if (process.env.WMP_USE_LOCAL_BACKEND === 'true') {
    return '';
  }
  return getDeployedApiOrigin();
}

function isStrictBackendRoute(path: string[]): boolean {
  return (
    path[0] === 'penalties' ||
    path[0] === 'penalty-policies' ||
    (path[0] === 'me' &&
      (path[1] === 'penalties' ||
        path[1] === 'notifications' ||
        path[1] === 'notification-prefs' ||
        path[1] === 'telegram')) ||
    path[0] === 'telegram' ||
    path[0] === 'ai' ||
    (path[0] === 'admin' && path[1] === 'integrations' && path[2] === 'telegram')
  );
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
  const strictBackendRoute = isStrictBackendRoute(path);
  const origin = strictBackendRoute ? getDeployedApiOrigin() : getApiOrigin();

  if (!strictBackendRoute && (!origin || path[0] === 'evaluations')) {
    return handleLocalApiRequest(req, path);
  }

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

    if (upstream.status === 404 && !strictBackendRoute) {
      return handleLocalApiRequest(req, path);
    }

    if (strictBackendRoute && contentType && contentType.toLowerCase().includes('text/html')) {
      return NextResponse.json(
        {
          code: 'UPSTREAM_UNAVAILABLE',
          status: 503,
          title: 'Deployed backend returned an unexpected HTML response (possibly starting up). Please try again.',
        },
        { status: 503 }
      );
    }

    const resBody = upstream.status === 204 ? null : await upstream.arrayBuffer();
    return new NextResponse(resBody, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch {
    if (strictBackendRoute) {
      return NextResponse.json(
        {
          code: 'UPSTREAM_UNAVAILABLE',
          status: 503,
          title: 'Could not reach the deployed backend. Please try again in a moment.',
        },
        { status: 503 }
      );
    }
    // If upstream is unreachable or offline, fall back to local backend
    return handleLocalApiRequest(req, path);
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
