import type { EffectivePermissionsState } from '@/lib/auth/tokenStore';

export function hasPermission(
  effective: EffectivePermissionsState | null,
  resource: string,
  action?: string
): boolean {
  if (!effective) return false;
  return effective.permissions.some((p) => {
    const resMatch = p.resource === '*' || p.resource === resource;
    if (!resMatch) return false;
    if (!action) return true;
    return p.action === '*' || p.action === action;
  });
}

export function hasAnyRole(
  effective: EffectivePermissionsState | null,
  roleNames: string[]
): boolean {
  if (!effective) return false;
  const target = new Set(roleNames.map((r) => r.toUpperCase()));
  return effective.roles.some((r) => r.roleName && target.has(r.roleName.toUpperCase()));
}

export function getPrimaryRoleLabel(effective: EffectivePermissionsState | null): string {
  if (!effective || effective.roles.length === 0) return 'Member';
  return effective.roles[0]?.roleName ?? 'Member';
}
