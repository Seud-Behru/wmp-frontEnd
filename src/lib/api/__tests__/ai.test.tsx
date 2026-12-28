import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAiStatus } from '@/components/hooks/useAiStatus';
import { aiApi, isAiMockEnabled } from '@/lib/api/ai';
import { resetAiMockState } from '@/lib/api/aiMock';
import { ApiClientError } from '@/lib/api/client';
import { useAuthSession } from '@/lib/auth/tokenStore';

function createWrapper() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

describe('AI Step 1 plumbing', () => {
  const originalEnv = process.env.NEXT_PUBLIC_AI_MOCK;

  beforeEach(() => {
    vi.restoreAllMocks();
    resetAiMockState();
    delete process.env.NEXT_PUBLIC_AI_MOCK;
    act(() => {
      useAuthSession.getState().setSession('tok-1', {
        id: 'u-1',
        orgId: 'o-1',
        email: 'dev@example.com',
        fullName: 'Dev User',
        status: 'ACTIVE',
      });
    });
  });

  afterEach(() => {
    act(() => {
      useAuthSession.getState().clearSession();
    });
    if (originalEnv === undefined) {
      delete process.env.NEXT_PUBLIC_AI_MOCK;
    } else {
      process.env.NEXT_PUBLIC_AI_MOCK = originalEnv;
    }
  });

  it('defaults NEXT_PUBLIC_AI_MOCK off', () => {
    expect(isAiMockEnabled()).toBe(false);
  });

  it('returns clearly labeled mock data when NEXT_PUBLIC_AI_MOCK=true', async () => {
    process.env.NEXT_PUBLIC_AI_MOCK = 'true';
    expect(isAiMockEnabled()).toBe(true);
    const status = await aiApi.getStatus();
    expect(status.enabled).toBe(true);
    expect(status.mock).toBe(true);
    const chat = await aiApi.chat({ message: 'Summarize tasks', context: { projectId: 'p-1' } });
    expect(chat.answer).toContain('[MOCK]');
    expect(chat.mock).toBe(true);
  });

  it('useAiStatus fails closed silently on 404 without throwing', async () => {
    const spy = vi
      .spyOn(aiApi, 'getStatus')
      .mockRejectedValue(new ApiClientError({ code: 'NOT_FOUND', status: 404, title: 'Not found' }));
    const { result } = renderHook(() => useAiStatus(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(spy).toHaveBeenCalledTimes(1);
    expect(result.current.available).toBe(false);
    expect(result.current.enabled).toBe(false);
    expect(result.current.status).toBeNull();
  });

  it('useAiStatus fails closed silently on 403', async () => {
    const spy = vi
      .spyOn(aiApi, 'getStatus')
      .mockRejectedValue(new ApiClientError({ code: 'FORBIDDEN', status: 403, title: 'Forbidden' }));
    const { result } = renderHook(() => useAiStatus(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(spy).toHaveBeenCalledTimes(1);
    expect(result.current.available).toBe(false);
    expect(result.current.enabled).toBe(false);
  });

  it('useAiStatus returns available:true and enabled:false when backend reports disabled', async () => {
    vi.spyOn(aiApi, 'getStatus').mockResolvedValue({ enabled: false });
    const { result } = renderHook(() => useAiStatus(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.available).toBe(true);
    expect(result.current.enabled).toBe(false);
    expect(result.current.status).toBeNull();
  });

  it('useAiStatus retries transient failures silently instead of caching null forever', async () => {
    const spy = vi
      .spyOn(aiApi, 'getStatus')
      .mockRejectedValueOnce(new ApiClientError({ code: 'UPSTREAM_UNAVAILABLE', status: 503, title: 'Waking up' }))
      .mockResolvedValueOnce({ enabled: true, features: ['chat'] });
    const { result } = renderHook(() => useAiStatus(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.enabled).toBe(true), { timeout: 5_000 });
    expect(spy).toHaveBeenCalledTimes(2);
    expect(result.current.available).toBe(true);
  });

  it('useAiStatus returns enabled:true when backend enables AI', async () => {
    vi.spyOn(aiApi, 'getStatus').mockResolvedValue({ enabled: true, features: ['chat'] });
    const { result } = renderHook(() => useAiStatus(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.enabled).toBe(true));
    expect(result.current.available).toBe(true);
    expect(result.current.status?.features).toEqual(['chat']);
  });
});
