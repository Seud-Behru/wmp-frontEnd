'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Circle,
  Edit3,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { ForbiddenState } from '@/components/feedback/ForbiddenState';
import { AppShell } from '@/components/layout/AppShell';
import { SearchableCombobox, type ComboboxOption } from '@/components/ui/SearchableCombobox';
import { ApiClientError } from '@/lib/api/client';
import { orgApi } from '@/lib/api/org';
import { projectsApi } from '@/lib/api/projects';
import { tasksApi } from '@/lib/api/tasks';
import { worklogsApi } from '@/lib/api/worklogs';
import { penaltiesApi, type PenaltyPolicy } from '@/lib/api/penalties';
import { queryKeys } from '@/lib/api/queryKeys';
import { usersApi } from '@/lib/api/users';
import {
  canManagePenaltyPolicies,
  isDepartmentHeadScoped,
  isOwnerOrAdmin,
} from '@/lib/auth/permissions';
import { useAuthSession } from '@/lib/auth/tokenStore';
import { useFeedbackStore } from '@/lib/feedback/feedbackStore';
import { formatTimestampAddis } from '@/lib/utils/dates';

type PolicyScopeType = 'ORG' | 'DEPARTMENT' | 'TEAM' | 'USER' | 'PROJECT' | 'TASK' | 'ACTIVITY';
type PersonTargetScope = 'ALL' | 'PROJECT' | 'TASK';

interface PolicyFieldErrors {
  name?: string;
  amount?: string;
  graceHours?: string;
  maxPenalty?: string;
  appliesToId?: string;
  personProjectId?: string;
  personTaskId?: string;
}

const SCOPE_LABELS: Record<PolicyScopeType, string> = {
  ORG: 'Organization',
  DEPARTMENT: 'Department',
  TEAM: 'Team',
  USER: 'Individual (Person)',
  PROJECT: 'Project',
  TASK: 'Task',
  ACTIVITY: 'Activity',
};

function normalizeScopeType(raw?: string): PolicyScopeType {
  const upper = (raw ?? 'ORG').toUpperCase();
  if (
    upper === 'DEPARTMENT' ||
    upper === 'TEAM' ||
    upper === 'USER' ||
    upper === 'PROJECT' ||
    upper === 'TASK' ||
    upper === 'ACTIVITY'
  ) {
    return upper;
  }
  return 'ORG';
}

function validatePolicyFields(values: {
  name: string;
  amount: string;
  graceHours: string;
  maxPenalty: string;
  appliesToType: PolicyScopeType;
  appliesToId: string;
  personTargetScope: PersonTargetScope;
  personProjectId: string;
  personTaskId: string;
}): PolicyFieldErrors {
  const errors: PolicyFieldErrors = {};

  if (values.name.trim().length < 2) {
    errors.name = 'Policy name must be at least 2 characters.';
  }

  const amt = Number(values.amount);
  if (!values.amount.trim() || Number.isNaN(amt) || amt < 0) {
    errors.amount = 'Penalty amount must be 0 or greater.';
  }

  const gh = Number(values.graceHours);
  if (!values.graceHours.trim() || Number.isNaN(gh) || gh < 0 || !Number.isInteger(gh)) {
    errors.graceHours = 'Grace hours must be a whole number (0 or greater).';
  }

  if (values.maxPenalty.trim()) {
    const mx = Number(values.maxPenalty);
    if (Number.isNaN(mx) || mx < 0) {
      errors.maxPenalty = 'Maximum penalty must be 0 or greater.';
    } else if (!Number.isNaN(amt) && mx < amt) {
      errors.maxPenalty = 'Maximum penalty must be greater than or equal to the amount.';
    }
  }

  if (values.appliesToType !== 'ORG' && !values.appliesToId.trim()) {
    if (values.appliesToType === 'DEPARTMENT') {
      errors.appliesToId = 'Select a department.';
    } else if (values.appliesToType === 'TEAM') {
      errors.appliesToId = 'Select a team.';
    } else if (values.appliesToType === 'PROJECT') {
      errors.appliesToId = 'Select a project.';
    } else if (values.appliesToType === 'TASK') {
      errors.appliesToId = 'Select a task.';
    } else if (values.appliesToType === 'ACTIVITY') {
      errors.appliesToId = 'Select an activity.';
    } else {
      errors.appliesToId = 'Select an individual.';
    }
  }

  if (values.appliesToType === 'USER' && values.appliesToId.trim()) {
    if (values.personTargetScope === 'PROJECT' && !values.personProjectId.trim()) {
      errors.personProjectId = 'Select a project assigned to this person.';
    }
    if (values.personTargetScope === 'TASK' && !values.personTaskId.trim()) {
      errors.personTaskId = 'Select a task assigned to this person.';
    }
  }

  return errors;
}

export default function AdminPenaltyPoliciesPage() {
  const queryClient = useQueryClient();
  const authUser = useAuthSession((s) => s.user);
  const permissions = useAuthSession((s) => s.permissions);
  const pushToast = useFeedbackStore((s) => s.pushToast);

  const canManagePolicies = canManagePenaltyPolicies(permissions);
  const isOrgScopedManager =
    isOwnerOrAdmin(permissions) || !isDepartmentHeadScoped(permissions);
  const isDeptHeadOnly = Boolean(permissions) && !isOrgScopedManager;

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PenaltyPolicy | null>(null);
  const [name, setName] = useState('');
  const [mode, setMode] = useState('FLAT');
  const [amount, setAmount] = useState('5');
  const [graceHours, setGraceHours] = useState('0');
  const [maxPenalty, setMaxPenalty] = useState('');
  const [appliesToType, setAppliesToType] = useState<PolicyScopeType>('ORG');
  const [appliesToId, setAppliesToId] = useState('');
  const [selectedTargetName, setSelectedTargetName] = useState('');
  const [personTargetScope, setPersonTargetScope] = useState<PersonTargetScope>('ALL');
  const [personProjectId, setPersonProjectId] = useState('');
  const [personProjectName, setPersonProjectName] = useState('');
  const [personTaskId, setPersonTaskId] = useState('');
  const [personTaskTitle, setPersonTaskTitle] = useState('');
  const [active, setActive] = useState(false);

  const [userSearch, setUserSearch] = useState('');
  const [debouncedUserSearch, setDebouncedUserSearch] = useState('');
  const [useServerUserSearch, setUseServerUserSearch] = useState(false);

  const [touched, setTouched] = useState<Record<keyof PolicyFieldErrors, boolean>>({
    name: false,
    amount: false,
    graceHours: false,
    maxPenalty: false,
    appliesToId: false,
    personProjectId: false,
    personTaskId: false,
  });
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [serverFieldErrors, setServerFieldErrors] = useState<PolicyFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [conflictNotice, setConflictNotice] = useState<string | null>(null);

  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const amountInputRef = useRef<HTMLInputElement | null>(null);
  const graceInputRef = useRef<HTMLInputElement | null>(null);
  const maxInputRef = useRef<HTMLInputElement | null>(null);
  const targetComboboxRef = useRef<HTMLInputElement | null>(null);
  const personProjectComboboxRef = useRef<HTMLInputElement | null>(null);
  const personTaskComboboxRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedUserSearch(userSearch.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [userSearch]);

  const policiesQuery = useQuery({
    queryKey: queryKeys.penaltyPolicies({ page: 1, pageSize: 50 }),
    queryFn: () => penaltiesApi.listPolicies({ page: 1, pageSize: 50 }),
    enabled: canManagePolicies,
    retry: false,
  });

  const needsDepartments =
    modalOpen &&
    (appliesToType === 'DEPARTMENT' ||
      appliesToType === 'TEAM' ||
      (isDeptHeadOnly && appliesToType === 'USER'));

  const departmentsQuery = useQuery({
    queryKey: queryKeys.departments({ page: 1, pageSize: 100 }),
    queryFn: () => orgApi.listDepartments({ page: 1, pageSize: 100 }),
    enabled: canManagePolicies && needsDepartments,
    retry: false,
  });

  const managedDeptIds = useMemo(() => {
    const ids = new Set<string>();
    for (const r of permissions?.roles ?? []) {
      const scope = (r.scopeType ?? '').trim().toUpperCase();
      if ((scope === 'DEPARTMENT' || scope === 'DEPT') && r.scopeId) {
        ids.add(r.scopeId);
      }
    }
    for (const dept of departmentsQuery.data?.items ?? []) {
      if (dept.id && authUser?.id && dept.headId === authUser.id) {
        ids.add(dept.id);
      }
    }
    return Array.from(ids);
  }, [permissions, departmentsQuery.data, authUser?.id]);

  const managedDeptIdSet = useMemo(() => new Set(managedDeptIds), [managedDeptIds]);

  const activeDepartments = useMemo(() => {
    const all = (departmentsQuery.data?.items ?? []).filter((d) => !d.archivedAt);
    if (!isDeptHeadOnly) return all;
    return all.filter((d) => d.id && managedDeptIdSet.has(d.id));
  }, [departmentsQuery.data, isDeptHeadOnly, managedDeptIdSet]);

  const deptNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of departmentsQuery.data?.items ?? []) {
      if (d.id && d.name) map.set(d.id, d.name);
    }
    return map;
  }, [departmentsQuery.data]);

  const singleManagedDeptId =
    isDeptHeadOnly && managedDeptIds.length === 1 ? managedDeptIds[0] : undefined;

  const teamsQuery = useQuery({
    queryKey: queryKeys.teams({
      departmentId: singleManagedDeptId ?? '',
      page: 1,
      pageSize: 100,
    }),
    queryFn: () =>
      orgApi.listTeams({
        departmentId: singleManagedDeptId,
        page: 1,
        pageSize: 100,
      }),
    enabled: canManagePolicies && modalOpen && appliesToType === 'TEAM',
    retry: false,
  });

  const activeTeams = useMemo(() => {
    const all = (teamsQuery.data?.items ?? []).filter((t) => !t.archivedAt);
    if (!isDeptHeadOnly) return all;
    return all.filter((t) => t.departmentId && managedDeptIdSet.has(t.departmentId));
  }, [teamsQuery.data, isDeptHeadOnly, managedDeptIdSet]);

  const usersQuery = useQuery({
    queryKey: queryKeys.users({
      status: 'ACTIVE',
      q: useServerUserSearch ? debouncedUserSearch : '',
      page: 1,
      pageSize: 50,
    }),
    queryFn: () =>
      usersApi.list({
        status: 'ACTIVE',
        q: useServerUserSearch && debouncedUserSearch ? debouncedUserSearch : undefined,
        page: 1,
        pageSize: 50,
      }),
    enabled: canManagePolicies && modalOpen && appliesToType === 'USER' && !isDeptHeadOnly,
    retry: false,
  });

  useEffect(() => {
    const total = usersQuery.data?.total ?? 0;
    const count = usersQuery.data?.items?.length ?? 0;
    if (total > count || total > 50) {
      setUseServerUserSearch(true);
    }
  }, [usersQuery.data]);

  const deptMembersQuery = useQuery({
    queryKey: ['departments', 'members', ...managedDeptIds],
    queryFn: async () => {
      const pages = await Promise.all(
        managedDeptIds.map((id) => orgApi.listUnitMembers('departments', id))
      );
      const seen = new Map<string, ComboboxOption>();
      for (const page of pages) {
        for (const member of page.items ?? []) {
          const uid = member.userId;
          if (!uid || seen.has(uid)) continue;
          if (member.status && member.status.toUpperCase() !== 'ACTIVE') continue;
          seen.set(uid, {
            id: uid,
            label: member.fullName || member.email || 'Active member',
            secondaryText: member.email,
            metaText: member.jobTitle || undefined,
          });
        }
      }
      return Array.from(seen.values());
    },
    enabled:
      canManagePolicies &&
      modalOpen &&
      appliesToType === 'USER' &&
      isDeptHeadOnly &&
      managedDeptIds.length > 0,
    retry: false,
  });

  const hasSelectedPerson = appliesToType === 'USER' && Boolean(appliesToId.trim());

  const projectsQuery = useQuery({
    queryKey: queryKeys.projects({ page: 1, pageSize: 100 }),
    queryFn: () => projectsApi.list({ page: 1, pageSize: 100 }),
    enabled:
      canManagePolicies &&
      modalOpen &&
      (appliesToType === 'PROJECT' || appliesToType === 'TASK' || hasSelectedPerson),
    retry: false,
  });

  const tasksQuery = useQuery({
    queryKey: queryKeys.tasks({ page: 1, pageSize: 100 }),
    queryFn: () => tasksApi.list({ page: 1, pageSize: 100 }),
    enabled:
      canManagePolicies &&
      modalOpen &&
      (appliesToType === 'TASK' || hasSelectedPerson),
    retry: false,
  });

  const activeProjects = useMemo(
    () => (projectsQuery.data?.items ?? []).filter((p) => Boolean(p.id) && !p.archivedAt),
    [projectsQuery.data]
  );

  const projectById = useMemo(() => {
    const map = new Map<string, { name: string; key?: string }>();
    for (const p of activeProjects) {
      if (p.id) {
        map.set(p.id, { name: p.name || 'Unnamed project', key: p.key });
      }
    }
    return map;
  }, [activeProjects]);

  const activeProjectIdsKey = useMemo(
    () => activeProjects.map((p) => p.id!).join(','),
    [activeProjects]
  );

  const personProjectMembershipsQuery = useQuery({
    queryKey: ['penalty-policies', 'person-projects', appliesToId, activeProjectIdsKey],
    queryFn: async () => {
      const results = await Promise.all(
        activeProjects.map(async (p) => {
          try {
            const page = await projectsApi.listMembers(p.id!);
            const isMember = (page.items ?? []).some((m) => m.userId === appliesToId);
            return isMember ? p.id! : null;
          } catch {
            return null;
          }
        })
      );
      return results.filter((id): id is string => Boolean(id));
    },
    enabled: canManagePolicies && modalOpen && hasSelectedPerson && activeProjects.length > 0,
    retry: false,
  });

  const assignedTasksForPerson = useMemo(() => {
    if (!hasSelectedPerson) return [];
    return (tasksQuery.data?.items ?? []).filter(
      (t) =>
        Boolean(t.id) &&
        !t.archivedAt &&
        (t.assignees ?? []).some(
          (a) => a.userId === appliesToId && !a.withdrawnAt && a.status !== 'WITHDRAWN'
        )
    );
  }, [hasSelectedPerson, tasksQuery.data, appliesToId]);

  const assignedProjectsForPerson = useMemo(() => {
    if (!hasSelectedPerson) return [];
    const memberSet = new Set(personProjectMembershipsQuery.data ?? []);
    const taskProjectIds = new Set(
      assignedTasksForPerson.map((t) => t.projectId).filter((id): id is string => Boolean(id))
    );
    return activeProjects.filter(
      (p) =>
        p.ownerId === appliesToId || memberSet.has(p.id!) || taskProjectIds.has(p.id!)
    );
  }, [hasSelectedPerson, activeProjects, personProjectMembershipsQuery.data, assignedTasksForPerson, appliesToId]);

  const personProjectOptions = useMemo<ComboboxOption[]>(() => {
    return assignedProjectsForPerson.map((p) => {
      const taskCount = assignedTasksForPerson.filter((t) => t.projectId === p.id).length;
      const roleNote =
        p.ownerId === appliesToId
          ? 'Project owner'
          : taskCount > 0
          ? `${taskCount} assigned task${taskCount === 1 ? '' : 's'}`
          : 'Project member';
      return {
        id: p.id!,
        label: p.name || 'Unnamed project',
        secondaryText: p.key ? `Key: ${p.key}` : undefined,
        metaText: roleNote,
      };
    });
  }, [assignedProjectsForPerson, assignedTasksForPerson, appliesToId]);

  const personTaskOptions = useMemo<ComboboxOption[]>(() => {
    const filteredTasks =
      personTargetScope === 'TASK' && personProjectId
        ? assignedTasksForPerson.filter((t) => t.projectId === personProjectId)
        : assignedTasksForPerson;

    return filteredTasks.map((t) => {
      const proj = t.projectId ? projectById.get(t.projectId) : undefined;
      const projText = proj ? (proj.key ? `${proj.key} (${proj.name})` : proj.name) : undefined;
      return {
        id: t.id!,
        label: t.title || 'Unnamed task',
        secondaryText: [t.key, projText].filter(Boolean).join(' · ') || undefined,
        metaText:
          [t.status, t.dueDate ? `Due ${t.dueDate.slice(0, 10)}` : undefined]
            .filter(Boolean)
            .join(' · ') || undefined,
      };
    });
  }, [assignedTasksForPerson, personTargetScope, personProjectId, projectById]);

  const worklogsQuery = useQuery({
    queryKey: ['worklogs', 'policy-target', { page: 1, pageSize: 100 }],
    queryFn: () => worklogsApi.list({ page: 1, pageSize: 100 }),
    enabled: canManagePolicies && modalOpen && appliesToType === 'ACTIVITY',
    retry: false,
  });

  const targetOptions = useMemo<ComboboxOption[]>(() => {
    if (appliesToType === 'DEPARTMENT') {
      return activeDepartments
        .filter((d) => Boolean(d.id))
        .map((d) => ({
          id: d.id!,
          label: d.name || 'Unnamed department',
          secondaryText: d.headName ? `Head: ${d.headName}` : undefined,
        }));
    }
    if (appliesToType === 'TEAM') {
      return activeTeams
        .filter((t) => Boolean(t.id))
        .map((t) => ({
          id: t.id!,
          label: t.name || 'Unnamed team',
          secondaryText: t.departmentId ? deptNameById.get(t.departmentId) : undefined,
        }));
    }
    if (appliesToType === 'USER') {
      if (isDeptHeadOnly) {
        return deptMembersQuery.data ?? [];
      }
      return (usersQuery.data?.items ?? [])
        .filter((u) => Boolean(u.id) && (!u.status || u.status.toUpperCase() === 'ACTIVE'))
        .map((u) => {
          const roleVal = (u as { role?: string }).role;
          return {
            id: u.id!,
            label: u.fullName || u.email || 'Active user',
            secondaryText: u.email,
            metaText: roleVal || u.jobTitle || undefined,
          };
        });
    }
    if (appliesToType === 'PROJECT') {
      return (projectsQuery.data?.items ?? [])
        .filter((p) => Boolean(p.id))
        .map((p) => ({
          id: p.id!,
          label: p.name || 'Unnamed project',
          secondaryText: p.key ? `Key: ${p.key}` : undefined,
        }));
    }
    if (appliesToType === 'TASK') {
      return (tasksQuery.data?.items ?? [])
        .filter((t) => Boolean(t.id))
        .map((t) => ({
          id: t.id!,
          label: t.title || 'Unnamed task',
          secondaryText: t.key ? `Key: ${t.key}` : undefined,
        }));
    }
    if (appliesToType === 'ACTIVITY') {
      return (worklogsQuery.data?.items ?? [])
        .filter((w) => Boolean(w.id))
        .map((w) => ({
          id: w.id!,
          label: w.activity || 'Work Log activity',
          secondaryText: w.userName ? `${w.userName} · ${w.hours ?? 0}h` : undefined,
          metaText: w.logDate,
        }));
    }
    return [];
  }, [
    appliesToType,
    activeDepartments,
    activeTeams,
    deptNameById,
    isDeptHeadOnly,
    deptMembersQuery.data,
    usersQuery.data,
    projectsQuery.data,
    tasksQuery.data,
    worklogsQuery.data,
  ]);

  const targetPickerMeta = useMemo(() => {
    if (appliesToType === 'DEPARTMENT') {
      return {
        label: 'Department',
        placeholder: 'Search departments...',
        loading: departmentsQuery.isLoading,
        loadingMessage: 'Loading departments...',
        error: departmentsQuery.isError
          ? departmentsQuery.error instanceof ApiClientError
            ? departmentsQuery.error.title
            : 'Could not load departments.'
          : null,
        onRetry: () => {
          void departmentsQuery.refetch();
        },
        emptyMessage: 'No departments yet',
      };
    }
    if (appliesToType === 'TEAM') {
      return {
        label: 'Team',
        placeholder: 'Search teams...',
        loading: teamsQuery.isLoading,
        loadingMessage: 'Loading teams...',
        error: teamsQuery.isError
          ? teamsQuery.error instanceof ApiClientError
            ? teamsQuery.error.title
            : 'Could not load teams.'
          : null,
        onRetry: () => {
          void teamsQuery.refetch();
        },
        emptyMessage: 'No teams yet',
      };
    }
    if (appliesToType === 'PROJECT') {
      return {
        label: 'Project',
        placeholder: 'Search projects...',
        loading: projectsQuery.isLoading,
        loadingMessage: 'Loading projects...',
        error: projectsQuery.isError
          ? projectsQuery.error instanceof ApiClientError
            ? projectsQuery.error.title
            : 'Could not load projects.'
          : null,
        onRetry: () => void projectsQuery.refetch(),
        emptyMessage: 'No projects found',
      };
    }
    if (appliesToType === 'TASK') {
      return {
        label: 'Task',
        placeholder: 'Search tasks by title or key...',
        loading: tasksQuery.isLoading,
        loadingMessage: 'Loading tasks...',
        error: tasksQuery.isError
          ? tasksQuery.error instanceof ApiClientError
            ? tasksQuery.error.title
            : 'Could not load tasks.'
          : null,
        onRetry: () => void tasksQuery.refetch(),
        emptyMessage: 'No tasks found',
      };
    }
    if (appliesToType === 'ACTIVITY') {
      return {
        label: 'Activity',
        placeholder: 'Search activities or work logs...',
        loading: worklogsQuery.isLoading,
        loadingMessage: 'Loading activities...',
        error: worklogsQuery.isError
          ? worklogsQuery.error instanceof ApiClientError
            ? worklogsQuery.error.title
            : 'Could not load activities.'
          : null,
        onRetry: () => void worklogsQuery.refetch(),
        emptyMessage: 'No activities found',
      };
    }
    const loading = isDeptHeadOnly ? deptMembersQuery.isLoading : usersQuery.isLoading;
    const isErr = isDeptHeadOnly ? deptMembersQuery.isError : usersQuery.isError;
    const errObj = isDeptHeadOnly ? deptMembersQuery.error : usersQuery.error;
    return {
      label: 'Individual (Person)',
      placeholder: 'Search active users by name or email...',
      loading,
      loadingMessage: 'Loading active users...',
      error: isErr
        ? errObj instanceof ApiClientError
          ? errObj.title
          : 'Could not load active users.'
        : null,
      onRetry: () => {
        if (isDeptHeadOnly) void deptMembersQuery.refetch();
        else void usersQuery.refetch();
      },
      emptyMessage: 'No active users found',
    };
  }, [
    appliesToType,
    departmentsQuery,
    teamsQuery,
    projectsQuery,
    tasksQuery,
    worklogsQuery,
    isDeptHeadOnly,
    deptMembersQuery,
    usersQuery,
  ]);

  const resetValidationState = () => {
    setTouched({
      name: false,
      amount: false,
      graceHours: false,
      maxPenalty: false,
      appliesToId: false,
      personProjectId: false,
      personTaskId: false,
    });
    setSubmitAttempted(false);
    setServerFieldErrors({});
    setFormError(null);
    setConflictNotice(null);
  };

  const openCreateModal = () => {
    setEditing(null);
    setName('');
    setMode('FLAT');
    setAmount('5');
    setGraceHours('0');
    setMaxPenalty('');
    setAppliesToType(isDeptHeadOnly ? 'DEPARTMENT' : 'ORG');
    setAppliesToId('');
    setSelectedTargetName('');
    setPersonTargetScope('ALL');
    setPersonProjectId('');
    setPersonProjectName('');
    setPersonTaskId('');
    setPersonTaskTitle('');
    setActive(false);
    setUserSearch('');
    setDebouncedUserSearch('');
    setUseServerUserSearch(false);
    resetValidationState();
    setModalOpen(true);
  };

  const openEditModal = (policy: PenaltyPolicy) => {
    const scope = normalizeScopeType(policy.appliesToType);
    const targetId = scope === 'ORG' ? '' : policy.appliesToId ?? policy.targetUserId ?? '';
    const initialPersonScope: PersonTargetScope =
      scope === 'USER'
        ? policy.taskId
          ? 'TASK'
          : policy.projectId
          ? 'PROJECT'
          : 'ALL'
        : 'ALL';

    setEditing(policy);
    setName(policy.name ?? '');
    setMode(policy.mode ?? 'FLAT');
    setAmount(policy.amount !== undefined ? String(policy.amount) : '0');
    setGraceHours(policy.graceHours !== undefined ? String(policy.graceHours) : '0');
    setMaxPenalty(policy.maxPenalty !== undefined ? String(policy.maxPenalty) : '');
    setAppliesToType(scope);
    setAppliesToId(targetId);
    setSelectedTargetName(scope === 'ORG' ? '' : policy.targetName ?? '');
    setPersonTargetScope(initialPersonScope);
    setPersonProjectId(scope === 'USER' ? policy.projectId ?? '' : '');
    setPersonProjectName(scope === 'USER' ? policy.projectName ?? '' : '');
    setPersonTaskId(scope === 'USER' ? policy.taskId ?? '' : '');
    setPersonTaskTitle(scope === 'USER' ? policy.taskTitle ?? '' : '');
    setActive(Boolean(policy.active));
    setUserSearch('');
    setDebouncedUserSearch('');
    setUseServerUserSearch(false);
    resetValidationState();
    setModalOpen(true);
  };

  const handleScopeChange = (nextScope: PolicyScopeType) => {
    setAppliesToType(nextScope);
    setAppliesToId('');
    setSelectedTargetName('');
    setPersonTargetScope('ALL');
    setPersonProjectId('');
    setPersonProjectName('');
    setPersonTaskId('');
    setPersonTaskTitle('');
    setUserSearch('');
    setDebouncedUserSearch('');
    setTouched((prev) => ({
      ...prev,
      appliesToId: false,
      personProjectId: false,
      personTaskId: false,
    }));
    setServerFieldErrors((prev) => ({
      ...prev,
      appliesToId: undefined,
      personProjectId: undefined,
      personTaskId: undefined,
    }));
    setFormError(null);
  };

  const handlePersonTargetScopeChange = (nextPersonScope: PersonTargetScope) => {
    setPersonTargetScope(nextPersonScope);
    if (nextPersonScope === 'ALL') {
      setPersonProjectId('');
      setPersonProjectName('');
      setPersonTaskId('');
      setPersonTaskTitle('');
    } else if (nextPersonScope === 'PROJECT') {
      setPersonTaskId('');
      setPersonTaskTitle('');
    }
    setTouched((prev) => ({
      ...prev,
      personProjectId: false,
      personTaskId: false,
    }));
    setServerFieldErrors((prev) => ({
      ...prev,
      personProjectId: undefined,
      personTaskId: undefined,
    }));
    setFormError(null);
  };

  const clientValidationErrors = useMemo(
    () =>
      validatePolicyFields({
        name,
        amount,
        graceHours,
        maxPenalty,
        appliesToType,
        appliesToId,
        personTargetScope,
        personProjectId,
        personTaskId,
      }),
    [
      name,
      amount,
      graceHours,
      maxPenalty,
      appliesToType,
      appliesToId,
      personTargetScope,
      personProjectId,
      personTaskId,
    ]
  );

  const isFormValid = Object.keys(clientValidationErrors).length === 0;

  const visibleFieldErrors: PolicyFieldErrors = {
    name:
      serverFieldErrors.name ??
      (touched.name || submitAttempted ? clientValidationErrors.name : undefined),
    amount:
      serverFieldErrors.amount ??
      (touched.amount || submitAttempted ? clientValidationErrors.amount : undefined),
    graceHours:
      serverFieldErrors.graceHours ??
      (touched.graceHours || submitAttempted ? clientValidationErrors.graceHours : undefined),
    maxPenalty:
      serverFieldErrors.maxPenalty ??
      (touched.maxPenalty || submitAttempted ? clientValidationErrors.maxPenalty : undefined),
    appliesToId:
      serverFieldErrors.appliesToId ??
      (touched.appliesToId || submitAttempted ? clientValidationErrors.appliesToId : undefined),
    personProjectId:
      serverFieldErrors.personProjectId ??
      (touched.personProjectId || submitAttempted
        ? clientValidationErrors.personProjectId
        : undefined),
    personTaskId:
      serverFieldErrors.personTaskId ??
      (touched.personTaskId || submitAttempted ? clientValidationErrors.personTaskId : undefined),
  };

  const focusField = (field?: keyof PolicyFieldErrors) => {
    if (field === 'name') nameInputRef.current?.focus();
    else if (field === 'amount') amountInputRef.current?.focus();
    else if (field === 'graceHours') graceInputRef.current?.focus();
    else if (field === 'maxPenalty') maxInputRef.current?.focus();
    else if (field === 'appliesToId') targetComboboxRef.current?.focus();
    else if (field === 'personProjectId') personProjectComboboxRef.current?.focus();
    else if (field === 'personTaskId') personTaskComboboxRef.current?.focus();
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const parsedAmount = Number(amount);
      const parsedGrace = Math.trunc(Number(graceHours));
      const parsedMax = maxPenalty.trim() ? Number(maxPenalty) : undefined;
      const targetId = appliesToType === 'ORG' ? undefined : appliesToId.trim() || undefined;
      const targetUserId = appliesToType === 'USER' ? targetId : undefined;

      let projectId: string | undefined;
      let taskId: string | undefined;

      if (appliesToType === 'USER') {
        if (personTargetScope === 'PROJECT') {
          projectId = personProjectId.trim() || undefined;
        } else if (personTargetScope === 'TASK') {
          taskId = personTaskId.trim() || undefined;
          const pickedTask = assignedTasksForPerson.find((t) => t.id === taskId);
          projectId = pickedTask?.projectId || personProjectId.trim() || undefined;
        }
      } else if (appliesToType === 'PROJECT') {
        projectId = targetId;
      } else if (appliesToType === 'TASK') {
        taskId = targetId;
        const pickedTask = (tasksQuery.data?.items ?? []).find((t) => t.id === taskId);
        projectId = pickedTask?.projectId || undefined;
      }

      if (editing?.id) {
        return penaltiesApi.updatePolicy(editing.id, {
          name: name.trim(),
          mode,
          amount: parsedAmount,
          graceHours: parsedGrace,
          maxPenalty: parsedMax,
          appliesToType,
          appliesToId: targetId,
          targetUserId,
          projectId,
          taskId,
          active,
          version: editing.version,
        });
      }
      return penaltiesApi.createPolicy({
        name: name.trim(),
        mode,
        amount: parsedAmount,
        graceHours: parsedGrace,
        maxPenalty: parsedMax,
        appliesToType,
        appliesToId: targetId,
        targetUserId,
        projectId,
        taskId,
        active,
      });
    },
    onSuccess: () => {
      setModalOpen(false);
      setEditing(null);
      resetValidationState();
      queryClient.invalidateQueries({ queryKey: ['penalty-policies'] });
      pushToast({ kind: 'success', title: 'Penalty policy saved' });
    },
    onError: (err) => {
      if (err instanceof ApiClientError && err.status === 409) {
        setConflictNotice(err.title || 'This was changed by someone else. Reload?');
        return;
      }
      if (err instanceof ApiClientError) {
        const mapped: PolicyFieldErrors = {};
        if (err.fieldErrors) {
          if (err.fieldErrors.name) mapped.name = err.fieldErrors.name;
          if (err.fieldErrors.amount) mapped.amount = err.fieldErrors.amount;
          if (err.fieldErrors.graceHours) mapped.graceHours = err.fieldErrors.graceHours;
          if (err.fieldErrors.maxPenalty) mapped.maxPenalty = err.fieldErrors.maxPenalty;
          if (err.fieldErrors.projectId) mapped.personProjectId = err.fieldErrors.projectId;
          if (err.fieldErrors.taskId) mapped.personTaskId = err.fieldErrors.taskId;
          const targetMsg =
            err.fieldErrors.appliesToId ??
            err.fieldErrors.targetUserId ??
            err.fieldErrors.targetId;
          if (targetMsg) mapped.appliesToId = targetMsg;
        }
        setServerFieldErrors(mapped);
        setFormError(err.title || 'Could not save penalty policy.');
        const firstServerField = (
          [
            'name',
            'amount',
            'graceHours',
            'maxPenalty',
            'appliesToId',
            'personProjectId',
            'personTaskId',
          ] as const
        ).find((k) => Boolean(mapped[k]));
        if (firstServerField) {
          focusField(firstServerField);
        }
        return;
      }
      setFormError('Could not save penalty policy.');
    },
  });

  const policies = policiesQuery.data?.items ?? [];

  const availableScopes: PolicyScopeType[] = useMemo(() => {
    if (!isDeptHeadOnly) {
      return ['ORG', 'DEPARTMENT', 'TEAM', 'USER', 'PROJECT', 'TASK', 'ACTIVITY'];
    }
    if (editing && normalizeScopeType(editing.appliesToType) === 'ORG') {
      return ['ORG', 'DEPARTMENT', 'TEAM', 'USER', 'PROJECT', 'TASK', 'ACTIVITY'];
    }
    return ['DEPARTMENT', 'TEAM', 'USER', 'PROJECT', 'TASK', 'ACTIVITY'];
  }, [isDeptHeadOnly, editing]);

  if (permissions && !canManagePolicies) {
    return (
      <AppShell breadcrumb={['Administration', 'Penalty Policies']}>
        <ForbiddenState
          title="Administrator permission required"
          description="Only organization administrators can manage late-submission penalty policies."
          backHref="/my-penalties"
          backLabel="View My Penalties"
        />
      </AppShell>
    );
  }

  const handleSave = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitAttempted(true);
    setFormError(null);
    setConflictNotice(null);

    const firstInvalid = (
      [
        'name',
        'amount',
        'graceHours',
        'maxPenalty',
        'appliesToId',
        'personProjectId',
        'personTaskId',
      ] as const
    ).find((k) => Boolean(clientValidationErrors[k]));
    if (firstInvalid) {
      focusField(firstInvalid);
      return;
    }

    if (saveMutation.isPending) return;
    saveMutation.mutate();
  };

  return (
    <AppShell breadcrumb={['Administration', 'Penalty Policies']}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Penalty Policies</h1>
          <p className="font-body text-body-sm text-text-secondary mt-0.5">
            Configure late-submission calculation rules, grace windows, and caps across the organization.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="h-9 px-4 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md inline-flex items-center gap-1.5 focus:outline-none focus:ring-2 focus:ring-primary/40"
        >
          <Plus className="w-4 h-4" /> New Policy
        </button>
      </div>

      {/* Inactive policy warning */}
      <div
        role="status"
        className="p-3 rounded-md border border-warning bg-warning-tint text-on-warning-tint font-label text-label-md flex items-center gap-2"
      >
        <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>
          Important: A penalty policy only applies to late submissions once its <strong>Active</strong> toggle is enabled.
        </span>
      </div>

      {policiesQuery.isLoading ? (
        <LoadingState message="Loading penalty policies..." />
      ) : policiesQuery.isError ? (
        <EmptyState
          title="Could not load penalty policies"
          description={
            policiesQuery.error instanceof ApiClientError
              ? policiesQuery.error.title
              : 'An error occurred while loading penalty policies.'
          }
        />
      ) : policies.length === 0 ? (
        <EmptyState
          title="No penalty policies configured"
          description="Create a policy and turn Active ON when you are ready for automatic late-submission adjustments."
          action={
            <button
              type="button"
              onClick={openCreateModal}
              className="h-9 px-4 rounded bg-primary text-on-primary font-label text-label-md"
            >
              Create Policy
            </button>
          }
        />
      ) : (
        <section className="bg-surface border border-border rounded-md overflow-x-auto">
          <table className="w-full min-w-[780px] text-left border-collapse">
            <thead className="bg-surface-subtle border-b border-border">
              <tr>
                <th className="px-4 py-2.5 font-label text-label-sm text-text-secondary uppercase">Policy</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Mode</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Amount / Max</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Grace Hours</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Scope</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">State</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-body-sm">
              {policies.map((pol) => {
                const scopeCode = normalizeScopeType(pol.appliesToType);
                const targetName = pol.targetName?.trim();
                const scopeDisplay =
                  scopeCode === 'ORG'
                    ? `ORG${pol.isDefault ? ' (Default)' : ''}`
                    : targetName
                    ? `${scopeCode} · ${targetName}`
                    : scopeCode;
                const subScopeLabel =
                  scopeCode === 'USER'
                    ? pol.taskTitle || pol.taskId
                      ? `Task: ${pol.taskTitle ?? pol.taskId}${
                          pol.projectName ? ` (${pol.projectName})` : ''
                        }`
                      : pol.projectName || pol.projectId
                      ? `Project: ${pol.projectName ?? pol.projectId}`
                      : null
                    : null;

                return (
                  <tr key={pol.id} className="hover:bg-surface-subtle/50">
                    <td className="px-4 py-3">
                      <div className="font-title text-title-sm text-on-surface">{pol.name}</div>
                      <div className="font-mono text-label-sm text-text-muted">
                        v{pol.version ?? 1} · {formatTimestampAddis(pol.updatedAt ?? pol.createdAt)}
                      </div>
                    </td>
                    <td className="px-3 py-3 font-mono text-mono-sm">{pol.mode}</td>
                    <td className="px-3 py-3 font-mono text-mono-sm tabular-nums">
                      {pol.amount ?? 0}
                      {pol.maxPenalty !== undefined ? ` (max ${pol.maxPenalty})` : ''}
                    </td>
                    <td className="px-3 py-3 font-mono text-mono-sm tabular-nums">{pol.graceHours ?? 0}h</td>
                    <td className="px-3 py-3 font-label text-label-sm text-text-secondary">
                      <div>{scopeDisplay}</div>
                      {subScopeLabel && (
                        <div className="text-label-sm text-primary mt-0.5">{subScopeLabel}</div>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      {pol.active ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-success-tint text-on-success-tint font-label text-label-sm">
                          <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                          Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-surface-subtle text-text-secondary font-label text-label-sm">
                          <Circle className="w-3 h-3 shrink-0" aria-hidden="true" />
                          Inactive
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openEditModal(pol)}
                        className="h-8 px-2.5 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-sm inline-flex items-center gap-1 focus:outline-none focus:ring-2 focus:ring-primary/40"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> Edit
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}

      {/* Create / Edit Policy Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-on-background/30 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pol-modal-title"
        >
          <form
            noValidate
            onSubmit={handleSave}
            className="w-full max-w-lg bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-3 max-h-[90vh] overflow-y-auto"
          >
            <h2 id="pol-modal-title" className="font-headline text-headline-md text-on-surface">
              {editing ? `Edit Policy (v${editing.version ?? 1})` : 'Create Penalty Policy'}
            </h2>

            {conflictNotice && (
              <div
                role="alert"
                className="p-3 rounded border border-warning bg-warning-tint text-on-warning-tint font-label text-label-sm flex items-center justify-between gap-2"
              >
                <span>{conflictNotice}</span>
                <button
                  type="button"
                  onClick={() => {
                    setModalOpen(false);
                    policiesQuery.refetch();
                  }}
                  className="h-7 px-2.5 rounded bg-surface border border-border-strong text-on-surface inline-flex items-center gap-1"
                >
                  <RefreshCw className="w-3 h-3" /> Reload
                </button>
              </div>
            )}

            {formError && (
              <div
                role="alert"
                className="p-3 rounded border border-danger bg-danger-tint text-on-danger-tint font-label text-label-sm flex items-center gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div>
              <label htmlFor="pol-name" className="block font-label text-label-sm mb-1">
                Policy Name <span className="text-danger">*</span>
              </label>
              <input
                ref={nameInputRef}
                id="pol-name"
                type="text"
                value={name}
                aria-invalid={Boolean(visibleFieldErrors.name)}
                aria-describedby={visibleFieldErrors.name ? 'pol-name-error' : undefined}
                onBlur={() => setTouched((p) => ({ ...p, name: true }))}
                onChange={(e) => {
                  setName(e.target.value);
                  setServerFieldErrors((p) => ({ ...p, name: undefined }));
                }}
                placeholder="e.g., Standard Daily Late Policy"
                className={`w-full h-9 px-3 rounded border bg-surface text-body-sm focus:outline-none focus:ring-2 ${
                  visibleFieldErrors.name
                    ? 'border-danger focus:border-danger focus:ring-danger/30'
                    : 'border-border-strong focus:border-primary focus:ring-primary/30'
                }`}
              />
              {visibleFieldErrors.name && (
                <p id="pol-name-error" className="mt-1 text-label-sm text-danger">
                  {visibleFieldErrors.name}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="pol-mode" className="block font-label text-label-sm mb-1">
                  Mode
                </label>
                <select
                  id="pol-mode"
                  value={mode}
                  onChange={(e) => setMode(e.target.value)}
                  className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
                >
                  <option value="FLAT">FLAT</option>
                  <option value="PER_DAY">PER_DAY</option>
                  <option value="PERCENT">PERCENT</option>
                  <option value="FIXED">FIXED</option>
                </select>
              </div>
              <div>
                <label htmlFor="pol-amount" className="block font-label text-label-sm mb-1">
                  Amount <span className="text-danger">*</span>
                </label>
                <input
                  ref={amountInputRef}
                  id="pol-amount"
                  type="number"
                  step="0.5"
                  min="0"
                  value={amount}
                  aria-invalid={Boolean(visibleFieldErrors.amount)}
                  aria-describedby={visibleFieldErrors.amount ? 'pol-amount-error' : undefined}
                  onBlur={() => setTouched((p) => ({ ...p, amount: true }))}
                  onChange={(e) => {
                    setAmount(e.target.value);
                    setServerFieldErrors((p) => ({ ...p, amount: undefined }));
                  }}
                  className={`w-full h-9 px-2.5 rounded border bg-surface font-mono text-mono-sm focus:outline-none focus:ring-2 ${
                    visibleFieldErrors.amount
                      ? 'border-danger focus:border-danger focus:ring-danger/30'
                      : 'border-border-strong focus:border-primary focus:ring-primary/30'
                  }`}
                />
                {visibleFieldErrors.amount && (
                  <p id="pol-amount-error" className="mt-1 text-label-sm text-danger">
                    {visibleFieldErrors.amount}
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="pol-grace" className="block font-label text-label-sm mb-1">
                  Grace Hours <span className="text-danger">*</span>
                </label>
                <input
                  ref={graceInputRef}
                  id="pol-grace"
                  type="number"
                  step="1"
                  min="0"
                  value={graceHours}
                  aria-invalid={Boolean(visibleFieldErrors.graceHours)}
                  aria-describedby={visibleFieldErrors.graceHours ? 'pol-grace-error' : undefined}
                  onBlur={() => setTouched((p) => ({ ...p, graceHours: true }))}
                  onChange={(e) => {
                    setGraceHours(e.target.value);
                    setServerFieldErrors((p) => ({ ...p, graceHours: undefined }));
                  }}
                  className={`w-full h-9 px-2.5 rounded border bg-surface font-mono text-mono-sm focus:outline-none focus:ring-2 ${
                    visibleFieldErrors.graceHours
                      ? 'border-danger focus:border-danger focus:ring-danger/30'
                      : 'border-border-strong focus:border-primary focus:ring-primary/30'
                  }`}
                />
                {visibleFieldErrors.graceHours && (
                  <p id="pol-grace-error" className="mt-1 text-label-sm text-danger">
                    {visibleFieldErrors.graceHours}
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="pol-max" className="block font-label text-label-sm mb-1">
                  Max Penalty (optional)
                </label>
                <input
                  ref={maxInputRef}
                  id="pol-max"
                  type="number"
                  step="0.5"
                  min="0"
                  value={maxPenalty}
                  aria-invalid={Boolean(visibleFieldErrors.maxPenalty)}
                  aria-describedby={visibleFieldErrors.maxPenalty ? 'pol-max-error' : undefined}
                  onBlur={() => setTouched((p) => ({ ...p, maxPenalty: true }))}
                  onChange={(e) => {
                    setMaxPenalty(e.target.value);
                    setServerFieldErrors((p) => ({ ...p, maxPenalty: undefined }));
                  }}
                  placeholder="No cap"
                  className={`w-full h-9 px-2.5 rounded border bg-surface font-mono text-mono-sm focus:outline-none focus:ring-2 ${
                    visibleFieldErrors.maxPenalty
                      ? 'border-danger focus:border-danger focus:ring-danger/30'
                      : 'border-border-strong focus:border-primary focus:ring-primary/30'
                  }`}
                />
                {visibleFieldErrors.maxPenalty && (
                  <p id="pol-max-error" className="mt-1 text-label-sm text-danger">
                    {visibleFieldErrors.maxPenalty}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
              <div>
                <label htmlFor="pol-scope" className="block font-label text-label-sm mb-1">
                  Applies To
                </label>
                <select
                  id="pol-scope"
                  value={appliesToType}
                  onChange={(e) => handleScopeChange(normalizeScopeType(e.target.value))}
                  className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
                >
                  {availableScopes.map((scopeCode) => (
                    <option key={scopeCode} value={scopeCode}>
                      {SCOPE_LABELS[scopeCode]}
                    </option>
                  ))}
                </select>
              </div>

              {appliesToType !== 'ORG' && (
                <SearchableCombobox
                  id="pol-target-combobox"
                  inputRef={targetComboboxRef}
                  label={targetPickerMeta.label}
                  required
                  placeholder={targetPickerMeta.placeholder}
                  options={targetOptions}
                  value={appliesToId}
                  selectedLabel={selectedTargetName}
                  loading={targetPickerMeta.loading}
                  loadingMessage={targetPickerMeta.loadingMessage}
                  error={targetPickerMeta.error}
                  onRetry={targetPickerMeta.onRetry}
                  emptyMessage={targetPickerMeta.emptyMessage}
                  validationError={visibleFieldErrors.appliesToId}
                  searchValue={appliesToType === 'USER' && useServerUserSearch ? userSearch : undefined}
                  onSearchChange={
                    appliesToType === 'USER' && useServerUserSearch ? setUserSearch : undefined
                  }
                  filterLocally={!(appliesToType === 'USER' && useServerUserSearch)}
                  onBlur={() => setTouched((p) => ({ ...p, appliesToId: true }))}
                  onChange={(nextId, opt) => {
                    const changedUser = nextId !== appliesToId;
                    setAppliesToId(nextId);
                    setSelectedTargetName(opt?.label ?? '');
                    if (appliesToType === 'USER' && changedUser) {
                      setPersonTargetScope('ALL');
                      setPersonProjectId('');
                      setPersonProjectName('');
                      setPersonTaskId('');
                      setPersonTaskTitle('');
                      setTouched((p) => ({
                        ...p,
                        appliesToId: true,
                        personProjectId: false,
                        personTaskId: false,
                      }));
                      setServerFieldErrors((p) => ({
                        ...p,
                        appliesToId: undefined,
                        personProjectId: undefined,
                        personTaskId: undefined,
                      }));
                    } else {
                      setTouched((p) => ({ ...p, appliesToId: true }));
                      setServerFieldErrors((p) => ({ ...p, appliesToId: undefined }));
                    }
                  }}
                />
              )}
            </div>

            {hasSelectedPerson && (
              <div className="p-3 rounded border border-border bg-surface-subtle flex flex-col gap-3">
                <div>
                  <label
                    htmlFor="pol-person-target-scope"
                    className="block font-label text-label-sm text-on-surface mb-1"
                  >
                    Target Scope for {selectedTargetName || 'this individual'}
                  </label>
                  <p className="font-body text-body-sm text-text-secondary mb-2">
                    Apply this penalty to all of their work, or restrict it to a specific project or task they are assigned to.
                  </p>
                  <select
                    id="pol-person-target-scope"
                    value={personTargetScope}
                    onChange={(e) =>
                      handlePersonTargetScopeChange(e.target.value as PersonTargetScope)
                    }
                    className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
                  >
                    <option value="ALL">All assigned projects &amp; tasks</option>
                    <option value="PROJECT">Specific assigned project</option>
                    <option value="TASK">Specific assigned task</option>
                  </select>
                </div>

                {personTargetScope === 'PROJECT' && (
                  <SearchableCombobox
                    id="pol-person-project-combobox"
                    inputRef={personProjectComboboxRef}
                    label="Assigned Project"
                    required
                    allowClear
                    placeholder="Search projects assigned to this person..."
                    options={personProjectOptions}
                    value={personProjectId}
                    selectedLabel={personProjectName}
                    loading={projectsQuery.isLoading || personProjectMembershipsQuery.isLoading || tasksQuery.isLoading}
                    loadingMessage="Loading assigned projects..."
                    error={
                      projectsQuery.isError
                        ? projectsQuery.error instanceof ApiClientError
                          ? projectsQuery.error.title
                          : 'Could not load projects.'
                        : null
                    }
                    onRetry={() => {
                      void projectsQuery.refetch();
                      void tasksQuery.refetch();
                      void personProjectMembershipsQuery.refetch();
                    }}
                    emptyMessage="No projects assigned to this person"
                    validationError={visibleFieldErrors.personProjectId}
                    onBlur={() => setTouched((p) => ({ ...p, personProjectId: true }))}
                    onChange={(nextId, opt) => {
                      setPersonProjectId(nextId);
                      setPersonProjectName(opt?.label ?? '');
                      setTouched((p) => ({ ...p, personProjectId: true }));
                      setServerFieldErrors((p) => ({ ...p, personProjectId: undefined }));
                    }}
                  />
                )}

                {personTargetScope === 'TASK' && (
                  <div className="flex flex-col gap-3">
                    {assignedProjectsForPerson.length > 0 && (
                      <div>
                        <label
                          htmlFor="pol-person-task-project-filter"
                          className="block font-label text-label-sm text-on-surface mb-1"
                        >
                          Filter Tasks by Assigned Project (optional)
                        </label>
                        <select
                          id="pol-person-task-project-filter"
                          value={personProjectId}
                          onChange={(e) => {
                            const nextProjId = e.target.value;
                            const proj = nextProjId ? projectById.get(nextProjId) : undefined;
                            setPersonProjectId(nextProjId);
                            setPersonProjectName(proj?.name ?? '');
                            if (personTaskId) {
                              const currentTask = assignedTasksForPerson.find(
                                (t) => t.id === personTaskId
                              );
                              if (nextProjId && currentTask?.projectId !== nextProjId) {
                                setPersonTaskId('');
                                setPersonTaskTitle('');
                              }
                            }
                          }}
                          className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
                        >
                          <option value="">All assigned projects</option>
                          {assignedProjectsForPerson.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.key ? `${p.key} · ${p.name}` : p.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <SearchableCombobox
                      id="pol-person-task-combobox"
                      inputRef={personTaskComboboxRef}
                      label="Assigned Task"
                      required
                      allowClear
                      placeholder="Search tasks assigned to this person..."
                      options={personTaskOptions}
                      value={personTaskId}
                      selectedLabel={personTaskTitle}
                      loading={tasksQuery.isLoading || projectsQuery.isLoading}
                      loadingMessage="Loading assigned tasks..."
                      error={
                        tasksQuery.isError
                          ? tasksQuery.error instanceof ApiClientError
                            ? tasksQuery.error.title
                            : 'Could not load tasks.'
                          : null
                      }
                      onRetry={() => void tasksQuery.refetch()}
                      emptyMessage={
                        personProjectId
                          ? 'No tasks assigned to this person in the selected project'
                          : 'No tasks assigned to this person'
                      }
                      validationError={visibleFieldErrors.personTaskId}
                      onBlur={() => setTouched((p) => ({ ...p, personTaskId: true }))}
                      onChange={(nextId, opt) => {
                        setPersonTaskId(nextId);
                        setPersonTaskTitle(opt?.label ?? '');
                        if (nextId) {
                          const pickedTask = assignedTasksForPerson.find((t) => t.id === nextId);
                          if (pickedTask?.projectId) {
                            setPersonProjectId(pickedTask.projectId);
                            setPersonProjectName(
                              projectById.get(pickedTask.projectId)?.name ?? ''
                            );
                          }
                        }
                        setTouched((p) => ({ ...p, personTaskId: true }));
                        setServerFieldErrors((p) => ({ ...p, personTaskId: undefined }));
                      }}
                    />
                  </div>
                )}
              </div>
            )}

            <div className="p-3 rounded border border-border bg-surface-subtle flex flex-col gap-1">
              <label className="inline-flex items-center gap-2 font-label text-label-md text-on-surface cursor-pointer">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="w-4 h-4 rounded-sm text-primary focus:ring-2 focus:ring-primary/40"
                />
                <span>Active policy</span>
              </label>
              {!active && (
                <span className="font-body text-body-sm text-on-warning-tint">
                  This policy is inactive and will not calculate or propose penalties until turned ON.
                </span>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="h-9 px-3 rounded border border-border-strong bg-surface font-label text-label-md focus:outline-none focus:ring-2 focus:ring-primary/40"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!isFormValid || saveMutation.isPending}
                className="h-9 px-4 rounded bg-primary text-on-primary font-label text-label-md disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-primary/40"
              >
                {saveMutation.isPending ? 'Saving...' : 'Save policy'}
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
