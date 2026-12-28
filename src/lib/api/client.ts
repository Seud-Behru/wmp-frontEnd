import { useAuthSession, type AuthUserSummary } from '@/lib/auth/tokenStore';
import { useFeedbackStore } from '@/lib/feedback/feedbackStore';

export interface ProblemDetail {
  code: string;
  status: number;
  title: string;
  fieldErrors?: Record<string, string>;
}

export class ApiClientError extends Error implements ProblemDetail {
  code: string;
  status: number;
  title: string;
  fieldErrors?: Record<string, string>;

  constructor(problem: ProblemDetail) {
    super(problem.title);
    this.name = 'ApiClientError';
    this.code = problem.code;
    this.status = problem.status;
    this.title = problem.title;
    this.fieldErrors = problem.fieldErrors;
  }
}

function extractFieldErrors(obj: Record<string, unknown>): Record<string, string> | undefined {
  const candidate = obj.fieldErrors ?? obj.errors ?? obj.fields;
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return undefined;
  }
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(candidate as Record<string, unknown>)) {
    if (typeof v === 'string' && v.trim()) {
      out[k] = v;
    } else if (Array.isArray(v) && typeof v[0] === 'string') {
      out[k] = v[0];
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export function applyApiFieldErrors<T extends string>(
  err: unknown,
  setFieldError: (field: T, error: { type?: string; message: string }) => void,
  allowedFields: readonly T[]
): string | null {
  if (!(err instanceof ApiClientError)) return null;
  if (err.fieldErrors) {
    const allowed = new Set<string>(allowedFields);
    for (const [key, msg] of Object.entries(err.fieldErrors)) {
      if (allowed.has(key)) {
        setFieldError(key as T, { type: 'server', message: msg });
      }
    }
  }
  return err.title;
}

const REQUEST_TIMEOUT_MS = 60_000;
const COLD_START_DELAY_MS = 3_000;
const GET_RETRY_DELAYS_MS = [500, 1_500];
const DEFAULT_PUBLIC_API_ORIGIN = '';

function getClientApiOrigin(): string {
  if (process.env.NEXT_PUBLIC_USE_EXTERNAL_BACKEND !== 'true') {
    return DEFAULT_PUBLIC_API_ORIGIN;
  }
  const configured = process.env.NEXT_PUBLIC_API_ORIGIN;
  const origin = configured !== undefined ? configured : DEFAULT_PUBLIC_API_ORIGIN;
  return origin.trim().replace(/\/+$/, '');
}

function buildApiUrl(path: string): { url: string; credentials: RequestCredentials } {
  const normalizedPath = path.startsWith('/api/v1')
    ? path
    : `/api/v1${path.startsWith('/') ? path : `/${path}`}`;
  const origin = getClientApiOrigin();
  if (!origin) {
    return { url: normalizedPath, credentials: 'same-origin' };
  }
  return { url: `${origin}${normalizedPath}`, credentials: 'include' };
}

let inFlightRefresh: Promise<string | null> | null = null;

function createRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `req-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeProblem(status: number, rawBody: unknown): ProblemDetail {
  if (
    rawBody &&
    typeof rawBody === 'object' &&
    'title' in rawBody &&
    typeof (rawBody as { title?: unknown }).title === 'string'
  ) {
    const obj = rawBody as Record<string, unknown> & { code?: unknown; status?: unknown; title: string };
    const baseCode = typeof obj.code === 'string' ? obj.code : `HTTP_${status}`;
    const fieldErrors = extractFieldErrors(obj);
    if (status === 429) {
      return { code: baseCode, status: 429, title: 'Too many tries, wait a moment.', fieldErrors };
    }
    if (status === 409) {
      return {
        code: baseCode,
        status: 409,
        title: obj.title || 'This was changed by someone else. Reload?',
        fieldErrors,
      };
    }
    return {
      code: baseCode,
      status: typeof obj.status === 'number' ? obj.status : status,
      title: obj.title,
      fieldErrors,
    };
  }

  switch (status) {
    case 401:
      return { code: 'UNAUTHORIZED', status: 401, title: 'Please sign in to continue.' };
    case 403:
      return { code: 'FORBIDDEN', status: 403, title: 'You do not have permission for this action.' };
    case 404:
      return { code: 'NOT_FOUND', status: 404, title: 'Requested record was not found.' };
    case 409:
      return { code: 'CONFLICT', status: 409, title: 'This was changed by someone else. Reload?' };
    case 429:
      return { code: 'RATE_LIMITED', status: 429, title: 'Too many tries, wait a moment.' };
    default:
      return {
        code: `HTTP_${status}`,
        status,
        title: status >= 500 ? 'Server error. Please try again.' : 'Request failed.',
      };
  }
}

async function parseJsonSafe(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * Single-flight refresh: concurrent callers share one POST /api/v1/auth/refresh request.
 */
export async function refreshAccessTokenSingleFlight(): Promise<string | null> {
  if (inFlightRefresh) return inFlightRefresh;

  inFlightRefresh = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const refreshTarget = buildApiUrl('/auth/refresh');
      const res = await fetch(refreshTarget.url, {
        method: 'POST',
        credentials: refreshTarget.credentials,
        headers: {
          Accept: 'application/json',
          'X-Request-Id': createRequestId(),
        },
        signal: controller.signal,
      });

      if (!res.ok) {
        if (res.status === 403) {
          const problemBody = (await parseJsonSafe(res)) as { code?: string } | null;
          if (problemBody?.code === 'PASSWORD_CHANGE_REQUIRED') {
            useAuthSession.getState().setMustChangePassword(true);
          }
        }
        return null;
      }

      const data = (await parseJsonSafe(res)) as {
        accessToken?: string;
        user?: AuthUserSummary;
      } | null;

      if (!data?.accessToken) return null;
      useAuthSession.getState().setSession(data.accessToken, data.user ?? null);
      return data.accessToken;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
      inFlightRefresh = null;
    }
  })();

  return inFlightRefresh;
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  isMultipart?: boolean;
  skipAuthRefresh?: boolean;
  redirectOnAuthFailure?: boolean;
  signal?: AbortSignal;
  timeoutMs?: number;
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {}
): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase() as NonNullable<ApiRequestOptions['method']>;
  const isSafeGet = method === 'GET';
  const maxRetries = isSafeGet ? GET_RETRY_DELAYS_MS.length : 0;
  const timeoutMs = options.timeoutMs ?? REQUEST_TIMEOUT_MS;
  const { url, credentials } = buildApiUrl(path);

  let hasTriedRefresh = false;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (options.signal?.aborted) {
      throw new ApiClientError({
        code: 'CANCELLED',
        status: 499,
        title: 'Request cancelled.',
      });
    }

    const controller = new AbortController();
    let timedOut = false;
    const onExternalAbort = () => controller.abort();
    if (options.signal) {
      options.signal.addEventListener('abort', onExternalAbort, { once: true });
    }
    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    let slowMarked = false;
    const slowTimer = setTimeout(() => {
      slowMarked = true;
      useFeedbackStore.getState().incrementSlow();
    }, COLD_START_DELAY_MS);

    try {
      const headers = new Headers();
      headers.set('Accept', 'application/json');
      headers.set('X-Request-Id', createRequestId());

      const token = useAuthSession.getState().accessToken;
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }

      let fetchBody: BodyInit | undefined;
      if (options.body !== undefined) {
        if (options.isMultipart && options.body instanceof FormData) {
          fetchBody = options.body;
        } else {
          headers.set('Content-Type', 'application/json');
          fetchBody = JSON.stringify(options.body);
        }
      }

      const res = await fetch(url, {
        method,
        headers,
        body: fetchBody,
        credentials,
        signal: controller.signal,
      });

      if (res.status === 401 && !options.skipAuthRefresh && !hasTriedRefresh) {
        hasTriedRefresh = true;
        const nextToken = await refreshAccessTokenSingleFlight();
        if (nextToken) {
          continue;
        }
        useAuthSession.getState().clearSession(true);
        if (
          options.redirectOnAuthFailure !== false &&
          typeof window !== 'undefined' &&
          !window.location.pathname.startsWith('/login')
        ) {
          window.location.assign('/login?expired=1');
        }
        throw new ApiClientError({
          code: 'SESSION_EXPIRED',
          status: 401,
          title: 'Your session expired. Please sign in again.',
        });
      }

      if (res.status === 204) {
        return undefined as T;
      }

      const parsed = await parseJsonSafe(res);

      if (!res.ok) {
        const normalized = normalizeProblem(res.status, parsed);
        if (normalized.status === 403 && normalized.code === 'PASSWORD_CHANGE_REQUIRED') {
          useAuthSession.getState().setMustChangePassword(true);
        }
        // Retry safe GET on transient 502/503/504 host wakeups
        if (isSafeGet && [502, 503, 504].includes(res.status) && attempt < maxRetries) {
          await sleep(GET_RETRY_DELAYS_MS[attempt]);
          continue;
        }
        throw new ApiClientError(normalized);
      }

      return parsed as T;
    } catch (err) {
      if (err instanceof ApiClientError) {
        throw err;
      }
      const callerAborted = Boolean(options.signal?.aborted) && !timedOut;
      if (callerAborted) {
        throw new ApiClientError({
          code: 'CANCELLED',
          status: 499,
          title: 'Request cancelled.',
        });
      }
      const isTransient = err instanceof Error && (err.name === 'AbortError' || err instanceof TypeError);
      if (isSafeGet && isTransient && attempt < maxRetries) {
        await sleep(GET_RETRY_DELAYS_MS[attempt]);
        continue;
      }
      const isTimeout = timedOut || (err instanceof Error && err.name === 'AbortError');
      throw new ApiClientError({
        code: isTimeout ? 'TIMEOUT' : 'NETWORK_ERROR',
        status: isTimeout ? 504 : 503,
        title: isTimeout
          ? `The server took longer than ${Math.round(timeoutMs / 1000)} seconds to respond. Please try again.`
          : 'Network error while contacting the server.',
      });
    } finally {
      if (options.signal) {
        options.signal.removeEventListener('abort', onExternalAbort);
      }
      clearTimeout(timeoutId);
      clearTimeout(slowTimer);
      if (slowMarked) {
        useFeedbackStore.getState().decrementSlow();
      }
    }
  }

  throw new ApiClientError({
    code: 'UNEXPECTED_RETRY_EXIT',
    status: 500,
    title: 'Request failed.',
  });
}
