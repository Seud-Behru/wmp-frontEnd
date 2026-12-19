'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Clock,
  MailPlus,
  RefreshCw,
  Search,
  Send,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { ForbiddenState } from '@/components/feedback/ForbiddenState';
import { AppShell } from '@/components/layout/AppShell';
import { RoleBadge } from '@/components/ui/Badges';
import { SearchableCombobox, type ComboboxOption } from '@/components/ui/SearchableCombobox';
import { ApiClientError } from '@/lib/api/client';
import {
  DEPT_HEAD_INVITE_ROLES,
  INVITE_ROLE_DESCRIPTIONS,
  INVITE_ROLE_LABELS,
  ORG_INVITE_ROLES,
  getInviteRoleScopeRule,
  invitationsApi,
  validateInviteExpiry,
  type Invitation,
  type InviteRole,
} from '@/lib/api/invitations';
import { orgApi } from '@/lib/api/org';
import { queryKeys } from '@/lib/api/queryKeys';
import { canCreateEmployees, hasPermission, isOrgScopedInviter } from '@/lib/auth/permissions';
import { useAuthSession } from '@/lib/auth/tokenStore';
import { useFeedbackStore } from '@/lib/feedback/feedbackStore';
import { formatTimestampAddis, getDefaultInviteExpiryAddis } from '@/lib/utils/dates';

interface InviteFieldErrors {
  email?: string;
  role?: string;
  departmentId?: string;
  teamId?: string;
  expiresAt?: string;
}

function InvitationStatusBadge({ status }: { status?: string }) {
  const s = (status ?? 'PENDING').toUpperCase();
  if (s === 'ACCEPTED') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-success-tint text-on-success-tint font-label text-label-sm whitespace-nowrap">
        <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
        Accepted
      </span>
    );
  }
  if (s === 'REVOKED') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-danger-tint text-on-danger-tint font-label text-label-sm whitespace-nowrap">
        <Ban className="w-3 h-3 shrink-0" aria-hidden="true" />
        Revoked
      </span>
    );
  }
  if (s === 'EXPIRED') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-surface-muted text-text-secondary font-label text-label-sm whitespace-nowrap">
        <XCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
        Expired
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-warning-tint text-on-warning-tint font-label text-label-sm whitespace-nowrap">
      <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
      Pending
    </span>
  );
}

export default function AdminInvitationsPage() {
  const queryClient = useQueryClient();
  const authUser = useAuthSession((s) => s.user);
  const permissions = useAuthSession((s) => s.permissions);
  const pushToast = useFeedbackStore((s) => s.pushToast);

  const canRead = hasPermission(permissions, 'invitations', 'read');
  const canCreate = canCreateEmployees(permissions) && hasPermission(permissions, 'invitations', 'create');
  const canUpdate = hasPermission(permissions, 'invitations', 'update');
  const canDelete = hasPermission(permissions, 'invitations', 'delete');
  const orgScoped = isOrgScopedInviter(permissions);

  const defaultExpiry = useMemo(() => getDefaultInviteExpiryAddis(7), []);

  const [email, setEmail] = useState('');
  const [role, setRole] = useState<string>('EMPLOYEE');
  const [departmentId, setDepartmentId] = useState('');
  const [teamId, setTeamId] = useState('');
  const [expiresDate, setExpiresDate] = useState(defaultExpiry.date);
  const [expiresTime, setExpiresTime] = useState(defaultExpiry.time);

  const [touched, setTouched] = useState<Record<keyof InviteFieldErrors, boolean>>({
    email: false,
    role: false,
    departmentId: false,
    teamId: false,
    expiresAt: false,
  });
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [serverFieldErrors, setServerFieldErrors] = useState<InviteFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);

  const [resendTarget, setResendTarget] = useState<Invitation | null>(null);
  const [resendDate, setResendDate] = useState(defaultExpiry.date);
  const [resendTime, setResendTime] = useState(defaultExpiry.time);
  const [resendError, setResendError] = useState<string | null>(null);

  const [revokeTarget, setRevokeTarget] = useState<Invitation | null>(null);

  const emailRef = useRef<HTMLInputElement | null>(null);
  const roleRef = useRef<HTMLSelectElement | null>(null);
  const departmentRef = useRef<HTMLInputElement | null>(null);
  const teamRef = useRef<HTMLInputElement | null>(null);
  const expiresDateRef = useRef<HTMLInputElement | null>(null);

  const allowedRoles = useMemo<readonly InviteRole[]>(
    () => (orgScoped ? ORG_INVITE_ROLES : DEPT_HEAD_INVITE_ROLES),
    [orgScoped]
  );

  useEffect(() => {
    if (role && !allowedRoles.includes(role as InviteRole)) {
      setRole(allowedRoles.includes('EMPLOYEE') ? 'EMPLOYEE' : allowedRoles[0] ?? 'EMPLOYEE');
    }
  }, [allowedRoles, role]);

  const roleRule = useMemo(() => getInviteRoleScopeRule(role), [role]);

  const departmentsQuery = useQuery({
    queryKey: queryKeys.departments({ page: 1, pageSize: 100 }),
    queryFn: () => orgApi.listDepartments({ page: 1, pageSize: 100 }),
    enabled: canCreate && roleRule.showDepartment,
  });

  const headDeptIds = useMemo(() => {
    const ids = new Set<string>();
    for (const r of permissions?.roles ?? []) {
      const scope = (r.scopeType ?? '').toUpperCase();
      if ((scope === 'DEPARTMENT' || scope === 'DEPT') && r.scopeId) {
        ids.add(r.scopeId);
      }
    }
    for (const d of departmentsQuery.data?.items ?? []) {
      if (d.id && authUser?.id && d.headId === authUser.id) {
        ids.add(d.id);
      }
    }
    return ids;
  }, [permissions, departmentsQuery.data, authUser?.id]);

  const availableDepartments = useMemo(() => {
    const all = (departmentsQuery.data?.items ?? []).filter((d) => !d.archivedAt);
    if (orgScoped) return all;
    return all.filter((d) => d.id && headDeptIds.has(d.id));
  }, [departmentsQuery.data, orgScoped, headDeptIds]);

  const departmentOptions = useMemo<ComboboxOption[]>(
    () =>
      availableDepartments
        .filter((d) => Boolean(d.id))
        .map((d) => ({
          id: d.id!,
          label: d.name || 'Unnamed department',
          secondaryText: d.headName ? `Head: ${d.headName}` : undefined,
        })),
    [availableDepartments]
  );

  useEffect(() => {
    if (!roleRule.showDepartment) return;
    if (availableDepartments.length === 0) return;
    const stillValid = departmentId ? availableDepartments.some((d) => d.id === departmentId) : false;
    if (!stillValid && availableDepartments.length === 1) {
      setDepartmentId(availableDepartments[0]?.id ?? '');
      setTeamId('');
    } else if (departmentId && !stillValid) {
      setDepartmentId('');
      setTeamId('');
    }
  }, [roleRule.showDepartment, availableDepartments, departmentId]);

  const teamsQuery = useQuery({
    queryKey: queryKeys.teams({ departmentId, page: 1, pageSize: 100 }),
    queryFn: () => orgApi.listTeams({ departmentId, page: 1, pageSize: 100 }),
    enabled: canCreate && roleRule.showTeam && Boolean(departmentId),
  });

  const selectedDepartmentName = useMemo(
    () => availableDepartments.find((d) => d.id === departmentId)?.name,
    [availableDepartments, departmentId]
  );

  const availableTeams = useMemo(
    () => (teamsQuery.data?.items ?? []).filter((t) => !t.archivedAt),
    [teamsQuery.data]
  );

  const teamOptions = useMemo<ComboboxOption[]>(
    () =>
      availableTeams
        .filter((t) => Boolean(t.id))
        .map((t) => ({
          id: t.id!,
          label: t.name || 'Unnamed team',
          secondaryText: selectedDepartmentName,
        })),
    [availableTeams, selectedDepartmentName]
  );

  const invitationsQuery = useQuery({
    queryKey: queryKeys.invitations({ status: statusFilter, q: searchQuery, page, pageSize: 20 }),
    queryFn: () =>
      invitationsApi.list({
        status: statusFilter || undefined,
        q: searchQuery.trim() || undefined,
        page,
        pageSize: 20,
      }),
    enabled: canRead,
  });

  const expiryCheck = useMemo(
    () => validateInviteExpiry(expiresDate, expiresTime),
    [expiresDate, expiresTime]
  );

  const resendExpiryCheck = useMemo(
    () => validateInviteExpiry(resendDate, resendTime),
    [resendDate, resendTime]
  );

  const clientValidationErrors = useMemo<InviteFieldErrors>(() => {
    const errors: InviteFieldErrors = {};
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      errors.email = 'Enter a valid work email address.';
    }
    if (!role || !allowedRoles.includes(role as InviteRole)) {
      errors.role = 'Select a valid role.';
    }
    if (roleRule.requireDepartment && !departmentId) {
      errors.departmentId = 'Select a department.';
    }
    if (roleRule.requireTeam && !teamId) {
      errors.teamId = 'Select a team for this role.';
    }
    if (!expiryCheck.valid) {
      errors.expiresAt = expiryCheck.error ?? 'Invalid expiration date and time.';
    }
    return errors;
  }, [email, role, allowedRoles, roleRule, departmentId, teamId, expiryCheck]);

  const isFormValid = Object.keys(clientValidationErrors).length === 0;

  const visibleFieldErrors: InviteFieldErrors = {
    email:
      serverFieldErrors.email ??
      (touched.email || submitAttempted ? clientValidationErrors.email : undefined),
    role:
      serverFieldErrors.role ??
      (touched.role || submitAttempted ? clientValidationErrors.role : undefined),
    departmentId:
      serverFieldErrors.departmentId ??
      (touched.departmentId || submitAttempted ? clientValidationErrors.departmentId : undefined),
    teamId:
      serverFieldErrors.teamId ??
      (touched.teamId || submitAttempted ? clientValidationErrors.teamId : undefined),
    expiresAt:
      serverFieldErrors.expiresAt ??
      (!expiryCheck.valid ? clientValidationErrors.expiresAt : undefined),
  };

  const focusField = (field?: keyof InviteFieldErrors) => {
    if (field === 'email') emailRef.current?.focus();
    else if (field === 'role') roleRef.current?.focus();
    else if (field === 'departmentId') departmentRef.current?.focus();
    else if (field === 'teamId') teamRef.current?.focus();
    else if (field === 'expiresAt') expiresDateRef.current?.focus();
  };

  const createMutation = useMutation({
    mutationFn: invitationsApi.create,
    onSuccess: (created) => {
      setEmail('');
      setTeamId('');
      const nextDefault = getDefaultInviteExpiryAddis(7);
      setExpiresDate(nextDefault.date);
      setExpiresTime(nextDefault.time);
      setTouched({
        email: false,
        role: false,
        departmentId: false,
        teamId: false,
        expiresAt: false,
      });
      setSubmitAttempted(false);
      setServerFieldErrors({});
      setFormError(null);
      queryClient.invalidateQueries({ queryKey: ['invitations'] });
      pushToast({ kind: 'success', title: `Invitation sent to ${created.email ?? 'user'}` });
    },
    onError: (err) => {
      if (err instanceof ApiClientError) {
        const mapped: InviteFieldErrors = {};
        if (err.fieldErrors) {
          if (err.fieldErrors.email) mapped.email = err.fieldErrors.email;
          if (err.fieldErrors.role) mapped.role = err.fieldErrors.role;
          if (err.fieldErrors.departmentId) mapped.departmentId = err.fieldErrors.departmentId;
          if (err.fieldErrors.teamId) mapped.teamId = err.fieldErrors.teamId;
          if (err.fieldErrors.expiresAt) mapped.expiresAt = err.fieldErrors.expiresAt;
        }
        setServerFieldErrors(mapped);
        setFormError(err.title || 'Failed to send invitation.');
        pushToast({ kind: 'error', title: err.title || 'Failed to send invitation.' });
        const firstServerField = (['email', 'role', 'departmentId', 'teamId', 'expiresAt'] as const).find(
          (k) => Boolean(mapped[k])
        );
        if (firstServerField) focusField(firstServerField);
        return;
      }
      const msg = 'Failed to send invitation.';
      setFormError(msg);
      pushToast({ kind: 'error', title: msg });
    },
  });

  const resendMutation = useMutation({
    mutationFn: ({ id, expiresAt }: { id: string; expiresAt: string }) =>
      invitationsApi.resend(id, { expiresAt }),
    onSuccess: (updated) => {
      setResendTarget(null);
      setResendError(null);
      queryClient.invalidateQueries({ queryKey: ['invitations'] });
      pushToast({ kind: 'success', title: `Invitation resent to ${updated.email ?? 'user'}` });
    },
    onError: (err) => {
      const msg = err instanceof ApiClientError ? err.title : 'Failed to resend invitation.';
      setResendError(msg);
      pushToast({ kind: 'error', title: msg });
    },
  });

  const revokeMutation = useMutation({
    mutationFn: (id: string) => invitationsApi.revoke(id),
    onSuccess: () => {
      setRevokeTarget(null);
      queryClient.invalidateQueries({ queryKey: ['invitations'] });
      pushToast({ kind: 'success', title: 'Invitation revoked' });
    },
    onError: (err) => {
      pushToast({
        kind: 'error',
        title: err instanceof ApiClientError ? err.title : 'Failed to revoke invitation.',
      });
    },
  });

  const handleRoleChange = (nextRole: string) => {
    setRole(nextRole);
    const nextRule = getInviteRoleScopeRule(nextRole);
    if (!nextRule.showDepartment) {
      setDepartmentId('');
      setTeamId('');
    } else if (!nextRule.showTeam) {
      setTeamId('');
    }
    setTouched((prev) => ({
      ...prev,
      role: true,
      departmentId: false,
      teamId: false,
    }));
    setServerFieldErrors((prev) => ({
      ...prev,
      role: undefined,
      departmentId: undefined,
      teamId: undefined,
    }));
    setFormError(null);
  };

  const handleCreateSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitAttempted(true);
    setFormError(null);

    const firstInvalid = (['email', 'role', 'departmentId', 'teamId', 'expiresAt'] as const).find(
      (k) => Boolean(clientValidationErrors[k])
    );
    if (firstInvalid) {
      focusField(firstInvalid);
      return;
    }

    if (!expiryCheck.utcIso || createMutation.isPending) return;

    createMutation.mutate({
      email: email.trim(),
      role: role as InviteRole,
      departmentId: roleRule.showDepartment ? departmentId : undefined,
      teamId: roleRule.showTeam && teamId ? teamId : undefined,
      expiresAt: expiryCheck.utcIso,
    });
  };

  const invitations = invitationsQuery.data?.items ?? [];
  const total = invitationsQuery.data?.total ?? 0;

  if (permissions && !canRead && !canCreate) {
    return (
      <AppShell breadcrumb={['Administration', 'Invitations']}>
        <ForbiddenState />
      </AppShell>
    );
  }

  return (
    <AppShell breadcrumb={['Administration', 'Invitations']}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Invitations</h1>
          <p className="font-body text-body-sm text-text-secondary mt-0.5">
            Invite employees and leaders to join WMP with assigned roles, departments, and EAT expiration times.
          </p>
        </div>
        <span className="px-2.5 py-1 rounded bg-surface-subtle border border-border font-mono text-mono-sm text-text-secondary">
          EAT · UTC+3
        </span>
      </div>

      {canCreate && (
        <section className="bg-surface border border-border rounded-md p-gutter-md flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <MailPlus className="w-4 h-4 text-primary" />
            <h2 className="font-title text-title-md text-on-surface">Send Invitation</h2>
          </div>

          {formError && (
            <div
              role="alert"
              className="p-3 rounded border border-danger bg-danger-tint text-on-danger-tint font-label text-label-md flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <form noValidate onSubmit={handleCreateSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
            <div className="md:col-span-4">
              <label htmlFor="inv-email" className="block font-label text-label-sm text-on-surface mb-1">
                Email <span className="text-danger">*</span>
              </label>
              <input
                ref={emailRef}
                id="inv-email"
                type="email"
                required
                value={email}
                aria-invalid={Boolean(visibleFieldErrors.email)}
                aria-describedby={visibleFieldErrors.email ? 'inv-email-error' : undefined}
                onBlur={() => setTouched((p) => ({ ...p, email: true }))}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setServerFieldErrors((p) => ({ ...p, email: undefined }));
                }}
                placeholder="colleague@simbatech.et"
                className={`w-full h-9 px-3 rounded border bg-surface text-body-sm focus:outline-none focus:ring-2 ${
                  visibleFieldErrors.email
                    ? 'border-danger focus:border-danger focus:ring-danger/30'
                    : 'border-border-strong focus:border-primary focus:ring-primary/30'
                }`}
              />
              {visibleFieldErrors.email && (
                <p id="inv-email-error" className="mt-1 text-label-sm text-danger">
                  {visibleFieldErrors.email}
                </p>
              )}
            </div>

            <div className="md:col-span-4">
              <label htmlFor="inv-role" className="block font-label text-label-sm text-on-surface mb-1">
                Role <span className="text-danger">*</span>
              </label>
              <select
                ref={roleRef}
                id="inv-role"
                required
                value={role}
                aria-invalid={Boolean(visibleFieldErrors.role)}
                aria-describedby={visibleFieldErrors.role ? 'inv-role-error' : 'inv-role-hint'}
                onBlur={() => setTouched((p) => ({ ...p, role: true }))}
                onChange={(e) => handleRoleChange(e.target.value)}
                className={`w-full h-9 px-2.5 rounded border bg-surface text-body-sm focus:outline-none focus:ring-2 ${
                  visibleFieldErrors.role
                    ? 'border-danger focus:border-danger focus:ring-danger/30'
                    : 'border-border-strong focus:border-primary focus:ring-primary/30'
                }`}
              >
                {allowedRoles.map((r) => (
                  <option key={r} value={r}>
                    {INVITE_ROLE_LABELS[r] ?? r} — {INVITE_ROLE_DESCRIPTIONS[r] ?? ''}
                  </option>
                ))}
              </select>
              {visibleFieldErrors.role ? (
                <p id="inv-role-error" className="mt-1 text-label-sm text-danger">
                  {visibleFieldErrors.role}
                </p>
              ) : (
                <p id="inv-role-hint" className="mt-1 text-label-sm text-text-secondary">
                  {INVITE_ROLE_LABELS[role] ?? role}: {INVITE_ROLE_DESCRIPTIONS[role] ?? ''}
                </p>
              )}
            </div>

            {roleRule.showDepartment && (
              <div className="md:col-span-4">
                <SearchableCombobox
                  id="inv-department"
                  inputRef={departmentRef}
                  label="Department"
                  required={roleRule.requireDepartment}
                  placeholder="Search departments..."
                  options={departmentOptions}
                  value={departmentId}
                  disabled={!orgScoped && availableDepartments.length <= 1 && Boolean(departmentId)}
                  loading={departmentsQuery.isLoading}
                  loadingMessage="Loading departments..."
                  error={
                    departmentsQuery.isError
                      ? departmentsQuery.error instanceof ApiClientError
                        ? departmentsQuery.error.title
                        : 'Could not load departments.'
                      : null
                  }
                  onRetry={() => {
                    void departmentsQuery.refetch();
                  }}
                  emptyMessage="No departments yet"
                  validationError={visibleFieldErrors.departmentId}
                  onBlur={() => setTouched((p) => ({ ...p, departmentId: true }))}
                  onChange={(nextDeptId) => {
                    setDepartmentId(nextDeptId);
                    setTeamId('');
                    setTouched((p) => ({ ...p, departmentId: true, teamId: false }));
                    setServerFieldErrors((p) => ({
                      ...p,
                      departmentId: undefined,
                      teamId: undefined,
                    }));
                  }}
                />
              </div>
            )}

            {roleRule.showTeam && (
              <div className="md:col-span-4">
                <SearchableCombobox
                  id="inv-team"
                  inputRef={teamRef}
                  label={roleRule.requireTeam ? 'Team' : 'Team (optional)'}
                  required={roleRule.requireTeam}
                  placeholder={departmentId ? 'Search teams...' : 'Select a department first'}
                  options={teamOptions}
                  value={teamId}
                  disabled={!departmentId}
                  allowClear={!roleRule.requireTeam}
                  clearLabel="Clear team selection"
                  loading={teamsQuery.isLoading}
                  loadingMessage="Loading teams..."
                  error={
                    teamsQuery.isError
                      ? teamsQuery.error instanceof ApiClientError
                        ? teamsQuery.error.title
                        : 'Could not load teams.'
                      : null
                  }
                  onRetry={() => {
                    void teamsQuery.refetch();
                  }}
                  emptyMessage="No teams yet"
                  validationError={visibleFieldErrors.teamId}
                  onBlur={() => setTouched((p) => ({ ...p, teamId: true }))}
                  onChange={(nextTeamId) => {
                    setTeamId(nextTeamId);
                    setTouched((p) => ({ ...p, teamId: true }));
                    setServerFieldErrors((p) => ({ ...p, teamId: undefined }));
                  }}
                />
              </div>
            )}

            <div className="md:col-span-4">
              <label htmlFor="inv-expires-date" className="block font-label text-label-sm text-on-surface mb-1">
                Expires at date (EAT) <span className="text-danger">*</span>
              </label>
              <input
                ref={expiresDateRef}
                id="inv-expires-date"
                type="date"
                required
                value={expiresDate}
                onChange={(e) => {
                  setExpiresDate(e.target.value);
                  setServerFieldErrors((p) => ({ ...p, expiresAt: undefined }));
                }}
                className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
              />
            </div>

            <div className="md:col-span-3">
              <label htmlFor="inv-expires-time" className="block font-label text-label-sm text-on-surface mb-1">
                Expires at time (EAT) <span className="text-danger">*</span>
              </label>
              <input
                id="inv-expires-time"
                type="time"
                required
                value={expiresTime}
                onChange={(e) => {
                  setExpiresTime(e.target.value);
                  setServerFieldErrors((p) => ({ ...p, expiresAt: undefined }));
                }}
                className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
              />
            </div>

            <div className="md:col-span-12 flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="text-label-sm text-danger">
                {visibleFieldErrors.expiresAt ?? ''}
              </span>
              <button
                type="submit"
                disabled={createMutation.isPending || !isFormValid}
                className="h-9 px-4 rounded bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-50 font-label text-label-md inline-flex items-center gap-1.5 shrink-0 focus:outline-none focus:ring-2 focus:ring-primary/40"
              >
                <Send className="w-3.5 h-3.5" />
                {createMutation.isPending ? 'Sending...' : 'Send Invite'}
              </button>
            </div>
          </form>
        </section>
      )}

      {canRead && (
        <>
          <div className="bg-surface border border-border rounded-md p-3 flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search invited email..."
                className="w-full h-9 pl-9 pr-3 rounded border border-border-strong bg-surface text-body-sm"
              />
            </div>
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
            >
              <option value="">All statuses</option>
              <option value="PENDING">Pending</option>
              <option value="ACCEPTED">Accepted</option>
              <option value="EXPIRED">Expired</option>
              <option value="REVOKED">Revoked</option>
            </select>
          </div>

          {invitationsQuery.isLoading ? (
            <LoadingState message="Loading invitations..." />
          ) : invitationsQuery.isError ? (
            <div
              role="alert"
              className="p-4 rounded border border-danger bg-danger-tint text-on-danger-tint font-label text-label-md"
            >
              {invitationsQuery.error instanceof ApiClientError
                ? invitationsQuery.error.title
                : 'Unable to load invitations.'}
            </div>
          ) : invitations.length === 0 ? (
            <EmptyState
              title="No invitations found"
              description="Send an invitation above or adjust your status and email filters."
            />
          ) : (
            <section className="bg-surface border border-border rounded-md overflow-x-auto">
              <table className="w-full min-w-[780px] text-left border-collapse">
                <thead className="bg-surface-subtle border-b border-border">
                  <tr>
                    <th className="px-4 py-2.5 font-label text-label-sm text-text-secondary uppercase">Email</th>
                    <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Role</th>
                    <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Department / Team</th>
                    <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Status</th>
                    <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Expires (EAT)</th>
                    <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-body-sm">
                  {invitations.map((inv) => {
                    const statusUpper = (inv.status ?? 'PENDING').toUpperCase();
                    const canAction = statusUpper === 'PENDING' || statusUpper === 'EXPIRED';
                    return (
                      <tr key={inv.id}>
                        <td className="px-4 py-3 font-title text-title-sm text-on-surface">
                          {inv.email}
                        </td>
                        <td className="px-3 py-3">
                          <RoleBadge role={inv.role} />
                        </td>
                        <td className="px-3 py-3 text-text-secondary">
                          <span>{inv.departmentName || '—'}</span>
                          {inv.teamName && (
                            <span className="text-text-muted"> · {inv.teamName}</span>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <InvitationStatusBadge status={inv.status} />
                        </td>
                        <td className="px-3 py-3 font-mono text-mono-sm text-text-secondary whitespace-nowrap">
                          {formatTimestampAddis(inv.expiresAt)}
                        </td>
                        <td className="px-3 py-3">
                          {canAction && (canUpdate || canDelete) ? (
                            <div className="flex items-center gap-1.5">
                              {canUpdate && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextDef = getDefaultInviteExpiryAddis(7);
                                    setResendTarget(inv);
                                    setResendDate(nextDef.date);
                                    setResendTime(nextDef.time);
                                    setResendError(null);
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-border-strong hover:bg-surface-subtle font-label text-label-sm"
                                >
                                  <RefreshCw className="w-3 h-3" />
                                  Resend
                                </button>
                              )}
                              {canDelete && (
                                <button
                                  type="button"
                                  onClick={() => setRevokeTarget(inv)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-border-strong hover:border-danger hover:text-danger font-label text-label-sm"
                                >
                                  <Ban className="w-3 h-3" />
                                  Revoke
                                </button>
                              )}
                            </div>
                          ) : (
                            <span className="text-text-muted text-label-sm">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              <div className="px-4 py-3 border-t border-border flex items-center justify-between text-label-sm text-text-secondary">
                <span className="tabular-nums">Total: {total}</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-2.5 py-1 rounded border border-border-strong disabled:opacity-50"
                  >
                    Previous
                  </button>
                  <span className="tabular-nums">Page {page}</span>
                  <button
                    type="button"
                    disabled={page * 20 >= total}
                    onClick={() => setPage((p) => p + 1)}
                    className="px-2.5 py-1 rounded border border-border-strong disabled:opacity-50"
                  >
                    Next
                  </button>
                </div>
              </div>
            </section>
          )}
        </>
      )}

      {/* Resend Modal */}
      {resendTarget && (
        <div className="fixed inset-0 z-50 bg-on-background/30 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-3">
            <h2 className="font-headline text-headline-md text-on-surface">
              Resend invitation
            </h2>
            <p className="font-body text-body-sm text-text-secondary">
              Choose a new expiration date and time (EAT) for <strong>{resendTarget.email}</strong>.
            </p>

            {resendError && (
              <div
                role="alert"
                className="p-2.5 rounded border border-danger bg-danger-tint text-on-danger-tint font-label text-label-sm"
              >
                {resendError}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="resend-date" className="block font-label text-label-sm mb-1">
                  New date (EAT)
                </label>
                <input
                  id="resend-date"
                  type="date"
                  value={resendDate}
                  onChange={(e) => setResendDate(e.target.value)}
                  className="w-full h-9 px-2.5 rounded border border-border-strong text-body-sm"
                />
              </div>
              <div>
                <label htmlFor="resend-time" className="block font-label text-label-sm mb-1">
                  New time (EAT)
                </label>
                <input
                  id="resend-time"
                  type="time"
                  value={resendTime}
                  onChange={(e) => setResendTime(e.target.value)}
                  className="w-full h-9 px-2.5 rounded border border-border-strong text-body-sm"
                />
              </div>
            </div>

            {!resendExpiryCheck.valid && (
              <p className="text-label-sm text-danger">{resendExpiryCheck.error}</p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setResendTarget(null)}
                className="h-9 px-3 rounded border border-border-strong"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={resendMutation.isPending || !resendExpiryCheck.valid}
                onClick={() => {
                  if (!resendTarget.id || !resendExpiryCheck.utcIso) return;
                  resendMutation.mutate({
                    id: resendTarget.id,
                    expiresAt: resendExpiryCheck.utcIso,
                  });
                }}
                className="h-9 px-4 rounded bg-primary text-on-primary disabled:opacity-50 font-label text-label-md"
              >
                {resendMutation.isPending ? 'Resending...' : 'Confirm Resend'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Revoke Confirmation Dialog */}
      {revokeTarget && (
        <div className="fixed inset-0 z-50 bg-on-background/30 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-3">
            <h2 className="font-headline text-headline-md text-on-surface">
              Revoke invitation?
            </h2>
            <p className="font-body text-body-sm text-text-secondary">
              Revoking the invitation for <strong>{revokeTarget.email}</strong> immediately invalidates their onboarding link.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRevokeTarget(null)}
                className="h-9 px-3 rounded border border-border-strong"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={revokeMutation.isPending}
                onClick={() => revokeTarget.id && revokeMutation.mutate(revokeTarget.id)}
                className="h-9 px-4 rounded bg-danger text-on-danger disabled:opacity-50 font-label text-label-md"
              >
                {revokeMutation.isPending ? 'Revoking...' : 'Confirm Revoke'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
