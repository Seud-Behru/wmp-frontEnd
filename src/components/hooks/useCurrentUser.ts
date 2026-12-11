'use client';

import { getPrimaryRoleLabel } from '@/lib/auth/permissions';
import { useAuthSession } from '@/lib/auth/tokenStore';
import { useWmpStore } from '@/lib/store/wmpStore';
import type { RoleCode, User } from '@/lib/types/wmp';

function toInitials(fullName?: string | null): string {
  const parts = (fullName ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function useCurrentUser(): {
  user: User;
  effectiveRole: RoleCode;
  roleLabel: string;
  isPreviewing: boolean;
} {
  const authUser = useAuthSession((s) => s.user);
  const permissions = useAuthSession((s) => s.permissions);
  const users = useWmpStore((s) => s.users);
  const currentUserId = useWmpStore((s) => s.currentUserId);
  const previewRole = useWmpStore((s) => s.previewRole);

  const fallbackUser = users.find((u) => u.id === currentUserId) ?? users[0];

  if (authUser) {
    const primaryRole = getPrimaryRoleLabel(permissions).toUpperCase();
    const mappedRole: RoleCode = (
      ['OWNER', 'ADMIN', 'MANAGER', 'TEAM_LEAD', 'MEMBER', 'GUEST', 'VIEWER'].includes(primaryRole)
        ? primaryRole
        : 'MEMBER'
    ) as RoleCode;

    return {
      user: {
        ...fallbackUser,
        id: authUser.id,
        orgId: authUser.orgId,
        email: authUser.email,
        fullName: authUser.fullName,
        initials: toInitials(authUser.fullName),
        role: mappedRole,
      },
      effectiveRole: mappedRole,
      roleLabel: getPrimaryRoleLabel(permissions),
      isPreviewing: false,
    };
  }

  const effectiveRole = previewRole ?? fallbackUser.role;
  return {
    user: { ...fallbackUser, role: effectiveRole },
    effectiveRole,
    roleLabel: effectiveRole,
    isPreviewing: Boolean(previewRole && previewRole !== fallbackUser.role),
  };
}
