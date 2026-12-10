import { apiRequest } from '@/lib/api/client';
import type { components } from '@/lib/api/generated/schema';

export type ApiProject = components['schemas']['projects.Project'];
export type ProjectsPage = components['schemas']['projects.ProjectsPage'];
export type CreateProjectInput = components['schemas']['projects.CreateProjectInput'];
export type UpdateProjectInput = components['schemas']['projects.UpdateProjectInput'];
export type DeleteProjectResult = components['schemas']['projects.DeleteProjectResult'];

export type ProjectCategory = components['schemas']['projects.Category'];
export type CategoriesPage = components['schemas']['projects.CategoriesPage'];
export type CreateCategoryInput = components['schemas']['projects.CreateCategoryInput'];
export type UpdateCategoryInput = components['schemas']['projects.UpdateCategoryInput'];

export type ProjectMember = components['schemas']['projects.ProjectMember'];
export type ProjectMembersPage = components['schemas']['projects.ProjectMembersPage'];
export type AddProjectMemberInput = components['schemas']['projects.AddProjectMemberInput'];
export type UpdateProjectMemberInput = components['schemas']['projects.UpdateProjectMemberInput'];

export type Milestone = components['schemas']['projects.Milestone'];
export type MilestonesPage = components['schemas']['projects.MilestonesPage'];
export type CreateMilestoneInput = components['schemas']['projects.CreateMilestoneInput'];
export type UpdateMilestoneInput = components['schemas']['projects.UpdateMilestoneInput'];

export type ProjectKPIs = components['schemas']['dashboards.ProjectKPIs'];

function toQuery(params: Record<string, string | number | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}

export const projectsApi = {
  list(params: {
    page?: number;
    pageSize?: number;
    sort?: string;
    q?: string;
    status?: string;
    categoryId?: string;
  } = {}) {
    return apiRequest<ProjectsPage>(`/projects${toQuery(params)}`);
  },

  getById(id: string) {
    return apiRequest<ApiProject>(`/projects/${encodeURIComponent(id)}`);
  },

  create(input: CreateProjectInput) {
    return apiRequest<ApiProject>('/projects', { method: 'POST', body: input });
  },

  update(id: string, input: UpdateProjectInput) {
    return apiRequest<ApiProject>(`/projects/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: input,
    });
  },

  archiveOrDelete(id: string) {
    return apiRequest<DeleteProjectResult>(`/projects/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  getKpis(id: string) {
    return apiRequest<ProjectKPIs>(`/dashboards/projects/${encodeURIComponent(id)}`);
  },

  // Categories
  listCategories() {
    return apiRequest<CategoriesPage>('/project-categories?page=1&pageSize=100');
  },
  createCategory(input: CreateCategoryInput) {
    return apiRequest<ProjectCategory>('/project-categories', { method: 'POST', body: input });
  },
  updateCategory(id: string, input: UpdateCategoryInput) {
    return apiRequest<ProjectCategory>(`/project-categories/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: input,
    });
  },

  // Members
  listMembers(projectId: string) {
    return apiRequest<ProjectMembersPage>(`/projects/${encodeURIComponent(projectId)}/members?page=1&pageSize=100`);
  },
  addMember(projectId: string, input: AddProjectMemberInput) {
    return apiRequest<ProjectMember>(`/projects/${encodeURIComponent(projectId)}/members`, {
      method: 'POST',
      body: input,
    });
  },
  updateMember(projectId: string, userId: string, input: UpdateProjectMemberInput) {
    return apiRequest<ProjectMember>(
      `/projects/${encodeURIComponent(projectId)}/members/${encodeURIComponent(userId)}`,
      { method: 'PATCH', body: input }
    );
  },
  removeMember(projectId: string, userId: string) {
    return apiRequest<{ message?: string }>(
      `/projects/${encodeURIComponent(projectId)}/members/${encodeURIComponent(userId)}`,
      { method: 'DELETE' }
    );
  },

  // Milestones
  listMilestones(projectId: string) {
    return apiRequest<MilestonesPage>(`/projects/${encodeURIComponent(projectId)}/milestones?page=1&pageSize=100`);
  },
  createMilestone(projectId: string, input: CreateMilestoneInput) {
    return apiRequest<Milestone>(`/projects/${encodeURIComponent(projectId)}/milestones`, {
      method: 'POST',
      body: input,
    });
  },
  updateMilestone(projectId: string, milestoneId: string, input: UpdateMilestoneInput) {
    return apiRequest<Milestone>(
      `/projects/${encodeURIComponent(projectId)}/milestones/${encodeURIComponent(milestoneId)}`,
      { method: 'PATCH', body: input }
    );
  },
};
