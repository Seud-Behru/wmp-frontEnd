import { apiRequest } from '@/lib/api/client';
import type { components } from '@/lib/api/generated/schema';
import { addisDateTimeToUtcIso, isAddisDateTimeInPast } from '@/lib/utils/dates';

export type Invitation = components['schemas']['invitations.Invitation'];
export type PagedInvitations = components['schemas']['invitations.PagedInvitations'];
export type CreateInvitationInput = components['schemas']['invitations.CreateInvitationInput'];
export type ResendInvitationInput = components['schemas']['invitations.ResendInvitationInput'];
export type ValidateInvitationResponse = components['schemas']['invitations.ValidateInvitationResponse'];
export type AcceptInviteInput = components['schemas']['invitations.AcceptInviteInput'];

export type InvitationStatus = 'PENDING' | 'ACCEPTED' | 'EXPIRED' | 'REVOKED';

export type InviteRole = NonNullable<CreateInvitationInput['role']>;

export const ORG_INVITE_ROLES = [
  'ADMIN',
  'MANAGER',
  'DEPARTMENT_HEAD',
  'TEAM_LEADER',
  'EMPLOYEE',
  'INTERN',
  'GUEST',
  'VIEWER',
] as const satisfies readonly InviteRole[];

export const DEPT_HEAD_INVITE_ROLES = [
  'EMPLOYEE',
  'INTERN',
] as const satisfies readonly InviteRole[];

export const INVITE_ROLE_LABELS: Record<string, string> = {
  ADMIN: 'Admin',
  MANAGER: 'Manager',
  DEPARTMENT_HEAD: 'Department Head',
  TEAM_LEADER: 'Team Leader',
  TEAM_LEAD: 'Team Leader',
  EMPLOYEE: 'Employee',
  MEMBER: 'Employee',
  INTERN: 'Intern',
  GUEST: 'Guest',
  VIEWER: 'Viewer',
};

export const INVITE_ROLE_DESCRIPTIONS: Record<string, string> = {
  ADMIN: 'Full administrative control across the organization',
  MANAGER: 'Cross-team delivery oversight, reports, and evaluations',
  DEPARTMENT_HEAD: 'Leads a department and manages its teams and reviews',
  TEAM_LEADER: 'Leads a team, assigns tasks, and reviews work logs',
  TEAM_LEAD: 'Leads a team, assigns tasks, and reviews work logs',
  EMPLOYEE: 'Works on assigned tasks and logs daily hours',
  MEMBER: 'Works on assigned tasks and logs daily hours',
  INTERN: 'Work logs need leader approval',
  GUEST: 'Limited external access to shared projects',
  VIEWER: 'Read-only access across dashboards and reports',
};

export interface InviteRoleScopeRule {
  showDepartment: boolean;
  requireDepartment: boolean;
  showTeam: boolean;
  requireTeam: boolean;
}

export function getInviteRoleScopeRule(role?: string): InviteRoleScopeRule {
  const normalized = (role ?? '').trim().toUpperCase();
  switch (normalized) {
    case 'ADMIN':
    case 'MANAGER':
    case 'GUEST':
    case 'VIEWER':
      return {
        showDepartment: false,
        requireDepartment: false,
        showTeam: false,
        requireTeam: false,
      };
    case 'DEPARTMENT_HEAD':
      return {
        showDepartment: true,
        requireDepartment: true,
        showTeam: false,
        requireTeam: false,
      };
    case 'TEAM_LEADER':
    case 'TEAM_LEAD':
      return {
        showDepartment: true,
        requireDepartment: true,
        showTeam: true,
        requireTeam: true,
      };
    case 'EMPLOYEE':
    case 'INTERN':
    case 'MEMBER':
    default:
      return {
        showDepartment: true,
        requireDepartment: true,
        showTeam: true,
        requireTeam: false,
      };
  }
}

function toQuery(params: Record<string, string | number | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}

export interface InviteExpiryValidationResult {
  valid: boolean;
  utcIso: string | null;
  error?: string;
}

export function validateInviteExpiry(
  dateIso: string,
  timeHm: string,
  now: Date = new Date()
): InviteExpiryValidationResult {
  if (!dateIso.trim() || !timeHm.trim()) {
    return { valid: false, utcIso: null, error: 'Expiration date and time are required.' };
  }
  const utcIso = addisDateTimeToUtcIso(dateIso, timeHm);
  if (!utcIso) {
    return { valid: false, utcIso: null, error: 'Enter a valid expiration date and time.' };
  }
  if (isAddisDateTimeInPast(dateIso, timeHm, now)) {
    return { valid: false, utcIso: null, error: 'Expiration time cannot be in the past.' };
  }
  return { valid: true, utcIso };
}

export const invitationsApi = {
  list(params: { status?: string; q?: string; page?: number; pageSize?: number } = {}) {
    return apiRequest<PagedInvitations>(`/invitations${toQuery(params)}`);
  },

  create(input: CreateInvitationInput) {
    return apiRequest<Invitation>('/invitations', { method: 'POST', body: input });
  },

  resend(id: string, input: ResendInvitationInput) {
    return apiRequest<Invitation>(`/invitations/${encodeURIComponent(id)}/resend`, {
      method: 'POST',
      body: input,
    });
  },

  revoke(id: string) {
    return apiRequest<Invitation>(`/invitations/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  validate(token: string) {
    return apiRequest<ValidateInvitationResponse>(
      `/invitations/validate${toQuery({ token })}`,
      {
        skipAuthRefresh: true,
        redirectOnAuthFailure: false,
      }
    );
  },
};
