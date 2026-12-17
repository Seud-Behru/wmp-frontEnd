import { apiRequest } from '@/lib/api/client';
import type { components } from '@/lib/api/generated/schema';

export type Department = components['schemas']['org.Department'];
export type DepartmentsPage = components['schemas']['org.DepartmentsPage'];
export type CreateDepartmentInput = components['schemas']['org.CreateDepartmentInput'];
export type UpdateDepartmentInput = components['schemas']['org.UpdateDepartmentInput'];
export type SetDepartmentHeadInput = components['schemas']['org.SetDepartmentHeadInput'];

export type Team = components['schemas']['org.Team'];
export type TeamsPage = components['schemas']['org.TeamsPage'];
export type CreateTeamInput = components['schemas']['org.CreateTeamInput'];
export type UpdateTeamInput = components['schemas']['org.UpdateTeamInput'];
export type SetTeamLeadInput = components['schemas']['org.SetTeamLeadInput'];

export type Group = components['schemas']['org.Group'];
export type GroupsPage = components['schemas']['org.GroupsPage'];
export type CreateGroupInput = components['schemas']['org.CreateGroupInput'];
export type UpdateGroupInput = components['schemas']['org.UpdateGroupInput'];

export type Program = components['schemas']['org.Program'];
export type ProgramsPage = components['schemas']['org.ProgramsPage'];
export type CreateProgramInput = components['schemas']['org.CreateProgramInput'];
export type UpdateProgramInput = components['schemas']['org.UpdateProgramInput'];

export type MembersPage = components['schemas']['org.MembersPage'];
export type MemberSummary = components['schemas']['org.MemberSummary'];

export type OrgUnitKind = 'departments' | 'teams' | 'groups' | 'programs';

function toQuery(params: Record<string, string | number | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}

export const orgApi = {
  // Departments
  listDepartments(params: { page?: number; pageSize?: number; q?: string; sort?: string; parentId?: string } = {}) {
    return apiRequest<DepartmentsPage>(`/departments${toQuery(params)}`);
  },
  createDepartment(input: CreateDepartmentInput) {
    return apiRequest<Department>('/departments', { method: 'POST', body: input });
  },
  updateDepartment(id: string, input: UpdateDepartmentInput) {
    return apiRequest<Department>(`/departments/${encodeURIComponent(id)}`, { method: 'PATCH', body: input });
  },
  setDepartmentHead(id: string, input: SetDepartmentHeadInput) {
    return apiRequest<Department>(`/departments/${encodeURIComponent(id)}/head`, {
      method: 'PUT',
      body: input,
    });
  },

  // Teams
  listTeams(params: { page?: number; pageSize?: number; q?: string; sort?: string; departmentId?: string } = {}) {
    return apiRequest<TeamsPage>(`/teams${toQuery(params)}`);
  },
  createTeam(input: CreateTeamInput) {
    return apiRequest<Team>('/teams', { method: 'POST', body: input });
  },
  updateTeam(id: string, input: UpdateTeamInput) {
    return apiRequest<Team>(`/teams/${encodeURIComponent(id)}`, { method: 'PATCH', body: input });
  },
  setTeamLead(id: string, input: SetTeamLeadInput) {
    return apiRequest<Team>(`/teams/${encodeURIComponent(id)}/lead`, {
      method: 'PUT',
      body: input,
    });
  },

  // Groups
  listGroups(params: { page?: number; pageSize?: number; q?: string; sort?: string } = {}) {
    return apiRequest<GroupsPage>(`/groups${toQuery(params)}`);
  },
  createGroup(input: CreateGroupInput) {
    return apiRequest<Group>('/groups', { method: 'POST', body: input });
  },
  updateGroup(id: string, input: UpdateGroupInput) {
    return apiRequest<Group>(`/groups/${encodeURIComponent(id)}`, { method: 'PATCH', body: input });
  },

  // Programs
  listPrograms(params: { page?: number; pageSize?: number; q?: string; sort?: string; status?: string } = {}) {
    return apiRequest<ProgramsPage>(`/programs${toQuery(params)}`);
  },
  getProgram(id: string) {
    return apiRequest<Program>(`/programs/${encodeURIComponent(id)}`);
  },
  createProgram(input: CreateProgramInput) {
    return apiRequest<Program>('/programs', { method: 'POST', body: input });
  },
  updateProgram(id: string, input: UpdateProgramInput) {
    return apiRequest<Program>(`/programs/${encodeURIComponent(id)}`, { method: 'PATCH', body: input });
  },

  // Shared members endpoints
  listUnitMembers(kind: OrgUnitKind, id: string) {
    return apiRequest<MembersPage>(`/${kind}/${encodeURIComponent(id)}/members?page=1&pageSize=100`);
  },
  addUnitMember(kind: OrgUnitKind, id: string, userId: string) {
    return apiRequest<{ message?: string }>(`/${kind}/${encodeURIComponent(id)}/members`, {
      method: 'POST',
      body: { userId },
    });
  },
  removeUnitMember(kind: OrgUnitKind, id: string, userId: string) {
    return apiRequest<{ message?: string }>(`/${kind}/${encodeURIComponent(id)}/members/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
    });
  },
};
