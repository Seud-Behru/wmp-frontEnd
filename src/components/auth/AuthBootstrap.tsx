'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { ForbiddenState } from '@/components/feedback/ForbiddenState';
import { LoadingState } from '@/components/feedback/States';
import { AppShell } from '@/components/layout/AppShell';
import { authApi } from '@/lib/api/auth';
import {
  canCreateProject,
  canCreateTask,
  canImportData,
  canManageCategories,
  canManageInvitations,
  canManageOrganization,
  canManagePenaltyPolicies,
  canManageRoles,
  canManageUsers,
  canReviewWorkLogs,
  canViewAuditLogPermission,
  canViewEvaluation,
  canViewPenaltiesQueue,
  canViewReports,
  canViewTeamWorkload,
  hasPermission,
} from '@/lib/auth/permissions';
import { useAuthSession, type EffectivePermissionsState } from '@/lib/auth/tokenStore';

const PUBLIC_PATHS = ['/login', '/accept-invite', '/verify-otp', '/forgot-password', '/reset-password', '/invite'];

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export function isPasswordChangePath(pathname: string): boolean {
  return pathname === '/change-password' || pathname.startsWith('/change-password/');
}

export function isRouteAllowed(pathname: string, permissions: EffectivePermissionsState | null): boolean {
  if (!permissions) return true;
  if (pathname === '/reports' || pathname.startsWith('/reports/')) {
    return canViewReports(permissions);
  }
  if (pathname === '/projects/new' || pathname.startsWith('/projects/new/')) {
    return canCreateProject(permissions);
  }
  if (pathname === '/tasks/new' || pathname.startsWith('/tasks/new/')) {
    return canCreateTask(permissions);
  }
  if (/^\/tasks\/[^/]+\/edit(\/|$)/.test(pathname)) {
    return hasPermission(permissions, 'tasks', 'update');
  }
  if (pathname === '/work-logs/review' || pathname.startsWith('/work-logs/review/')) {
    return canReviewWorkLogs(permissions);
  }
  if (pathname === '/penalties' || pathname.startsWith('/penalties/')) {
    return canViewPenaltiesQueue(permissions);
  }
  if (pathname === '/workload' || pathname.startsWith('/workload/')) {
    return canViewTeamWorkload(permissions);
  }
  if (pathname === '/admin/organization' || pathname.startsWith('/admin/organization/')) {
    return canManageOrganization(permissions);
  }
  if (pathname === '/admin/invitations' || pathname.startsWith('/admin/invitations/')) {
    return canManageInvitations(permissions);
  }
  if (pathname === '/admin/users' || pathname.startsWith('/admin/users/')) {
    return canManageUsers(permissions);
  }
  if (pathname === '/admin/roles' || pathname.startsWith('/admin/roles/')) {
    return canManageRoles(permissions);
  }
  if (pathname === '/admin/categories' || pathname.startsWith('/admin/categories/')) {
    return canManageCategories(permissions);
  }
  if (pathname === '/admin/penalty-policies' || pathname.startsWith('/admin/penalty-policies/')) {
    return canManagePenaltyPolicies(permissions);
  }
  if (pathname === '/admin/import' || pathname.startsWith('/admin/import/')) {
    return canImportData(permissions);
  }
  if (pathname === '/admin/audit' || pathname.startsWith('/admin/audit/')) {
    return canViewAuditLogPermission(permissions);
  }
  if (pathname === '/evaluation' || pathname.startsWith('/evaluation/')) {
    return canViewEvaluation(permissions);
  }
  return true;
}

let bootstrapPromise: Promise<boolean> | null = null;

export function AuthBootstrap({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const bootstrapped = useAuthSession((s) => s.bootstrapped);
  const accessToken = useAuthSession((s) => s.accessToken);
  const user = useAuthSession((s) => s.user);
  const mustChangePasswordState = useAuthSession((s) => s.mustChangePassword);
  const permissions = useAuthSession((s) => s.permissions);

  const mustChangePassword = mustChangePasswordState || Boolean(user?.mustChangePassword);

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
      return;
    }
    if (accessToken && mustChangePassword && !isPasswordChangePath(pathname) && !isPublicPath(pathname)) {
      router.replace('/change-password');
    }
  }, [bootstrapped, accessToken, mustChangePassword, pathname, router]);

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
    if (mustChangePassword && !isPasswordChangePath(pathname)) {
      return (
        <div className="min-h-screen bg-background flex items-center justify-center p-4">
          <LoadingState message="Password change required. Redirecting..." />
        </div>
      );
    }
    if (permissions && !isRouteAllowed(pathname, permissions)) {
      return (
        <AppShell breadcrumb={['403 Forbidden']}>
          <ForbiddenState />
        </AppShell>
      );
    }
  }

  return <>{children}</>;
}
