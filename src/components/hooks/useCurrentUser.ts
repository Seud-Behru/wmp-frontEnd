'use client';

import { useWmpStore } from '@/lib/store/wmpStore';
import type { RoleCode, User } from '@/lib/types/wmp';

export function useCurrentUser(): {
  user: User;
  effectiveRole: RoleCode;
  isPreviewing: boolean;
} {
  const users = useWmpStore((s) => s.users);
  const currentUserId = useWmpStore((s) => s.currentUserId);
  const previewRole = useWmpStore((s) => s.previewRole);

  const user = users.find((u) => u.id === currentUserId) ?? users[0];
  const effectiveRole = previewRole ?? user.role;

  return {
    user: { ...user, role: effectiveRole },
    effectiveRole,
    isPreviewing: Boolean(previewRole && previewRole !== user.role),
  };
}
