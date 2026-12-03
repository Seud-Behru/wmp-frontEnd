import type {
  EvaluationVisibilityPolicy,
  Project,
  RoleCode,
  Task,
  User,
} from '@/lib/types/wmp';

export const ROLE_LABELS: Record<RoleCode, string> = {
  OWNER: 'Owner',
  ADMIN: 'Admin',
  MANAGER: 'Manager',
  TEAM_LEAD: 'Team Lead',
  MEMBER: 'Member',
  GUEST: 'Guest',
  VIEWER: 'Viewer',
};

export function isAdminRole(role: RoleCode): boolean {
  return role === 'OWNER' || role === 'ADMIN';
}

export function isManagerOrAbove(role: RoleCode): boolean {
  return role === 'OWNER' || role === 'ADMIN' || role === 'MANAGER';
}

export function isLeadOrAbove(role: RoleCode): boolean {
  return isManagerOrAbove(role) || role === 'TEAM_LEAD';
}

export function canManageProjects(role: RoleCode): boolean {
  return isManagerOrAbove(role);
}

export function canCreateTasks(role: RoleCode): boolean {
  return role !== 'VIEWER';
}

export function canViewPeopleDirectory(role: RoleCode): boolean {
  return role !== 'GUEST'; // FR-RBAC-07
}

export function canViewAuditLog(role: RoleCode): boolean {
  return isManagerOrAbove(role);
}

export function canViewEvaluationGrid(role: RoleCode): boolean {
  // BR-07 & FR-EVL-12: Peers/Members/Guests cannot view other people's scores
  return role === 'OWNER' || role === 'ADMIN' || role === 'MANAGER' || role === 'TEAM_LEAD';
}

export function canViewOwnScores(
  role: RoleCode,
  policy: EvaluationVisibilityPolicy
): boolean {
  if (canViewEvaluationGrid(role) || role === 'VIEWER') return true;
  if (role === 'GUEST') return false;
  return policy !== 'HIDDEN';
}

export function canUserAccessProject(user: User, project: Project): boolean {
  if (isAdminRole(user.role) || user.role === 'VIEWER') return true;
  const isMember = project.members.some((m) => m.userId === user.id);
  if (user.role === 'GUEST') {
    return isMember; // BR-13
  }
  if (project.visibility === 'COMPANY') return true;
  if (project.visibility === 'PRIVATE') return isMember || project.ownerId === user.id;
  if (project.visibility === 'TEAM') {
    return isMember || project.ownerId === user.id || project.teamIds.some((tid) => user.teamIds.includes(tid));
  }
  if (project.visibility === 'DEPARTMENT') {
    return true;
  }
  return isMember;
}

export function canUserAccessTask(user: User, task: Task, project?: Project): boolean {
  if (isAdminRole(user.role) || user.role === 'VIEWER') return true;
  if (user.role === 'GUEST') {
    const isAssignee = task.assignees.some((a) => a.userId === user.id && a.status !== 'WITHDRAWN');
    const isWatcher = task.watcherIds.includes(user.id);
    const isProjectMember = project ? project.members.some((m) => m.userId === user.id) : false;
    return isAssignee || isWatcher || isProjectMember;
  }
  return project ? canUserAccessProject(user, project) : true;
}

export function getEffectiveProjectRole(user: User, project?: Project): RoleCode {
  if (!project || isAdminRole(user.role)) return user.role;
  const membership = project.members.find((m) => m.userId === user.id);
  return membership?.projectRole ?? user.role;
}
