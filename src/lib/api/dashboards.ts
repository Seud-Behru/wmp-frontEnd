import { apiRequest } from '@/lib/api/client';
import type { components } from '@/lib/api/generated/schema';

export type PersonalDashboard = components['schemas']['dashboards.PersonalDashboard'];
export type PersonalKPIs = components['schemas']['dashboards.PersonalKPIs'];
export type DashboardTaskSummary = components['schemas']['dashboards.DashboardTaskSummary'];
export type DashboardNotificationItem = components['schemas']['dashboards.NotificationItem'];
export type ProjectKPIs = components['schemas']['dashboards.ProjectKPIs'];

export const dashboardsApi = {
  getMe() {
    return apiRequest<PersonalDashboard>('/dashboards/me');
  },

  getProjectKpis(projectId: string) {
    return apiRequest<ProjectKPIs>(`/dashboards/projects/${encodeURIComponent(projectId)}`);
  },
};
