'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { LoadingState } from '@/components/feedback/States';
import { authApi } from '@/lib/api/auth';
import { hasPermission } from '@/lib/auth/permissions';
import { useAuthSession } from '@/lib/auth/tokenStore';

const PUBLIC_PATHS = ['/login', '/register', '/verify-otp', '/forgot-password', '/reset-password', '/invite'];

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

let bootstrapPromise: Promise<boolean> | null = null;

export function AuthBootstrap({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const bootstrapped = useAuthSession((s) => s.bootstrapped);
  const accessToken = useAuthSession((s) => s.accessToken);
  const permissions = useAuthSession((s) => s.permissions);

  useEffect(() => {
    if (bootstrapped) return;
    if (!bootstrapPromise) {
      bootstrapPromise = authApi.bootstrapSession().finally(() => {
        bootstrapPromise = null;
      });
    }
  }, [bootstrapped]);

  useEffect(() => {
    if (!bootstrapped) return;
    if (!accessToken && !isPublicPath(pathname)) {
      router.replace('/login');
    }
  }, [bootstrapped, accessToken, pathname, router]);

  // Route-level permission guard based on GET /me/permissions (Phase 1 #10)
  if (!isPublicPath(pathname)) {
    if (!bootstrapped) {
      return (
        <div className="min-h-screen bg-background flex items-center justify-center p-4">
          <LoadingState message="Restoring your session..." />
        </div>
      );
    }
    if (!accessToken) {
      return (
        <div className="min-h-screen bg-background flex items-center justify-center p-4">
          <LoadingState message="Redirecting to sign in..." />
        </div>
      );
    }
    if (pathname.startsWith('/admin/audit') && permissions && !hasPermission(permissions, 'audit', 'read')) {
      return (
        <div className="min-h-screen bg-background flex items-center justify-center p-4">
          <div className="max-w-md bg-surface border border-border rounded-md p-6 text-center">
            <h1 className="font-headline text-headline-md text-on-surface">Access restricted</h1>
            <p className="font-body text-body-sm text-text-secondary mt-1">
              You do not have permission to view this page.
            </p>
          </div>
        </div>
      );
    }
  }

  return <>{children}</>;
}
