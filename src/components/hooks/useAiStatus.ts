'use client';

import { useQuery } from '@tanstack/react-query';
import { aiApi, isAiMockEnabled, type AiStatusResponse } from '@/lib/api/ai';
import { ApiClientError } from '@/lib/api/client';
import { queryKeys } from '@/lib/api/queryKeys';
import { useAuthSession } from '@/lib/auth/tokenStore';

export interface UseAiStatusResult {
  /** True when GET /ai/status responded 200 (even if org AI is currently disabled). */
  available: boolean;
  /** True only when AI is enabled for the caller. */
  enabled: boolean;
  isMock: boolean;
  status: AiStatusResponse | null;
  isLoading: boolean;
}

/**
 * Calls GET /ai/status once per authenticated session.
 * Silently hides AI (enabled: false, never throws/shows errors) on disabled,
 * 403, 404, or any request failure (SRS 10.3).
 * Transient failures (cold start / 5xx / timeout) are not permanently cached
 * so the assistant reappears once the backend responds.
 */
export function useAiStatus(): UseAiStatusResult {
  const accessToken = useAuthSession((s) => s.accessToken);
  const userId = useAuthSession((s) => s.user?.id ?? null);
  const mustChangePassword = useAuthSession((s) => s.mustChangePassword || Boolean(s.user?.mustChangePassword));

  const isActive = Boolean(accessToken && userId && !mustChangePassword);

  const query = useQuery<AiStatusResponse | null>({
    queryKey: queryKeys.aiStatus(userId),
    enabled: isActive,
    staleTime: Infinity,
    gcTime: Infinity,
    retry: (failureCount, err) => {
      if (err instanceof ApiClientError && (err.status === 401 || err.status === 403 || err.status === 404)) {
        return false;
      }
      return failureCount < 1;
    },
    retryDelay: 1_500,
    refetchOnWindowFocus: (q) => q.state.status === 'error',
    refetchOnMount: (q) => q.state.status === 'error',
    refetchOnReconnect: (q) => q.state.status === 'error',
    queryFn: async ({ signal }) => {
      try {
        return await aiApi.getStatus({ signal });
      } catch (err) {
        if (err instanceof ApiClientError && (err.status === 403 || err.status === 404)) {
          return null;
        }
        // Let transient errors stay uncached so recovery succeeds silently (never surfaced to UI).
        throw err;
      }
    },
  });

  const data = query.data ?? null;
  const available = data !== null;
  const enabled = Boolean(data?.enabled);

  return {
    available,
    enabled,
    isMock: Boolean(data?.mock ?? (enabled && isAiMockEnabled())),
    status: enabled ? data : null,
    isLoading: isActive && query.isLoading,
  };
}
