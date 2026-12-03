'use client';

import {
  Activity,
  Award,
  BarChart2,
  Bell,
  Bot,
  Briefcase,
  Building2,
  Calendar,
  CheckSquare,
  ChevronRight,
  Clock,
  Code2,
  FileText,
  Flag,
  FolderKanban,
  GitBranch,
  Home,
  LayoutDashboard,
  Layers,
  LogOut,
  Menu,
  Plug,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { ContextualAiDrawer } from '@/components/ai/ContextualAiDrawer';
import { useCurrentUser } from '@/components/hooks/useCurrentUser';
import { CommandPaletteModal } from '@/components/search/CommandPaletteModal';
import { AvatarCircle } from '@/components/ui/Badges';
import { useWmpStore } from '@/lib/store/wmpStore';
import type { RoleCode } from '@/lib/types/wmp';
import {
  canViewAuditLog,
  canViewEvaluationGrid,
  canViewPeopleDirectory,
  isAdminRole,
  isLeadOrAbove,
  isManagerOrAbove,
  ROLE_LABELS,
} from '@/lib/utils/permissions';

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string | number;
  visible?: boolean;
}

export function AppShell({
  breadcrumb,
  children,
  aiContext,
}: {
  breadcrumb: string[];
  children: ReactNode;
  aiContext?: { projectId?: string; taskId?: string };
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, effectiveRole, isPreviewing } = useCurrentUser();
  const users = useWmpStore((s) => s.users);
  const tasks = useWmpStore((s) => s.tasks);
  const notifications = useWmpStore((s) => s.notifications);
  const featureFlags = useWmpStore((s) => s.featureFlags);
  const signInAs = useWmpStore((s) => s.signInAs);
  const signOut = useWmpStore((s) => s.signOut);
  const setPreviewRole = useWmpStore((s) => s.setPreviewRole);
  const setCommandPaletteOpen = useWmpStore((s) => s.setCommandPaletteOpen);
  const setAiDrawerOpen = useWmpStore((s) => s.setAiDrawerOpen);
  const markAllNotificationsRead = useWmpStore((s) => s.markAllNotificationsRead);

  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);

  const myTaskCount = tasks.filter(
    (t) =>
      !t.archived &&
      t.statusCategory !== 'DONE' &&
      t.assignees.some((a) => a.userId === user.id && a.status !== 'WITHDRAWN')
  ).length;

  const unreadNotifs = notifications.filter((n) => !n.read);
  const showAi = featureFlags.aiAssistantEnabled && !user.aiOptOut && effectiveRole !== 'GUEST';

  const mainNav: NavItem[] = [
    { href: '/', label: 'My Dashboard', icon: LayoutDashboard },
    { href: '/my-tasks', label: 'My Tasks', icon: CheckSquare, badge: myTaskCount },
    { href: '/my-work', label: 'My Work', icon: Clock },
    { href: '/projects', label: 'Projects', icon: FolderKanban },
    { href: '/programs', label: 'Programs', icon: Layers, visible: effectiveRole !== 'GUEST' },
    { href: '/portfolios', label: 'Portfolios', icon: Briefcase, visible: effectiveRole !== 'GUEST' },
    { href: '/milestones', label: 'Milestones', icon: Flag, visible: effectiveRole !== 'GUEST' },
    { href: '/teams', label: 'Teams', icon: Users, visible: canViewPeopleDirectory(effectiveRole) },
    { href: '/work-logs', label: 'Work Logs', icon: Calendar },
    { href: '/workload', label: 'Team Workload', icon: Activity, visible: isLeadOrAbove(effectiveRole) },
    { href: '/reports', label: 'Reports & KPIs', icon: BarChart2, visible: effectiveRole !== 'GUEST' },
  ];

  const opsNav: NavItem[] = [
    { href: '/evaluation', label: 'Evaluation & Scoring', icon: Award, visible: canViewEvaluationGrid(effectiveRole) || effectiveRole === 'VIEWER' },
    { href: '/approvals', label: 'Approvals', icon: ShieldCheck, visible: isLeadOrAbove(effectiveRole) },
    { href: '/workflows', label: 'Workflows & Rules', icon: GitBranch, visible: isManagerOrAbove(effectiveRole) },
    { href: '/docs', label: 'Docs & Wiki', icon: FileText },
    { href: '/telegram', label: 'Telegram Bot', icon: Bot, visible: featureFlags.telegramBotEnabled && effectiveRole !== 'GUEST' && effectiveRole !== 'VIEWER' },
    { href: '/ai', label: 'AI Assistant', icon: Sparkles, visible: showAi },
  ];

  const adminNav: NavItem[] = [
    { href: '/admin/organization', label: 'Organization', icon: Building2, visible: isAdminRole(effectiveRole) },
    { href: '/admin/users', label: 'Users', icon: Users, visible: isManagerOrAbove(effectiveRole) },
    { href: '/admin/roles', label: 'Roles & Permissions', icon: Shield, visible: isAdminRole(effectiveRole) },
    { href: '/admin/import', label: 'Data Import', icon: Upload, visible: isAdminRole(effectiveRole) },
    { href: '/admin/audit', label: 'Audit Log', icon: ShieldAlert, visible: canViewAuditLog(effectiveRole) },
    { href: '/admin/integrations', label: 'Integrations & Health', icon: Plug, visible: isAdminRole(effectiveRole) },
    { href: '/admin/settings', label: 'System Settings', icon: Settings, visible: isAdminRole(effectiveRole) },
    { href: '/developer', label: 'API & Developer', icon: Code2, visible: isAdminRole(effectiveRole) },
  ];

  const renderNavLinks = (items: NavItem[]) =>
    items
      .filter((i) => i.visible !== false)
      .map((item) => {
        const Icon = item.icon;
        const active = item.href === '/' ? pathname === '/' : pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setMobileOpen(false)}
            aria-current={active ? 'page' : undefined}
            className={`flex items-center justify-between px-2.5 py-2 rounded font-label text-label-lg transition-colors duration-state-change ${
              active
                ? 'bg-primary-tint text-on-primary-tint'
                : 'text-text-secondary hover:bg-surface-subtle hover:text-on-surface'
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </span>
            {item.badge !== undefined && (
              <span className="font-label text-label-sm text-text-muted tabular-nums">{item.badge}</span>
            )}
          </Link>
        );
      });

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

        {opsNav.some((i) => i.visible !== false) && (
          <div className="px-gutter-sm pt-3 mt-1 border-t border-border">
            <div className="px-2.5 pb-1">
              <span className="font-label text-label-sm text-text-muted uppercase tracking-wider">
                Operations &amp; AI
              </span>
            </div>
            <nav aria-label="Operations navigation" className="flex flex-col gap-0.5">
              {renderNavLinks(opsNav)}
            </nav>
          </div>
        )}

        {adminNav.some((i) => i.visible !== false) && (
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

      {/* User Footer */}
      <div className="p-gutter-sm border-t border-border flex items-center justify-between gap-2 shrink-0 bg-surface">
        <Link href="/profile" className="flex items-center gap-2.5 min-w-0 hover:opacity-90">
          <AvatarCircle initials={user.initials} highlight />
          <div className="flex flex-col min-w-0">
            <span className="font-label text-label-md text-on-surface truncate">{user.fullName}</span>
            <span className="font-label text-label-sm text-text-muted truncate">
              {ROLE_LABELS[effectiveRole]}
              {isPreviewing ? ' (Preview)' : ''}
            </span>
          </div>
        </Link>
        <div className="flex items-center gap-1 shrink-0">
          <Link
            href="/security"
            aria-label="Account security"
            className="p-1.5 rounded text-text-muted hover:bg-surface-subtle hover:text-on-surface"
          >
            <Settings className="w-4 h-4" />
          </Link>
          <button
            type="button"
            onClick={() => {
              signOut();
              router.push('/login');
            }}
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
      {/* Desktop Fixed Sidebar (250px) */}
      <aside className="hidden md:flex w-[250px] shrink-0 bg-surface border-r border-border h-screen sticky top-0 flex-col">
        {sidebarContent}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden bg-on-background/30 flex" onClick={() => setMobileOpen(false)}>
          <aside className="w-[270px] bg-surface h-full border-r border-border" onClick={(e) => e.stopPropagation()}>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col pb-16 md:pb-0">
        {/* Sticky 56px Top Header */}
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
            {/* Global Search Trigger */}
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
            <button
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
              aria-label="Search"
              className="sm:hidden w-8 h-8 rounded flex items-center justify-center text-text-secondary hover:bg-surface-subtle"
            >
              <Search className="w-4 h-4" />
            </button>

            {/* Persona / Role Preview Switcher (FR-RBAC-09) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setRoleMenuOpen(!roleMenuOpen)}
                className={`h-8 px-2.5 rounded border font-label text-label-sm inline-flex items-center gap-1.5 ${
                  isPreviewing
                    ? 'border-warning bg-warning-tint text-on-warning-tint'
                    : 'border-border bg-surface hover:bg-surface-subtle text-text-secondary'
                }`}
                title="Switch active persona or preview role (FR-RBAC-09)"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-primary" />
                <span className="hidden lg:inline">{ROLE_LABELS[effectiveRole]}</span>
              </button>
              {roleMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-64 bg-surface border border-border rounded-md shadow-lg p-2 z-40">
                  <div className="px-2 py-1 text-label-sm text-text-muted uppercase tracking-wider">
                    Switch Persona (RBAC Demo)
                  </div>
                  <div className="flex flex-col gap-0.5 max-h-48 overflow-y-auto">
                    {users
                      .filter((u) => ['u-abebe', 'u-teferi', 'u-sara', 'u-samuel', 'u-dawit', 'u-guest', 'u-viewer'].includes(u.id))
                      .map((u) => (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => {
                            signInAs(u.id);
                            setRoleMenuOpen(false);
                          }}
                          className={`w-full text-left px-2 py-1.5 rounded text-body-sm flex items-center justify-between ${
                            user.id === u.id && !isPreviewing
                              ? 'bg-primary-tint text-on-primary-tint font-medium'
                              : 'hover:bg-surface-subtle text-on-surface'
                          }`}
                        >
                          <span className="truncate">{u.fullName}</span>
                          <span className="font-label text-label-sm text-text-secondary">{ROLE_LABELS[u.role]}</span>
                        </button>
                      ))}
                  </div>
                  <div className="mt-2 pt-2 border-t border-border">
                    <div className="px-2 pb-1 text-label-sm text-text-muted">Preview Role (FR-RBAC-09)</div>
                    <select
                      aria-label="Preview as role"
                      value={effectiveRole}
                      onChange={(e) => {
                        setPreviewRole(e.target.value as RoleCode);
                        setRoleMenuOpen(false);
                      }}
                      className="w-full h-8 px-2 rounded border border-border-strong bg-surface text-label-sm"
                    >
                      {(['OWNER', 'ADMIN', 'MANAGER', 'TEAM_LEAD', 'MEMBER', 'GUEST', 'VIEWER'] as RoleCode[]).map(
                        (r) => (
                          <option key={r} value={r}>
                            {ROLE_LABELS[r]}
                          </option>
                        )
                      )}
                    </select>
                  </div>
                </div>
              )}
            </div>

            {/* Contextual AI Drawer Button (hidden when disabled/opted-out per AT-21) */}
            {showAi && (
              <button
                type="button"
                onClick={() => setAiDrawerOpen(true, aiContext ?? null)}
                className="h-8 px-2.5 rounded border border-border bg-surface hover:bg-primary-tint hover:text-on-primary-tint text-text-secondary font-label text-label-sm inline-flex items-center gap-1.5"
                title="Open AI Assistant"
              >
                <Sparkles className="w-3.5 h-3.5 text-primary" />
                <span className="hidden lg:inline">Ask AI</span>
              </button>
            )}

            {/* Notifications Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen(!notifOpen)}
                aria-label={`Notifications (${unreadNotifs.length} unread)`}
                className="relative w-8 h-8 rounded flex items-center justify-center text-text-secondary hover:bg-surface-subtle hover:text-on-surface"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifs.length > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-danger" />
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-surface border border-border rounded-md p-gutter-md z-40 shadow-lg">
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-border">
                    <span className="font-title text-title-sm text-on-surface">Notifications</span>
                    <button
                      type="button"
                      onClick={() => markAllNotificationsRead()}
                      className="font-label text-label-sm text-primary hover:underline"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="flex flex-col gap-2 max-h-64 overflow-y-auto">
                    {notifications.slice(0, 5).map((n) => (
                      <Link
                        key={n.id}
                        href={n.taskId ? `/tasks/${n.taskId}` : '/notifications'}
                        onClick={() => setNotifOpen(false)}
                        className={`p-2 rounded text-body-sm hover:bg-surface-subtle ${
                          n.read ? 'text-text-secondary' : 'bg-primary-tint/30 text-on-surface'
                        }`}
                      >
                        <div className="font-label text-label-md">{n.title}</div>
                        <div className="text-label-sm text-text-secondary line-clamp-2">{n.body}</div>
                      </Link>
                    ))}
                  </div>
                  <Link
                    href="/notifications"
                    onClick={() => setNotifOpen(false)}
                    className="block text-center mt-2 pt-2 border-t border-border font-label text-label-md text-primary hover:underline"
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

        {/* Preview Role Banner */}
        {isPreviewing && (
          <div className="bg-warning-tint border-b border-warning px-4 py-1.5 flex items-center justify-between text-on-warning-tint font-label text-label-sm">
            <span>
              Role Preview Active (FR-RBAC-09): Viewing WMP with <strong>{ROLE_LABELS[effectiveRole]}</strong> permissions.
            </span>
            <button type="button" onClick={() => setPreviewRole(null)} className="underline font-medium">
              Exit preview
            </button>
          </div>
        )}

        <main className="flex-1 p-gutter-md lg:p-gutter-lg max-w-[1280px] w-full mx-auto flex flex-col gap-gutter-lg">
          {children}
        </main>
      </div>

      {/* Persistent 64px Mobile Bottom Navigation Bar */}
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
      <ContextualAiDrawer />
    </div>
  );
}
