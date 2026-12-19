import { describe, expect, it } from 'vitest';
import {
  canAssignDepartmentHead,
  canAssignOthers,
  canAssignTeamLead,
  canBulkUpdateTasks,
  canCreateDepartments,
  canCreateEmployees,
  canCreateProject,
  canCreateTask,
  canImportData,
  canManageCategories,
  canManageInvitations,
  canManageOrganization,
  canManagePenaltyPolicies,
  canManageRoles,
  canManageUsers,
  canManageWorkPeriods,
  canReviewWorkLogs,
  canViewAuditLogPermission,
  canViewPenaltiesQueue,
  canViewReports,
  canViewTeamWorkload,
  getPrimaryRoleLabel,
  hasPermission,
  hasScopedPermission,
  isOrgScopedInviter,
  requiresWorkLogApproval,
} from '@/lib/auth/permissions';
import type { EffectivePermissionsState } from '@/lib/auth/tokenStore';

describe('Permissions helper functions and scope hierarchy', () => {
  const adminState: EffectivePermissionsState = {
    userId: 'u-admin',
    orgId: 'org-1',
    role: 'Org Admin',
    roles: [{ roleName: 'ORG_ADMIN', scopeType: 'ORGANIZATION' }],
    permissions: [{ resource: '*', action: '*' }],
  };

  const teamLeadState: EffectivePermissionsState = {
    userId: 'u-lead',
    orgId: 'org-1',
    role: 'Team Lead',
    roles: [{ roleName: 'TEAM_LEAD', scopeType: 'TEAM', scopeId: 'team-backend' }],
    permissions: [
      { resource: 'tasks', action: 'create', scope: 'TEAM' },
      { resource: 'tasks', action: 'update', scope: 'TEAM' },
      { resource: 'tasks', action: 'read', scope: 'TEAM' },
      { resource: 'work_logs', action: 'create', scope: 'OWN' },
      { resource: 'work_logs', action: 'read', scope: 'TEAM' },
      { resource: 'work_logs', action: 'update', scope: 'TEAM' },
      { resource: 'reports', action: 'read', scope: 'TEAM' },
      { resource: 'users', action: 'read', scope: 'TEAM' },
    ],
  };

  const internState: EffectivePermissionsState = {
    userId: 'u-intern',
    orgId: 'org-1',
    role: 'Intern',
    roles: [{ roleName: 'INTERN', scopeType: 'TEAM', scopeId: 'team-backend' }],
    permissions: [
      { resource: 'tasks', action: 'read', scope: 'PROJECT' },
      { resource: 'work_logs', action: 'create', scope: 'OWN' },
      { resource: 'work_logs', action: 'read', scope: 'OWN' },
    ],
  };

  const memberWithTaskCreateState: EffectivePermissionsState = {
    userId: 'u-member',
    orgId: 'org-1',
    role: 'Member',
    roles: [{ roleName: 'MEMBER', scopeType: 'PROJECT', scopeId: 'project-1' }],
    permissions: [
      { resource: 'tasks', action: 'create', scope: 'PROJECT' },
      { resource: 'tasks', action: 'read', scope: 'PROJECT' },
    ],
  };

  const departmentHeadState: EffectivePermissionsState = {
    userId: 'u-dept-head',
    orgId: 'org-1',
    role: 'Department Head',
    roles: [{ roleName: 'DEPARTMENT_HEAD', scopeType: 'DEPARTMENT', scopeId: 'dept-1' }],
    permissions: [{ resource: 'tasks', action: 'create', scope: 'DEPARTMENT' }],
  };

  describe('hasPermission', () => {
    it('returns false when permissions state is null', () => {
      expect(hasPermission(null, 'projects', 'read')).toBe(false);
    });

    it('matches exact resource and action', () => {
      expect(hasPermission(teamLeadState, 'tasks', 'create')).toBe(true);
      expect(hasPermission(teamLeadState, 'projects', 'create')).toBe(false);
    });

    it('matches resource wildcards and action wildcards', () => {
      expect(hasPermission(adminState, 'anything', 'any_action')).toBe(true);
      expect(hasPermission(adminState, 'tasks')).toBe(true);
    });

    it('matches resource existence when action is omitted', () => {
      expect(hasPermission(teamLeadState, 'tasks')).toBe(true);
      expect(hasPermission(teamLeadState, 'non_existent_resource')).toBe(false);
    });
  });

  describe('hasScopedPermission and Scope Hierarchy', () => {
    it('returns false when state is null', () => {
      expect(hasScopedPermission(null, 'tasks', 'update', 'TEAM')).toBe(false);
    });

    it('enforces hierarchy: ORGANIZATION satisfies all child scopes', () => {
      const orgState: EffectivePermissionsState = {
        userId: 'u-1',
        orgId: 'org-1',
        roles: [],
        permissions: [{ resource: 'tasks', action: 'update', scope: 'ORGANIZATION' }],
      };

      expect(hasScopedPermission(orgState, 'tasks', 'update', 'ORGANIZATION')).toBe(true);
      expect(hasScopedPermission(orgState, 'tasks', 'update', 'DEPARTMENT')).toBe(true);
      expect(hasScopedPermission(orgState, 'tasks', 'update', 'DEPT')).toBe(true);
      expect(hasScopedPermission(orgState, 'tasks', 'update', 'TEAM')).toBe(true);
      expect(hasScopedPermission(orgState, 'tasks', 'update', 'PROJECT')).toBe(true);
      expect(hasScopedPermission(orgState, 'tasks', 'update', 'OWN')).toBe(true);
    });

    it('enforces hierarchy: DEPARTMENT satisfies TEAM, PROJECT, OWN but not ORGANIZATION', () => {
      const deptState: EffectivePermissionsState = {
        userId: 'u-dept',
        orgId: 'org-1',
        roles: [],
        permissions: [{ resource: 'users', action: 'update', scope: 'DEPARTMENT' }],
      };

      expect(hasScopedPermission(deptState, 'users', 'update', 'ORGANIZATION')).toBe(false);
      expect(hasScopedPermission(deptState, 'users', 'update', 'DEPARTMENT')).toBe(true);
      expect(hasScopedPermission(deptState, 'users', 'update', 'TEAM')).toBe(true);
      expect(hasScopedPermission(deptState, 'users', 'update', 'PROJECT')).toBe(true);
      expect(hasScopedPermission(deptState, 'users', 'update', 'OWN')).toBe(true);
    });

    it('enforces hierarchy: TEAM satisfies PROJECT and OWN, but not DEPARTMENT or ORGANIZATION', () => {
      expect(hasScopedPermission(teamLeadState, 'tasks', 'update', 'ORGANIZATION')).toBe(false);
      expect(hasScopedPermission(teamLeadState, 'tasks', 'update', 'DEPARTMENT')).toBe(false);
      expect(hasScopedPermission(teamLeadState, 'tasks', 'update', 'TEAM')).toBe(true);
      expect(hasScopedPermission(teamLeadState, 'tasks', 'update', 'PROJECT')).toBe(true);
      expect(hasScopedPermission(teamLeadState, 'tasks', 'update', 'OWN')).toBe(true);
    });

    it('enforces hierarchy: OWN only satisfies OWN', () => {
      expect(hasScopedPermission(internState, 'work_logs', 'create', 'OWN')).toBe(true);
      expect(hasScopedPermission(internState, 'work_logs', 'create', 'TEAM')).toBe(false);
      expect(hasScopedPermission(internState, 'work_logs', 'create', 'DEPARTMENT')).toBe(false);
      expect(hasScopedPermission(internState, 'work_logs', 'create', 'ORGANIZATION')).toBe(false);
    });

    it('unscoped full wildcard resource=* action=* defaults to ORGANIZATION scope', () => {
      expect(hasScopedPermission(adminState, 'tasks', 'create', 'ORGANIZATION')).toBe(true);
      expect(hasScopedPermission(adminState, 'users', 'update', 'DEPARTMENT')).toBe(true);
      expect(hasScopedPermission(adminState, 'evaluations', 'read', 'OWN')).toBe(true);
    });
  });

  describe('getPrimaryRoleLabel', () => {
    it('handles null, direct role string, role array, and empty state', () => {
      expect(getPrimaryRoleLabel(null)).toBe('Member');
      expect(getPrimaryRoleLabel(adminState)).toBe('Org Admin');
      expect(getPrimaryRoleLabel({ ...adminState, role: undefined })).toBe('ORG_ADMIN');
      expect(getPrimaryRoleLabel({ userId: 'u-x', orgId: 'org-1', roles: [], permissions: [] })).toBe('Member');
    });
  });

  describe('Leadership assignment helpers', () => {
    it('canAssignDepartmentHead requires org-scoped users:update', () => {
      expect(canAssignDepartmentHead(adminState)).toBe(true);
      expect(canAssignDepartmentHead(teamLeadState)).toBe(false);
      expect(canAssignDepartmentHead(internState)).toBe(false);
    });

    it('canAssignTeamLead allows org admin, matching dept head role, or explicit dept head ID', () => {
      expect(canAssignTeamLead(adminState, 'dept-it')).toBe(true);

      const deptHeadState: EffectivePermissionsState = {
        userId: 'u-dh',
        orgId: 'org-1',
        roles: [{ roleName: 'DEPT_HEAD', scopeType: 'DEPARTMENT', scopeId: 'dept-it' }],
        permissions: [{ resource: 'teams', action: 'update', scope: 'DEPARTMENT' }],
      };

      // In their department:
      expect(canAssignTeamLead(deptHeadState, 'dept-it')).toBe(true);
      // In a different department:
      expect(canAssignTeamLead(deptHeadState, 'dept-hr')).toBe(false);

      // Explicit departmentHeadId matches currentUserId:
      expect(canAssignTeamLead(deptHeadState, 'dept-hr', 'u-dh', 'u-dh')).toBe(true);

      // Team lead and intern cannot assign team leads:
      expect(canAssignTeamLead(teamLeadState, 'dept-it')).toBe(false);
      expect(canAssignTeamLead(internState, 'dept-it')).toBe(false);
    });
  });

  describe('Role-specific UI capability checks', () => {
    it('Org Admin has full privileges and does not require work log approval', () => {
      expect(isOrgScopedInviter(adminState)).toBe(true);
      expect(canReviewWorkLogs(adminState)).toBe(true);
      expect(canViewReports(adminState)).toBe(true);
      expect(canCreateProject(adminState)).toBe(true);
      expect(canCreateEmployees(adminState)).toBe(true);
      expect(canCreateDepartments(adminState)).toBe(true);
      expect(canCreateTask(adminState)).toBe(true);
      expect(canAssignOthers(adminState)).toBe(true);
      expect(canBulkUpdateTasks(adminState)).toBe(true);
      expect(canViewPenaltiesQueue(adminState)).toBe(true);
      expect(canManagePenaltyPolicies(adminState)).toBe(true);
      expect(canManageCategories(adminState)).toBe(true);
      expect(canManageWorkPeriods(adminState)).toBe(true);
      expect(canManageOrganization(adminState)).toBe(true);
      expect(canManageUsers(adminState)).toBe(true);
      expect(canManageRoles(adminState)).toBe(true);
      expect(canManageInvitations(adminState)).toBe(true);
      expect(canImportData(adminState)).toBe(true);
      expect(canViewAuditLogPermission(adminState)).toBe(true);
      expect(canViewTeamWorkload(adminState)).toBe(true);
      expect(requiresWorkLogApproval(adminState)).toBe(false);
    });

    it('Team Leader can manage tasks/team workload/reviews, but cannot do org admin actions', () => {
      expect(isOrgScopedInviter(teamLeadState)).toBe(false);
      expect(canReviewWorkLogs(teamLeadState)).toBe(true);
      expect(canViewReports(teamLeadState)).toBe(true);
      expect(canCreateProject(teamLeadState)).toBe(false);
      expect(canCreateEmployees(teamLeadState)).toBe(false);
      expect(canCreateDepartments(teamLeadState)).toBe(false);
      expect(canCreateTask(teamLeadState)).toBe(true);
      expect(canAssignOthers(teamLeadState)).toBe(true);
      expect(canBulkUpdateTasks(teamLeadState)).toBe(true);
      expect(canViewTeamWorkload(teamLeadState)).toBe(true);

      // Denied org-admin capabilities:
      expect(canViewPenaltiesQueue(teamLeadState)).toBe(false);
      expect(canManagePenaltyPolicies(teamLeadState)).toBe(false);
      expect(canManageCategories(teamLeadState)).toBe(false);
      expect(canManageWorkPeriods(teamLeadState)).toBe(false);
      expect(canManageOrganization(teamLeadState)).toBe(false);
      expect(canManageUsers(teamLeadState)).toBe(false);
      expect(canManageRoles(teamLeadState)).toBe(false);
      expect(canManageInvitations(teamLeadState)).toBe(false);
      expect(canImportData(teamLeadState)).toBe(false);
      expect(canViewAuditLogPermission(teamLeadState)).toBe(false);
      expect(requiresWorkLogApproval(teamLeadState)).toBe(false);
    });

    it('Intern cannot create projects, assign others, review logs, view reports, or bulk update', () => {
      expect(isOrgScopedInviter(internState)).toBe(false);
      expect(canReviewWorkLogs(internState)).toBe(false);
      expect(canViewReports(internState)).toBe(false);
      expect(canCreateProject(internState)).toBe(false);
      expect(canCreateTask(internState)).toBe(false);
      expect(canAssignOthers(internState)).toBe(false);
      expect(canBulkUpdateTasks(internState)).toBe(false);
      expect(canViewPenaltiesQueue(internState)).toBe(false);
      expect(canManagePenaltyPolicies(internState)).toBe(false);
      expect(canManageCategories(internState)).toBe(false);
      expect(canManageWorkPeriods(internState)).toBe(false);
      expect(canManageOrganization(internState)).toBe(false);
      expect(canManageUsers(internState)).toBe(false);
      expect(canManageRoles(internState)).toBe(false);
      expect(canManageInvitations(internState)).toBe(false);
      expect(canImportData(internState)).toBe(false);
      expect(canViewAuditLogPermission(internState)).toBe(false);
      expect(canViewTeamWorkload(internState)).toBe(false);

      // Intern logs require approval:
      expect(requiresWorkLogApproval(internState)).toBe(true);
    });

    it('allows members to create tasks only for themselves, and leaders to assign tasks to others', () => {
      expect(canCreateTask(memberWithTaskCreateState)).toBe(true);
      expect(canAssignOthers(memberWithTaskCreateState)).toBe(false);
      expect(canAssignOthers(departmentHeadState)).toBe(true);
      expect(canCreateEmployees(departmentHeadState)).toBe(false);
      expect(canCreateDepartments(departmentHeadState)).toBe(false);
    });

    it('does not treat a manager role with broad permissions as an owner or admin', () => {
      const managerState: EffectivePermissionsState = {
        userId: 'u-manager',
        orgId: 'org-1',
        role: 'MANAGER',
        roles: [{ roleName: 'MANAGER', scopeType: 'ORGANIZATION' }],
        permissions: [{ resource: '*', action: '*', scope: 'ORGANIZATION' }],
      };

      expect(canCreateProject(managerState)).toBe(false);
      expect(canCreateEmployees(managerState)).toBe(false);
      expect(canCreateDepartments(managerState)).toBe(false);
      expect(canAssignOthers(managerState)).toBe(false);
    });
  });
});
