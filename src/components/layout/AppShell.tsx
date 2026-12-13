'use client';

import {
  Activity,
  BarChart2,
  Bell,
  Building2,
  Calendar,
  CheckSquare,
  ChevronRight,
  Clock,
  Flag,
  FolderKanban,
  FolderTree,
  Home,
  LayoutDashboard,
  Layers,
  LogOut,
  Menu,
  Scale,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  SlidersHorizontal,
  Upload,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { useCurrentUser } from '@/components/hooks/useCurrentUser';
import { CommandPaletteModal } from '@/components/search/CommandPaletteModal';
import { AvatarCircle } from '@/components/ui/Badges';
import { authApi } from '@/lib/api/auth';
import { notificationsApi, resolveNotificationHref } from '@/lib/api/notifications';
import { queryKeys } from '@/lib/api/queryKeys';
import { hasAnyRole, hasPermission } from '@/lib/auth/permissions';
import { useAuthSession } from '@/lib/auth/tokenStore';
import { useWmpStore } from '@/lib/store/wmpStore';

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  visible?: boolean;
}

export function AppShell({
  breadcrumb,
  children,
}: {
  breadcrumb: string[];
  children: ReactNode;
  aiContext?: { projectId?: string; taskId?: string };
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, roleLabel } = useCurrentUser();
  const queryClient = useQueryClient();
  const authUser = useAuthSession((s) => s.user);
  const permissions = useAuthSession((s) => s.permissions);
  const setCommandPaletteOpen = useWmpStore((s) => s.setCommandPaletteOpen);

  const notificationsQuery = useQuery({
    queryKey: queryKeys.notifications({ page: 1, pageSize: 5 }),
    queryFn: () => notificationsApi.list({ page: 1, pageSize: 5 }),
    enabled: Boolean(authUser),
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => notificationsApi.markRead(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['me', 'notifications'] });
    },
  });

  const notifications = notificationsQuery.data?.items ?? [];
  const unreadCount = notificationsQuery.data?.unreadCount ?? 0;

  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const canReadPeople = hasPermission(permissions, 'users', 'read');
  const canReadOrg =
    hasPermission(permissions, 'org', 'read') ||
    hasPermission(permissions, 'organization', 'read') ||
    hasPermission(permissions, 'departments', 'read') ||
    hasPermission(permissions, 'teams', 'read') ||
    hasPermission(permissions, 'groups', 'read') ||
    hasPermission(permissions, 'programs', 'read') ||
    hasAnyRole(permissions, ['OWNER', 'ADMIN']);
  const canReadAudit = hasPermission(permissions, 'audit', 'read');
  const canManageRoles = hasPermission(permissions, 'roles', 'read');
  const canImport = hasPermission(permissions, 'imports', 'create') || hasPermission(permissions, 'imports', 'read');
  const canReadReports = hasPermission(permissions, 'reports', 'read') || hasPermission(permissions, 'dashboards', 'read');
  const canReadPenalties =
    hasPermission(permissions, 'penalties', 'read') ||
    hasAnyRole(permissions, ['OWNER', 'ADMIN', 'MANAGER', 'TEAM_LEAD']);
  const canManagePenaltyPolicies =
    hasPermission(permissions, 'penalty_policies', 'read') ||
    hasPermission(permissions, 'penalty_policies', 'create') ||
    hasPermission(permissions, 'penalties', 'manage') ||
    hasAnyRole(permissions, ['OWNER', 'ADMIN']);
  const canManageCategories =
    hasPermission(permissions, 'projects', 'create') ||
    hasPermission(permissions, 'projects', 'update') ||
    hasPermission(permissions, 'project_categories', 'create') ||
    hasPermission(permissions, 'project_categories', 'update') ||
    hasAnyRole(permissions, ['OWNER', 'ADMIN', 'MANAGER']);

  const mainNav: NavItem[] = [
    { href: '/', label: 'My Dashboard', icon: LayoutDashboard },
    { href: '/my-tasks', label: 'My Tasks', icon: CheckSquare },
    { href: '/my-work', label: 'My Work', icon: Clock },
    { href: '/my-penalties', label: 'My Penalties', icon: Scale },
    { href: '/projects', label: 'Projects', icon: FolderKanban },
    { href: '/programs', label: 'Programs', icon: Layers, visible: canReadOrg || !permissions },
    { href: '/milestones', label: 'Milestones', icon: Flag },
    { href: '/teams', label: 'Teams', icon: Users, visible: canReadPeople || !permissions },
    { href: '/work-logs', label: 'Work Logs', icon: Calendar },
    { href: '/workload', label: 'Team Workload', icon: Activity, visible: canReadPeople || !permissions },
    { href: '/penalties', label: 'Penalties Review', icon: ShieldAlert, visible: canReadPenalties },
    { href: '/reports', label: 'Reports & KPIs', icon: BarChart2, visible: canReadReports || !permissions },
  ];

  const adminNav: NavItem[] = [
    { href: '/admin/organization', label: 'Organization', icon: Building2, visible: canReadOrg },
    { href: '/admin/users', label: 'Users', icon: Users, visible: canReadPeople },
    { href: '/admin/roles', label: 'Roles & Permissions', icon: Shield, visible: canManageRoles },
    { href: '/admin/categories', label: 'Project Categories', icon: FolderTree, visible: canManageCategories },
    { href: '/admin/penalty-policies', label: 'Penalty Policies', icon: SlidersHorizontal, visible: canManagePenaltyPolicies },
    { href: '/admin/import', label: 'Data Import', icon: Upload, visible: canImport },
    { href: '/admin/audit', label: 'Audit Log', icon: ShieldAlert, visible: canReadAudit },
  ];

  const renderNavLinks = (items: NavItem[]) =>
    items
      .filter((i) => i.visible !== false)
      .map((item) => {
        const Icon = item.icon;
        const active =
          item.href === '/'
            ? pathname === '/'
            : pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setMobileOpen(false)}
            aria-current={active ? 'page' : undefined}
            className={`flex items-center gap-2.5 px-2.5 py-2 rounded font-label text-label-lg transition-colors duration-state-change ${
              active
                ? 'bg-primary-tint text-on-primary-tint'
                : 'text-text-secondary hover:bg-surface-subtle hover:text-on-surface'
            }`}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span className="truncate">{item.label}</span>
          </Link>
        );
      });

  const handleLogout = async () => {
    await authApi.logout();
    router.replace('/login');
  };

  const sidebarContent = (
    <div className="flex flex-col h-full justify-between">
      <div className="overflow-y-auto">
        <div className="h-14 px-gutter-md border-b border-border flex items-center justify-between shrink-0">
          <Link href="/" className="flex items-center gap-gutter-sm">
            <div className="w-7 h-7 rounded bg-primary flex items-center justify-center text-on-primary">
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="3" y="3" width="7" height="7" rx="1" />
                <rect x="14" y="3" width="7" height="7" rx="1" />
                <rect x="3" y="14" width="7" height="7" rx="1" />
                <path d="M14 17.5h7" />
              </svg>
            </div>
            <div className="flex flex-col">
              <span className="font-title text-title-sm text-on-surface leading-tight">WMP</span>
              <span className="font-label text-label-sm text-text-muted leading-tight">Simbatech Trading</span>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
            className="md:hidden p-1 rounded text-text-muted hover:bg-surface-subtle"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav aria-label="Main navigation" className="p-gutter-sm flex flex-col gap-0.5">
          {renderNavLinks(mainNav)}
        </nav>

        {adminNav.some((i) => i.visible) && (
          <div className="px-gutter-sm pt-3 mt-2 border-t border-border">
            <div className="px-2.5 pb-1">
              <span className="font-label text-label-sm text-text-muted uppercase tracking-wider">
                Administration
              </span>
            </div>
            <nav aria-label="Administration navigation" className="flex flex-col gap-0.5">
              {renderNavLinks(adminNav)}
            </nav>
          </div>
        )}
      </div>

      <div className="p-gutter-sm border-t border-border flex items-center justify-between gap-2 shrink-0 bg-surface">
        <Link href="/profile" className="flex items-center gap-2.5 min-w-0 hover:opacity-90">
          <AvatarCircle initials={user.initials} highlight />
          <div className="flex flex-col min-w-0">
            <span className="font-label text-label-md text-on-surface truncate">{user.fullName}</span>
            <span className="font-label text-label-sm text-text-muted truncate">{roleLabel}</span>
          </div>
        </Link>
        <div className="flex items-center gap-1 shrink-0">
          <Link
            href="/profile"
            aria-label="Profile settings"
            className="p-1.5 rounded text-text-muted hover:bg-surface-subtle hover:text-on-surface"
          >
            <Settings className="w-4 h-4" />
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Sign out"
            className="p-1.5 rounded text-text-muted hover:bg-surface-subtle hover:text-danger"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-background text-on-background">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-3 focus:py-2 focus:rounded focus:bg-primary focus:text-on-primary focus:font-label focus:text-label-md"
      >
        Skip to main content
      </a>
      <aside className="hidden md:flex w-[250px] shrink-0 bg-surface border-r border-border h-screen sticky top-0 flex-col">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden bg-on-background/30 flex" onClick={() => setMobileOpen(false)}>
          <aside className="w-[270px] bg-surface h-full border-r border-border" onClick={(e) => e.stopPropagation()}>
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col pb-16 md:pb-0">
        <header className="h-14 bg-surface border-b border-border px-gutter-md lg:px-gutter-lg flex items-center justify-between gap-3 sticky top-0 z-20">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="md:hidden p-1.5 rounded border border-border-strong text-on-surface shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 min-w-0">
              <span className="hidden sm:inline font-body text-body-sm text-text-muted">Simbatech</span>
              {breadcrumb.map((crumb, idx) => (
                <span key={crumb + idx} className="flex items-center gap-1.5 min-w-0">
                  <ChevronRight className="hidden sm:inline w-3.5 h-3.5 text-text-muted shrink-0" />
                  <span
                    className={`truncate ${
                      idx === breadcrumb.length - 1
                        ? 'font-label text-label-md text-on-surface'
                        : 'font-body text-body-sm text-text-secondary hidden sm:inline'
                    }`}
                  >
                    {crumb}
                  </span>
                </span>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
              className="hidden sm:inline-flex items-center justify-between gap-4 h-8 w-56 px-2.5 rounded border border-border bg-surface-subtle text-text-muted hover:text-on-surface hover:border-border-strong font-body text-body-sm"
            >
              <span className="flex items-center gap-2 truncate">
                <Search className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Search tasks, projects...</span>
              </span>
              <kbd className="font-mono text-mono-sm text-text-secondary">⌘K</kbd>
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen(!notifOpen)}
                aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
                aria-expanded={notifOpen}
                className="relative w-8 h-8 rounded flex items-center justify-center text-text-secondary hover:bg-surface-subtle hover:text-on-surface"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-danger text-on-danger font-mono text-[10px] leading-4 text-center">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-surface border border-border rounded-md p-gutter-md z-40 shadow-lg flex flex-col gap-2">
                  <div className="font-title text-title-sm text-on-surface pb-2 border-b border-border flex items-center justify-between">
                    <span>Notifications</span>
                    <span className="font-mono text-label-sm text-text-secondary">
                      {unreadCount} unread
                    </span>
                  </div>
                  {notifications.length === 0 ? (
                    <p className="font-body text-body-sm text-text-secondary py-2">
                      You are caught up.
                    </p>
                  ) : (
                    <div className="flex flex-col divide-y divide-border max-h-64 overflow-y-auto">
                      {notifications.map((n) => {
                        const targetHref = resolveNotificationHref(n);
                        return (
                          <div
                            key={n.id}
                            className={`py-2 flex flex-col gap-1 ${n.readAt ? '' : 'bg-primary-tint/15 px-1.5 rounded'}`}
                          >
                            <div className="font-label text-label-sm text-on-surface truncate">
                              {n.title}
                            </div>
                            <p className="font-body text-body-sm text-text-secondary line-clamp-2">
                              {n.body}
                            </p>
                            <div className="flex items-center justify-between gap-2">
                              {targetHref ? (
                                <Link
                                  href={targetHref}
                                  onClick={() => setNotifOpen(false)}
                                  className="font-label text-label-sm text-primary hover:underline"
                                >
                                  Open
                                </Link>
                              ) : (
                                <span />
                              )}
                              {!n.readAt && n.id && (
                                <button
                                  type="button"
                                  onClick={() => markReadMutation.mutate(n.id!)}
                                  className="font-label text-label-sm text-text-secondary hover:text-on-surface"
                                >
                                  Mark read
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  <Link
                    href="/notifications"
                    onClick={() => setNotifOpen(false)}
                    className="pt-2 border-t border-border block text-center font-label text-label-md text-primary hover:underline"
                  >
                    Open Notification Center
                  </Link>
                </div>
              )}
            </div>

            <Link href="/profile" aria-label="My profile">
              <AvatarCircle initials={user.initials} highlight />
            </Link>
          </div>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 p-gutter-md lg:p-gutter-lg max-w-[1280px] w-full mx-auto flex flex-col gap-gutter-lg focus:outline-none"
        >
          {children}
        </main>
      </div>

      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 h-16 bg-surface border-t border-border z-30 grid grid-cols-4"
      >
        {[
          { href: '/', label: 'Home', icon: Home },
          { href: '/my-tasks', label: 'Tasks', icon: CheckSquare },
          { href: '/projects', label: 'Projects', icon: FolderKanban },
          { href: '/profile', label: 'Profile', icon: UserIcon },
        ].map((item) => {
          const Icon = item.icon;
          const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center gap-1 font-label text-label-sm ${
                active ? 'text-primary' : 'text-text-secondary'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <CommandPaletteModal />
    </div>
  );
}
