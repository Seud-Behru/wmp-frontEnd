import type { EffectivePermissionsState } from '@/lib/auth/tokenStore';

const SCOPE_RANK: Record<string, number> = {
  OWN: 0,
  PROJECT: 1,
  TEAM: 2,
  DEPARTMENT: 3,
  DEPT: 3,
  ORGANIZATION: 4,
  ORG: 4,
};

function getScopeRank(scope?: string | null, isFullWildcard = false): number {
  const normalized = (scope ?? '').trim().toUpperCase();
  if (!normalized) {
    return isFullWildcard ? SCOPE_RANK.ORGANIZATION : -1;
  }
  return SCOPE_RANK[normalized] ?? -1;
}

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

export function hasScopedPermission(
  effective: EffectivePermissionsState | null,
  resource: string,
  action: string,
  scope: string
): boolean {
  if (!effective) return false;
  const targetNormalized = scope.trim().toUpperCase();
  const targetRank = SCOPE_RANK[targetNormalized];
  return effective.permissions.some((p) => {
    const resMatch = p.resource === '*' || p.resource === resource;
    const actMatch = p.action === '*' || p.action === action;
    if (!resMatch || !actMatch) return false;
    const isWildcard = p.resource === '*' && p.action === '*';
    const permNormalized = (p.scope ?? '').trim().toUpperCase();
    if (targetRank !== undefined) {
      const permRank = getScopeRank(permNormalized, isWildcard);
      if (permRank >= 0) {
        return permRank >= targetRank;
      }
    }
    return permNormalized === targetNormalized;
  });
}

function normalizeRoleName(role?: string | null): string {
  return (role ?? '').trim().toUpperCase().replace(/[\s-]+/g, '_');
}

export function hasRole(
  effective: EffectivePermissionsState | null,
  ...roleNames: string[]
): boolean {
  if (!effective) return false;
  const targets = new Set(roleNames.map((r) => normalizeRoleName(r)));
  if (effective.role && targets.has(normalizeRoleName(effective.role))) {
    return true;
  }
  return effective.roles.some((r) => r.roleName && targets.has(normalizeRoleName(r.roleName)));
}

export function isOwnerOrAdmin(effective: EffectivePermissionsState | null): boolean {
  if (!effective) return false;
  return (
    hasRole(effective, 'OWNER', 'ADMIN', 'ORG_ADMIN') ||
    hasScopedPermission(effective, '*', '*', 'ORGANIZATION') ||
    hasScopedPermission(effective, 'users', 'update', 'ORGANIZATION')
  );
}

export function hasOwnerAdminRole(effective: EffectivePermissionsState | null): boolean {
  return hasRole(effective, 'OWNER', 'ADMIN', 'ORG_ADMIN');
}

export function isDepartmentHeadScoped(effective: EffectivePermissionsState | null): boolean {
  if (!effective || isOwnerOrAdmin(effective)) return false;
  return (
    hasRole(effective, 'DEPARTMENT_HEAD', 'DEPT_HEAD') ||
    effective.roles.some((r) => {
      const s = (r.scopeType ?? '').trim().toUpperCase();
      return s === 'DEPARTMENT' || s === 'DEPT';
    })
  );
}

export function getPrimaryRoleLabel(effective: EffectivePermissionsState | null): string {
  if (!effective) return 'Member';
  if (effective.role) return effective.role;
  if (effective.roles.length === 0) return 'Member';
  return effective.roles[0]?.roleName ?? 'Member';
}

export function isOrgScopedInviter(effective: EffectivePermissionsState | null): boolean {
  return (
    isOwnerOrAdmin(effective) ||
    hasScopedPermission(effective, 'invitations', 'create', 'ORGANIZATION') ||
    hasScopedPermission(effective, 'invitations', 'read', 'ORGANIZATION')
  );
}

export function canAssignDepartmentHead(effective: EffectivePermissionsState | null): boolean {
  return hasScopedPermission(effective, 'users', 'update', 'ORGANIZATION');
}

export function canAssignTeamLead(
  effective: EffectivePermissionsState | null,
  departmentId?: string,
  departmentHeadId?: string,
  currentUserId?: string
): boolean {
  if (!effective) return false;
  if (hasScopedPermission(effective, 'users', 'update', 'ORGANIZATION')) {
    return true;
  }
  if (!departmentId) return false;
  const isDeptHeadAssignment = effective.roles.some(
    (r) => r.scopeType?.toUpperCase() === 'DEPARTMENT' && r.scopeId === departmentId
  );
  const isExplicitDeptHead = Boolean(currentUserId && departmentHeadId && currentUserId === departmentHeadId);
  return (
    (isDeptHeadAssignment || isExplicitDeptHead) &&
    hasScopedPermission(effective, 'teams', 'update', 'DEPARTMENT')
  );
}

export function canReviewWorkLogs(effective: EffectivePermissionsState | null): boolean {
  return hasScopedPermission(effective, 'work_logs', 'update', 'TEAM');
}

export function canViewReports(effective: EffectivePermissionsState | null): boolean {
  return hasPermission(effective, 'reports', 'read');
}

export function canCreateProject(effective: EffectivePermissionsState | null): boolean {
  return hasOwnerAdminRole(effective);
}

export function canCreateTask(effective: EffectivePermissionsState | null): boolean {
  return hasPermission(effective, 'tasks', 'create');
}

export function canAssignOthers(effective: EffectivePermissionsState | null): boolean {
  if (!canCreateTask(effective)) return false;
  return (
    hasOwnerAdminRole(effective) ||
    hasRole(effective, 'DEPARTMENT_HEAD', 'DEPT_HEAD', 'TEAM_LEAD', 'TEAM_LEADER')
  );
}

export function canCreateEmployees(effective: EffectivePermissionsState | null): boolean {
  return hasOwnerAdminRole(effective);
}

export function canCreateDepartments(effective: EffectivePermissionsState | null): boolean {
  return hasOwnerAdminRole(effective);
}

export function canBulkUpdateTasks(effective: EffectivePermissionsState | null): boolean {
  return hasScopedPermission(effective, 'tasks', 'update', 'TEAM');
}

export function canViewPenaltiesQueue(effective: EffectivePermissionsState | null): boolean {
  return hasScopedPermission(effective, 'evaluations', 'update', 'DEPARTMENT');
}

export function canViewEvaluation(effective: EffectivePermissionsState | null): boolean {
  return (
    hasScopedPermission(effective, 'evaluations', 'read', 'DEPARTMENT') ||
    hasScopedPermission(effective, 'evaluations', 'create', 'TEAM')
  );
}

export function canManagePenaltyPolicies(effective: EffectivePermissionsState | null): boolean {
  return (
    hasPermission(effective, 'penalty_policies', 'read') ||
    hasPermission(effective, 'penalty_policies', 'create') ||
    hasPermission(effective, 'penalty_policies', 'update')
  );
}

export function canManageCategories(effective: EffectivePermissionsState | null): boolean {
  return (
    hasScopedPermission(effective, 'projects', 'create', 'DEPARTMENT') ||
    hasScopedPermission(effective, 'projects', 'update', 'DEPARTMENT')
  );
}

export function canManageWorkPeriods(effective: EffectivePermissionsState | null): boolean {
  return hasScopedPermission(effective, 'work_logs', 'update', 'DEPARTMENT');
}

export function canManageOrganization(effective: EffectivePermissionsState | null): boolean {
  return (
    hasScopedPermission(effective, 'teams', 'create', 'DEPARTMENT') ||
    hasScopedPermission(effective, 'users', 'update', 'ORGANIZATION')
  );
}

export function canManageUsers(effective: EffectivePermissionsState | null): boolean {
  return (
    hasScopedPermission(effective, 'users', 'update', 'DEPARTMENT') ||
    hasScopedPermission(effective, 'users', 'create', 'DEPARTMENT')
  );
}

export function canManageRoles(effective: EffectivePermissionsState | null): boolean {
  return hasPermission(effective, 'roles', 'read');
}

export function canManageInvitations(effective: EffectivePermissionsState | null): boolean {
  return (
    hasPermission(effective, 'invitations', 'read') ||
    hasPermission(effective, 'invitations', 'create')
  );
}

export function canImportData(effective: EffectivePermissionsState | null): boolean {
  return (
    hasPermission(effective, 'imports', 'read') ||
    hasPermission(effective, 'imports', 'create')
  );
}

export function canViewAuditLogPermission(effective: EffectivePermissionsState | null): boolean {
  return hasScopedPermission(effective, 'audit_log', 'read', 'DEPARTMENT');
}

export function canViewTeamWorkload(effective: EffectivePermissionsState | null): boolean {
  return (
    hasPermission(effective, 'users', 'read') &&
    hasScopedPermission(effective, 'reports', 'read', 'TEAM')
  );
}

export function requiresWorkLogApproval(effective: EffectivePermissionsState | null): boolean {
  return (
    Boolean(effective) &&
    hasPermission(effective, 'work_logs', 'create') &&
    !hasPermission(effective, 'tasks', 'create') &&
    !hasPermission(effective, 'reports', 'read')
  );
}

export function canManageTelegram(effective: EffectivePermissionsState | null): boolean {
  return (
    isOwnerOrAdmin(effective) ||
    hasScopedPermission(effective, 'integrations', 'update', 'ORGANIZATION') ||
    hasScopedPermission(effective, 'settings', 'update', 'ORGANIZATION')
  );
}

export function canManageAi(effective: EffectivePermissionsState | null): boolean {
  return (
    isOwnerOrAdmin(effective) ||
    hasScopedPermission(effective, 'ai', 'update', 'ORGANIZATION') ||
    hasScopedPermission(effective, 'settings', 'update', 'ORGANIZATION')
  );
}
