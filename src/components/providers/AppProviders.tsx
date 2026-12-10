'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { AuthBootstrap } from '@/components/auth/AuthBootstrap';
import { ColdStartNotice } from '@/components/feedback/ColdStartNotice';
import { ErrorBoundary } from '@/components/feedback/ErrorBoundary';
import { ToastHost } from '@/components/feedback/ToastHost';

export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 1000 * 30,
            refetchOnWindowFocus: false,
            retry: false,
          },
        },
      })
  );

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <AuthBootstrap>{children}</AuthBootstrap>
        <ColdStartNotice />
        <ToastHost />
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
