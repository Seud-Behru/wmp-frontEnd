import { NextRequest, NextResponse } from 'next/server';
import type { components } from '@/lib/api/generated/schema';
import {
  INITIAL_DEPARTMENTS,
  INITIAL_GROUPS,
  INITIAL_MILESTONES,
  INITIAL_NOTIFICATIONS,
  INITIAL_PROGRAMS,
  INITIAL_PROJECTS,
  INITIAL_TASKS,
  INITIAL_TEAMS,
  INITIAL_USERS,
  INITIAL_WORK_LOGS,
  ORG_ID,
} from '@/lib/mock/seed';
import { getTodayAddisIso } from '@/lib/utils/dates';

type Schema = components['schemas'];
type ApiUser = Schema['org.UserRecord'];
type ApiRole = Schema['rbac.Role'];
type ApiUserRoleAssignment = Schema['rbac.UserRoleAssignment'];
type ApiDepartment = Schema['org.Department'];
type ApiTeam = Schema['org.Team'];
type ApiGroup = Schema['org.Group'];
type ApiProgram = Schema['org.Program'];
type ApiMemberSummary = Schema['org.MemberSummary'];
type ApiProject = Schema['projects.Project'];
type ApiCategory = Schema['projects.Category'];
type ApiProjectMember = Schema['projects.ProjectMember'];
type ApiMilestone = Schema['projects.Milestone'];
type ApiTask = Schema['tasks.Task'];
type ApiTaskAssignee = Schema['tasks.TaskAssignee'];
type ApiChecklistItem = Schema['tasks.ChecklistItem'];
type ApiComment = Schema['collaboration.Comment'];
type ApiTaskHistoryEntry = Schema['tasks.TaskHistoryEntry'];
type ApiWorkLog = Schema['worklogs.WorkLog'];
type ApiTimeEntry = Schema['worklogs.TimeEntry'];
type ApiWorkPeriod = Schema['worklogs.WorkPeriod'];
type ApiNotification = Schema['notifications.NotificationItem'];
type ApiNotificationPref = Schema['notifications.NotificationPref'];
type ApiPenaltyPolicy = Schema['penalties.PenaltyPolicy'];
type ApiScoreAdjustment = Schema['penalties.ScoreAdjustment'];
type ApiAuditLog = Schema['audit.AuditLogRecord'];
type ApiImportBatch = Schema['imports.ImportBatch'];

import type { EvaluationScore, ScoringModel } from '@/lib/api/evaluations';

interface LocalUserRecord extends ApiUser {
  password: string;
  primaryRole: string;
  departmentId?: string;
  teamIds: string[];
  groupIds: string[];
  programIds: string[];
}

interface LocalDb {
  users: LocalUserRecord[];
  roles: ApiRole[];
  roleAssignments: ApiUserRoleAssignment[];
  departments: Array<ApiDepartment & { memberIds: string[] }>;
  teams: Array<ApiTeam & { memberIds: string[] }>;
  groups: Array<ApiGroup & { memberIds: string[] }>;
  programs: Array<ApiProgram & { memberIds: string[] }>;
  categories: ApiCategory[];
  projects: ApiProject[];
  projectMembers: ApiProjectMember[];
  milestones: ApiMilestone[];
  tasks: ApiTask[];
  checklists: ApiChecklistItem[];
  comments: ApiComment[];
  history: ApiTaskHistoryEntry[];
  workLogs: ApiWorkLog[];
  timeEntries: ApiTimeEntry[];
  workPeriods: ApiWorkPeriod[];
  notifications: ApiNotification[];
  notificationPrefs: Record<string, ApiNotificationPref[]>;
  penaltyPolicies: ApiPenaltyPolicy[];
  penalties: ApiScoreAdjustment[];
  auditLogs: ApiAuditLog[];
  importBatches: ApiImportBatch[];
  evaluationScores: EvaluationScore[];
  evaluationPeriodStatus: 'OPEN' | 'IN_REVIEW' | 'FINALIZED';
  evaluationPeriodReopenReason?: string;
  scoringModels: ScoringModel[];
  pendingOtps: Record<string, string>;
  nextSeqByProject: Record<string, number>;
  idCounter: number;
}

const SESSION_COOKIE = 'wmp_local_session';
export const LOCAL_DEFAULT_PASSWORD = 'Password123!';

function mapTaskStatus(cat?: string): string {
  if (!cat) return 'TODO';
  if (cat === 'TO_DO') return 'TODO';
  return cat;
}

function mapCategoryToId(catName?: string): string | undefined {
  if (!catName) return undefined;
  const normalized = catName.toLowerCase();
  if (normalized.includes('odoo')) return 'cat-odoo';
  if (normalized.includes('full')) return 'cat-fullstack';
  if (normalized.includes('golang')) return 'cat-golang';
  if (normalized.includes('node')) return 'cat-node';
  return undefined;
}

function buildDefaultRoles(): ApiRole[] {
  const now = '2026-10-01T08:00:00Z';
  return [
    {
      id: 'role-owner',
      orgId: ORG_ID,
      name: 'OWNER',
      description: 'Organization owner with full administrative access.',
      isSystem: true,
      createdAt: now,
      permissions: [{ resource: '*', action: '*', scope: 'ORG' }],
    },
    {
      id: 'role-admin',
      orgId: ORG_ID,
      name: 'ADMIN',
      description: 'Platform administrator.',
      isSystem: true,
      createdAt: now,
      permissions: [{ resource: '*', action: '*', scope: 'ORG' }],
    },
    {
      id: 'role-manager',
      orgId: ORG_ID,
      name: 'MANAGER',
      description: 'Department or program manager.',
      isSystem: true,
      createdAt: now,
      permissions: [{ resource: '*', action: '*', scope: 'ORG' }],
    },
    {
      id: 'role-team-lead',
      orgId: ORG_ID,
      name: 'TEAM_LEAD',
      description: 'Team lead with task, worklog, and evaluation review access.',
      isSystem: true,
      createdAt: now,
      permissions: [
        { resource: 'tasks', action: '*', scope: 'TEAM' },
        { resource: 'projects', action: 'read', scope: 'TEAM' },
        { resource: 'projects', action: 'update', scope: 'TEAM' },
        { resource: 'users', action: 'read', scope: 'ORG' },
        { resource: 'org', action: 'read', scope: 'ORG' },
        { resource: 'departments', action: 'read', scope: 'ORG' },
        { resource: 'teams', action: 'read', scope: 'ORG' },
        { resource: 'worklogs', action: '*', scope: 'TEAM' },
        { resource: 'penalties', action: 'read', scope: 'TEAM' },
        { resource: 'penalties', action: 'update', scope: 'TEAM' },
        { resource: 'penalties', action: 'apply', scope: 'TEAM' },
        { resource: 'dashboards', action: 'read', scope: 'TEAM' },
        { resource: 'reports', action: 'read', scope: 'TEAM' },
      ],
    },
    {
      id: 'role-member',
      orgId: ORG_ID,
      name: 'MEMBER',
      description: 'Standard workspace member.',
      isSystem: true,
      createdAt: now,
      permissions: [
        { resource: 'tasks', action: 'read', scope: 'PROJECT' },
        { resource: 'tasks', action: 'create', scope: 'PROJECT' },
        { resource: 'tasks', action: 'update', scope: 'PROJECT' },
        { resource: 'projects', action: 'read', scope: 'PROJECT' },
        { resource: 'users', action: 'read', scope: 'ORG' },
        { resource: 'org', action: 'read', scope: 'ORG' },
        { resource: 'departments', action: 'read', scope: 'ORG' },
        { resource: 'teams', action: 'read', scope: 'ORG' },
        { resource: 'worklogs', action: 'read', scope: 'SELF' },
        { resource: 'worklogs', action: 'create', scope: 'SELF' },
        { resource: 'worklogs', action: 'update', scope: 'SELF' },
        { resource: 'dashboards', action: 'read', scope: 'SELF' },
      ],
    },
    {
      id: 'role-viewer',
      orgId: ORG_ID,
      name: 'VIEWER',
      description: 'Read-only executive observer.',
      isSystem: true,
      createdAt: now,
      permissions: [
        { resource: 'tasks', action: 'read', scope: 'ORG' },
        { resource: 'projects', action: 'read', scope: 'ORG' },
        { resource: 'users', action: 'read', scope: 'ORG' },
        { resource: 'org', action: 'read', scope: 'ORG' },
        { resource: 'departments', action: 'read', scope: 'ORG' },
        { resource: 'teams', action: 'read', scope: 'ORG' },
        { resource: 'dashboards', action: 'read', scope: 'ORG' },
        { resource: 'reports', action: 'read', scope: 'ORG' },
      ],
    },
    {
      id: 'role-guest',
      orgId: ORG_ID,
      name: 'GUEST',
      description: 'External UAT reviewer.',
      isSystem: true,
      createdAt: now,
      permissions: [
        { resource: 'tasks', action: 'read', scope: 'PROJECT' },
        { resource: 'projects', action: 'read', scope: 'PROJECT' },
      ],
    },
  ];
}

function createInitialDb(): LocalDb {
  const now = '2026-11-01T08:00:00Z';
  const roles = buildDefaultRoles();

  const users: LocalUserRecord[] = INITIAL_USERS.map((u) => ({
    id: u.id,
    orgId: u.orgId,
    email: u.email,
    fullName: u.fullName,
    status: u.status,
    jobTitle: u.jobTitle,
    locale: u.locale,
    managerId: u.managerId,
    phone: u.phone,
    emailVerifiedAt: u.privacyAcceptedAt ?? now,
    createdAt: now,
    password: LOCAL_DEFAULT_PASSWORD,
    primaryRole: u.role,
    departmentId: u.departmentId,
    teamIds: [...u.teamIds],
    groupIds: [...u.groupIds],
    programIds: [...u.programIds],
  }));

  const roleAssignments: ApiUserRoleAssignment[] = users.map((u, idx) => {
    const matchedRole = roles.find((r) => r.name === u.primaryRole) ?? roles[4];
    return {
      id: `ra-${idx + 1}`,
      orgId: ORG_ID,
      userId: u.id,
      roleId: matchedRole.id,
      roleName: matchedRole.name,
      scopeType: 'ORG',
      scopeId: ORG_ID,
      createdAt: now,
    };
  });

  const departments = INITIAL_DEPARTMENTS.map((d) => {
    const memberIds = users.filter((u) => u.departmentId === d.id).map((u) => u.id!);
    return {
      id: d.id,
      orgId: d.orgId,
      name: d.name,
      headId: d.headId,
      memberCount: memberIds.length,
      memberIds,
      createdAt: now,
      updatedAt: now,
    };
  });

  const teams = INITIAL_TEAMS.map((t) => ({
    id: t.id,
    orgId: t.orgId,
    departmentId: t.departmentId,
    name: t.name,
    description: `${t.name} delivery unit`,
    leadId: t.leadId,
    memberIds: [...t.memberIds],
    memberCount: t.memberIds.length,
    createdAt: now,
    updatedAt: now,
  }));

  const groups = INITIAL_GROUPS.map((g) => ({
    id: g.id,
    orgId: g.orgId,
    name: g.name,
    description: g.description,
    memberIds: [...g.memberIds],
    memberCount: g.memberIds.length,
    createdAt: now,
    updatedAt: now,
  }));

  const programs = INITIAL_PROGRAMS.map((p) => ({
    id: p.id,
    orgId: p.orgId,
    name: p.name,
    description: p.description,
    startDate: p.startDate,
    endDate: p.endDate,
    status: p.status,
    memberIds: [...p.memberIds],
    memberCount: p.memberIds.length,
    createdAt: now,
    updatedAt: now,
  }));

  const categories: ApiCategory[] = [
    { id: 'cat-odoo', orgId: ORG_ID, name: 'Odoo', description: 'Odoo 18 ERP modules and integrations', createdAt: now },
    { id: 'cat-fullstack', orgId: ORG_ID, name: 'Full Stack', description: 'Web portals & Next.js apps', createdAt: now },
    { id: 'cat-golang', orgId: ORG_ID, name: 'Golang', description: 'Go services and APIs', createdAt: now },
    { id: 'cat-node', orgId: ORG_ID, name: 'Node.js', description: 'Node.js services and audits', createdAt: now },
  ];

  const tasks: ApiTask[] = INITIAL_TASKS.map((t) => {
    const project = INITIAL_PROJECTS.find((p) => p.id === t.projectId);
    const mappedStatus = mapTaskStatus(t.statusCategory);
    const assignees: ApiTaskAssignee[] = t.assignees.map((a) => {
      const usr = users.find((u) => u.id === a.userId);
      return {
        taskId: t.id,
        userId: a.userId,
        orgId: ORG_ID,
        fullName: usr?.fullName,
        email: usr?.email,
        status: a.status,
        progress: a.progress,
        source: a.source,
        createdAt: t.createdAt,
        updatedAt: t.updatedAt,
      };
    });
    const avgProgress =
      assignees.length > 0
        ? Math.round(assignees.reduce((acc, a) => acc + (a.progress ?? 0), 0) / assignees.length)
        : mappedStatus === 'DONE'
          ? 100
          : 0;
    return {
      id: t.id,
      orgId: ORG_ID,
      projectId: t.projectId,
      projectKey: project?.key,
      parentId: t.parentId,
      seq: t.seq,
      key: t.key,
      title: t.title,
      description: t.description,
      priority: t.priority,
      status: mappedStatus,
      assignMode: t.assignMode,
      sourceRefId: t.assignedGroupRef?.id,
      includeLateJoiners: t.includeLateJoiners,
      assignees,
      startDate: t.startDate,
      dueDate: t.dueDate,
      estimateHours: t.estimateHours,
      progress: avgProgress,
      depth: t.parentId ? 1 : 0,
      isOverdue: mappedStatus !== 'DONE' && Boolean(t.dueDate && t.dueDate < getTodayAddisIso()),
      version: t.version,
      createdBy: t.createdBy,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
    };
  });

  const checklists: ApiChecklistItem[] = [];
  for (const t of INITIAL_TASKS) {
    t.checklist.forEach((item, idx) => {
      checklists.push({
        id: item.id,
        orgId: ORG_ID,
        taskId: t.id,
        title: item.text,
        isDone: item.done,
        position: idx + 1,
        createdAt: t.createdAt,
        updatedAt: t.updatedAt,
      });
    });
  }

  const projects: ApiProject[] = INITIAL_PROJECTS.map((p) => {
    const projectTasks = tasks.filter((t) => t.projectId === p.id);
    const doneCount = projectTasks.filter((t) => t.status === 'DONE').length;
    const pct = projectTasks.length > 0 ? Math.round((doneCount / projectTasks.length) * 100) : 0;
    const firstTeam = p.teamIds[0] ? teams.find((t) => t.id === p.teamIds[0]) : undefined;
    return {
      id: p.id,
      orgId: ORG_ID,
      key: p.key,
      name: p.name,
      description: p.description,
      categoryId: mapCategoryToId(p.category),
      ownerId: p.ownerId,
      teamId: p.teamIds[0],
      departmentId: firstTeam?.departmentId,
      completionRule: p.completionRule,
      visibility: p.visibility,
      status: p.status,
      startDate: p.startDate,
      endDate: p.endDate,
      taskCount: projectTasks.length,
      completedTaskCount: doneCount,
      percentComplete: pct,
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
  });

  const projectMembers: ApiProjectMember[] = [];
  for (const p of INITIAL_PROJECTS) {
    for (const m of p.members) {
      const u = users.find((x) => x.id === m.userId);
      const roleObj = roles.find((r) => r.name === m.projectRole);
      projectMembers.push({
        orgId: ORG_ID,
        projectId: p.id,
        userId: m.userId,
        fullName: u?.fullName,
        email: u?.email,
        roleId: roleObj?.id,
        roleName: m.projectRole,
        addedAt: now,
      });
    }
  }

  const milestones: ApiMilestone[] = INITIAL_MILESTONES.map((m) => {
    const linked = tasks.filter((t) => m.linkedTaskIds.includes(t.id ?? ''));
    const done = linked.filter((t) => t.status === 'DONE').length;
    const pct = linked.length > 0 ? Math.round((done / linked.length) * 100) : 0;
    return {
      id: m.id,
      orgId: ORG_ID,
      projectId: m.projectId,
      name: m.title,
      description: `${m.title} delivery milestone`,
      dueDate: m.dueDate,
      status: m.status,
      taskCount: linked.length,
      completedTaskCount: done,
      percentComplete: pct,
      createdAt: now,
      updatedAt: now,
    };
  });

  // Shift INITIAL_WORK_LOGS to current week so the dashboard chart shows recent hours as well as historical
  const todayIso = getTodayAddisIso();
  const workLogs: ApiWorkLog[] = INITIAL_WORK_LOGS.map((w, idx) => {
    const t = tasks.find((x) => x.id === w.taskId);
    const u = users.find((x) => x.id === w.userId);
    return {
      id: w.id,
      orgId: ORG_ID,
      taskId: w.taskId,
      taskKey: t?.key,
      taskTitle: t?.title,
      userId: w.userId,
      userName: u?.fullName,
      logDate: idx === 0 ? todayIso : w.logDate,
      activity: w.activity,
      hours: w.hours,
      status: w.statusUpdate,
      blockers: w.blockers,
      links: [],
      version: w.version,
      createdAt: w.createdAt,
      updatedAt: w.createdAt,
    };
  });

  const workPeriods: ApiWorkPeriod[] = [
    {
      id: 'wp-1',
      orgId: ORG_ID,
      name: 'Week 48 (Nov 23 – Nov 29, 2026)',
      startDate: '2026-11-23',
      endDate: '2026-11-29',
      status: 'FINALIZED',
      lockedAt: '2026-12-01T08:00:00Z',
      lockedBy: 'u-abebe',
      version: 1,
      createdAt: '2026-11-23T08:00:00Z',
      updatedAt: '2026-12-01T08:00:00Z',
    },
    {
      id: 'wp-2',
      orgId: ORG_ID,
      name: 'Current Delivery Period (Dec 2026)',
      startDate: '2026-12-01',
      endDate: '2026-12-31',
      status: 'OPEN',
      version: 1,
      createdAt: '2026-12-01T08:00:00Z',
      updatedAt: '2026-12-01T08:00:00Z',
    },
  ];

  const notifications: ApiNotification[] = INITIAL_NOTIFICATIONS.map((n) => ({
    id: n.id,
    orgId: ORG_ID,
    userId: n.userId,
    kind: n.type,
    eventType: n.type,
    title: n.title,
    body: n.body,
    entityType: 'TASK',
    entityId: n.taskId,
    channel: n.channel,
    readAt: n.read ? n.createdAt : undefined,
    createdAt: n.createdAt,
  }));

  const penaltyPolicies: ApiPenaltyPolicy[] = [
    {
      id: 'pp-default',
      orgId: ORG_ID,
      name: 'Standard Late Submission Policy',
      appliesToType: 'ORG',
      appliesToId: ORG_ID,
      mode: 'PER_DAY',
      amount: 2,
      graceHours: 12,
      maxPenalty: 10,
      isDefault: true,
      active: true,
      version: 1,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const penalties: ApiScoreAdjustment[] = [
    {
      id: 'pen-101',
      orgId: ORG_ID,
      policyId: 'pp-default',
      projectId: 'proj-portal',
      taskId: 't-web-048',
      taskKey: 'WEB-048',
      taskTitle: 'Fix VAT Invoice Export Rounding',
      userId: 'u-samuel',
      userName: 'Samuel Bekele',
      daysLate: 3,
      amount: 6,
      kind: 'LATE_SUBMISSION',
      status: 'PROPOSED',
      isProvisional: true,
      createdAt: '2026-12-02T09:00:00Z',
      updatedAt: '2026-12-02T09:00:00Z',
    },
    {
      id: 'pen-102',
      orgId: ORG_ID,
      policyId: 'pp-default',
      projectId: 'proj-erp',
      taskId: 't-erp-05',
      taskKey: 'ERP-05',
      taskTitle: 'Integration Testing',
      userId: 'u-dawit',
      userName: 'Dawit Tadesse',
      daysLate: 2,
      amount: 4,
      kind: 'LATE_SUBMISSION',
      status: 'PROPOSED',
      isProvisional: true,
      createdAt: '2026-12-03T10:30:00Z',
      updatedAt: '2026-12-03T10:30:00Z',
    },
  ];

  const comments: ApiComment[] = [
    {
      id: 'cmt-1',
      orgId: ORG_ID,
      taskId: 't-erp-123',
      userId: 'u-teferi',
      authorName: 'Teferi Abebe',
      body: 'Make sure the VAT 15% breakdown handles exempt supplier lines cleanly.',
      mentions: ['u-samuel', 'u-dawit'],
      createdAt: '2026-11-29T10:15:00Z',
      updatedAt: '2026-11-29T10:15:00Z',
    },
  ];

  const history: ApiTaskHistoryEntry[] = [
    {
      id: 1,
      orgId: ORG_ID,
      taskId: 't-erp-123',
      actorId: 'u-abebe',
      action: 'TASK_CREATED',
      createdAt: '2026-11-23T08:00:00Z',
    },
  ];

  const nextSeqByProject: Record<string, number> = {};
  for (const p of projects) {
    const maxSeq = tasks
      .filter((t) => t.projectId === p.id)
      .reduce((m, t) => Math.max(m, t.seq ?? 0), 0);
    nextSeqByProject[p.id!] = maxSeq + 1;
  }

  const auditLogs: ApiAuditLog[] = [
    {
      id: 1,
      orgId: ORG_ID,
      userId: 'u-samuel',
      action: 'TASK_CREATED',
      entity: 'task',
      entityId: 't-erp-123',
      channel: 'web',
      ip: '196.189.44.12',
      at: '2026-11-23T08:00:00Z',
    },
    {
      id: 2,
      orgId: ORG_ID,
      userId: 'u-dawit',
      action: 'WORK_LOG_APPROVED',
      entity: 'work_log',
      entityId: 'wl-1',
      channel: 'web',
      ip: '196.189.44.15',
      at: '2026-11-25T11:00:00Z',
    },
    {
      id: 3,
      orgId: ORG_ID,
      userId: 'u-admin',
      action: 'POLICY_UPDATED',
      entity: 'penalty_policy',
      entityId: 'pp-1',
      channel: 'system',
      ip: '127.0.0.1',
      at: '2026-12-01T09:00:00Z',
    },
    {
      id: 4,
      orgId: ORG_ID,
      userId: 'u-samuel',
      action: 'PROJECT_UPDATED',
      entity: 'project',
      entityId: 'p-erp',
      channel: 'web',
      ip: '196.189.44.12',
      at: '2026-12-02T14:20:00Z',
    },
  ];

  const importBatches: ApiImportBatch[] = [
    {
      id: 'imp-cohort1',
      orgId: ORG_ID,
      sourceFilename: 'Intern_Training_Tracker.xlsx',
      status: 'COMMITTED',
      createdAt: '2026-12-01T10:00:00Z',
      committedAt: '2026-12-01T10:05:00Z',
      uploadedBy: 'u-samuel',
      validationReport: {
        valid: true,
        rowCounts: { Members: 4, Tasks: 6, WorkLogs: 18, DailyScores: 12 },
        errors: [],
        warnings: [{ sheet: 'Tasks', row: 4, field: 'milestone', message: 'Task ERP-12 assigned default Milestone M1' }],
      },
      reconciliationReport: {
        matched: true,
        sourceCounts: { Members: 4, Tasks: 6, WorkLogs: 18, DailyScores: 12 },
        committedCounts: { Members: 4, Tasks: 6, WorkLogs: 18, DailyScores: 12 },
        sourceHoursSum: 72,
        committedHoursSum: 72,
        sourceDailyScoreSum: 180,
        committedDailyScoreSum: 180,
        sourceWeek1GroupAverage: 75.0,
        committedWeek1GroupAverage: 75.0,
      },
    },
  ];

  const scoringModels: ScoringModel[] = [
    {
      id: 'sm-daily',
      name: 'Daily Task Scoring (0-20)',
      description: 'Daily supervisor rating based on task progress, work logs, and code review (FR-EVL-01).',
      min: 0,
      max: 20,
      capPerDay: 20,
      maxPerPeriod: 100,
      capPolicy: 'CAP',
    },
    {
      id: 'sm-weekly',
      name: 'Weekly Assessment (0-100)',
      description: 'Weekly aggregate evaluation with hard cap rejection policy.',
      min: 0,
      max: 100,
      capPerDay: 100,
      maxPerPeriod: 100,
      capPolicy: 'REJECT',
    },
  ];

  const evaluationScores: EvaluationScore[] = [
    {
      id: 'score-1',
      modelId: 'sm-daily',
      taskId: 't-erp-123',
      userId: 'u-dawit',
      scoreDate: '2026-11-30',
      score: 18,
      remark: 'Strong implementation of tax calculations.',
      createdAt: '2026-11-30T17:00:00Z',
    },
    {
      id: 'score-2',
      modelId: 'sm-daily',
      taskId: 't-erp-123',
      userId: 'u-hana',
      scoreDate: '2026-11-30',
      score: 19,
      remark: 'Clean test coverage and edge case handling.',
      createdAt: '2026-11-30T17:00:00Z',
    },
    {
      id: 'score-3',
      modelId: 'sm-daily',
      taskId: 't-erp-123',
      userId: 'u-selamawit',
      scoreDate: '2026-11-30',
      score: 16,
      remark: 'Good progress on UI component integration.',
      createdAt: '2026-11-30T17:00:00Z',
    },
    {
      id: 'score-4',
      modelId: 'sm-daily',
      taskId: 't-erp-123',
      userId: 'u-yonas',
      scoreDate: '2026-11-30',
      score: 17,
      remark: 'Handled database schema migrations properly.',
      createdAt: '2026-11-30T17:00:00Z',
    },
    {
      id: 'score-est-1',
      modelId: 'sm-daily',
      taskId: 't-erp-123',
      userId: 'u-dawit',
      scoreDate: '2026-11-23',
      score: 15,
      isEstimated: true,
      remark: 'Estimated from Week 1 cohort transition.',
      createdAt: '2026-11-23T17:00:00Z',
    },
    {
      id: 'score-est-2',
      modelId: 'sm-daily',
      taskId: 't-erp-123',
      userId: 'u-hana',
      scoreDate: '2026-11-23',
      score: 16,
      isEstimated: true,
      remark: 'Estimated from Week 1 cohort transition.',
      createdAt: '2026-11-23T17:00:00Z',
    },
    {
      id: 'score-est-3',
      modelId: 'sm-daily',
      taskId: 't-erp-123',
      userId: 'u-selamawit',
      scoreDate: '2026-11-23',
      score: 14,
      isEstimated: true,
      remark: 'Estimated from Week 1 cohort transition.',
      createdAt: '2026-11-23T17:00:00Z',
    },
    {
      id: 'score-est-4',
      modelId: 'sm-daily',
      taskId: 't-erp-123',
      userId: 'u-yonas',
      scoreDate: '2026-11-23',
      score: 15,
      isEstimated: true,
      remark: 'Estimated from Week 1 cohort transition.',
      createdAt: '2026-11-23T17:00:00Z',
    },
  ];

  return {
    users,
    roles,
    roleAssignments,
    departments,
    teams,
    groups,
    programs,
    categories,
    projects,
    projectMembers,
    milestones,
    tasks,
    checklists,
    comments,
    history,
    workLogs,
    timeEntries: [],
    workPeriods,
    notifications,
    notificationPrefs: {},
    penaltyPolicies,
    penalties,
    auditLogs,
    importBatches,
    evaluationScores,
    evaluationPeriodStatus: 'OPEN',
    scoringModels,
    pendingOtps: {},
    nextSeqByProject,
    idCounter: 1000,
  };
}

const globalForDb = globalThis as unknown as { __wmpLocalDb?: LocalDb };

function getDb(): LocalDb {
  if (!globalForDb.__wmpLocalDb) {
    globalForDb.__wmpLocalDb = createInitialDb();
  }
  return globalForDb.__wmpLocalDb;
}

function nextId(db: LocalDb, prefix: string): string {
  db.idCounter += 1;
  return `${prefix}-${db.idCounter}`;
}

function problem(status: number, code: string, title: string, fieldErrors?: Record<string, string>) {
  return NextResponse.json({ code, status, title, ...(fieldErrors ? { fieldErrors } : {}) }, { status });
}

function toUserProfile(u: LocalUserRecord): Schema['auth.UserProfile'] {
  return {
    id: u.id,
    orgId: u.orgId,
    email: u.email,
    fullName: u.fullName,
    status: u.status,
    emailVerifiedAt: u.emailVerifiedAt,
  };
}

function toUserRecord(u: LocalUserRecord): ApiUser {
  return {
    id: u.id,
    orgId: u.orgId,
    email: u.email,
    fullName: u.fullName,
    status: u.status,
    jobTitle: u.jobTitle,
    locale: u.locale,
    managerId: u.managerId,
    phone: u.phone,
    emailVerifiedAt: u.emailVerifiedAt,
    createdAt: u.createdAt,
    deactivatedAt: u.deactivatedAt,
  };
}

function makeAccessToken(userId: string): string {
  return `local-token:${userId}:${Date.now()}`;
}

function resolveUserFromRequest(req: NextRequest, db: LocalDb): LocalUserRecord | null {
  const auth = req.headers.get('authorization');
  if (auth && auth.startsWith('Bearer ')) {
    const token = auth.slice(7).trim();
    if (token.startsWith('local-token:')) {
      const userId = token.split(':')[1];
      const found = db.users.find((u) => u.id === userId && u.status !== 'DEACTIVATED');
      if (found) return found;
    }
  }
  const cookieUserId = req.cookies.get(SESSION_COOKIE)?.value;
  if (cookieUserId) {
    const found = db.users.find((u) => u.id === cookieUserId && u.status !== 'DEACTIVATED');
    if (found) return found;
  }
  return null;
}

function getEffectivePermissions(db: LocalDb, user: LocalUserRecord): Schema['rbac.EffectivePermissions'] {
  const assignments = db.roleAssignments.filter((ra) => ra.userId === user.id);
  const permMap = new Map<string, Schema['rbac.RolePermission']>();

  for (const a of assignments) {
    const role = db.roles.find((r) => r.id === a.roleId || r.name === a.roleName);
    for (const p of role?.permissions ?? []) {
      permMap.set(`${p.resource}:${p.action}:${p.scope ?? 'ORG'}`, p);
    }
  }

  return {
    userId: user.id,
    orgId: user.orgId,
    roles: assignments,
    permissions: Array.from(permMap.values()),
  };
}

function getUserRoleNames(db: LocalDb, user: LocalUserRecord): string[] {
  const assignments = db.roleAssignments.filter((assignment) => assignment.userId === user.id);
  return [
    user.primaryRole,
    ...assignments.flatMap((assignment) => {
      const role = db.roles.find((candidate) => candidate.id === assignment.roleId);
      return [assignment.roleName, role?.name];
    }),
  ]
    .filter((name): name is string => Boolean(name))
    .map((name) => name.trim().toUpperCase().replace(/[\s-]+/g, '_'));
}

function userHasRole(db: LocalDb, user: LocalUserRecord, ...roleNames: string[]): boolean {
  const roles = new Set(getUserRoleNames(db, user));
  return roleNames.some((roleName) => roles.has(roleName));
}

function isOwnerOrAdminUser(db: LocalDb, user: LocalUserRecord): boolean {
  return userHasRole(db, user, 'OWNER', 'ADMIN', 'ORG_ADMIN');
}

function userHasPermission(
  db: LocalDb,
  user: LocalUserRecord,
  resource: string,
  action: string
): boolean {
  return (getEffectivePermissions(db, user).permissions ?? []).some(
    (permission) =>
      (permission.resource === '*' || permission.resource === resource) &&
      (permission.action === '*' || permission.action === action)
  );
}

function canAssignTasksToOthers(db: LocalDb, user: LocalUserRecord): boolean {
  return (
    isOwnerOrAdminUser(db, user) ||
    (userHasPermission(db, user, 'tasks', 'create') &&
      userHasRole(db, user, 'DEPARTMENT_HEAD', 'DEPT_HEAD', 'TEAM_LEAD', 'TEAM_LEADER'))
  );
}

function canAccessProject(db: LocalDb, user: LocalUserRecord, project: ApiProject): boolean {
  if (isOwnerOrAdminUser(db, user)) return true;
  return (
    project.ownerId === user.id ||
    db.projectMembers.some(
      (member) => member.projectId === project.id && member.userId === user.id
    ) ||
    Boolean(project.teamId && user.teamIds.includes(project.teamId)) ||
    Boolean(project.departmentId && user.departmentId === project.departmentId)
  );
}

function paginate<T>(items: T[], searchParams: URLSearchParams, defaultPageSize = 50) {
  const page = Math.max(1, Number(searchParams.get('page') || 1));
  const pageSize = Math.max(1, Math.min(200, Number(searchParams.get('pageSize') || defaultPageSize)));
  const start = (page - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    page,
    pageSize,
    total: items.length,
  };
}

function recomputeProjectStats(db: LocalDb, projectId?: string) {
  if (!projectId) return;
  const project = db.projects.find((p) => p.id === projectId);
  if (!project) return;
  const pTasks = db.tasks.filter((t) => t.projectId === projectId && !t.archivedAt);
  const doneCount = pTasks.filter((t) => t.status === 'DONE').length;
  project.taskCount = pTasks.length;
  project.completedTaskCount = doneCount;
  project.percentComplete = pTasks.length > 0 ? Math.round((doneCount / pTasks.length) * 100) : 0;
  project.updatedAt = new Date().toISOString();
}

function resolveAssignees(
  db: LocalDb,
  taskId: string,
  assign?: Schema['tasks.AssignTaskInput'],
  existing?: ApiTaskAssignee[]
): { assignMode: string; sourceRefId?: string; includeLateJoiners: boolean; assignees: ApiTaskAssignee[] } {
  if (!assign) {
    return {
      assignMode: 'ONE',
      includeLateJoiners: false,
      assignees: existing ?? [],
    };
  }
  const now = new Date().toISOString();
  const mode = assign.mode || 'ONE';
  const includeLateJoiners = Boolean(assign.includeLateJoiners);
  let userIds: string[] = [];
  let source = 'MANUAL';

  if (mode === 'ONE' && assign.userId) {
    userIds = [assign.userId];
  } else if (mode === 'SELECTED' && Array.isArray(assign.userIds)) {
    userIds = Array.from(new Set(assign.userIds));
  } else if (mode === 'TEAM' && assign.targetId) {
    source = 'TEAM';
    userIds = db.teams.find((t) => t.id === assign.targetId)?.memberIds ?? [];
  } else if (mode === 'GROUP' && assign.targetId) {
    source = 'GROUP';
    userIds = db.groups.find((g) => g.id === assign.targetId)?.memberIds ?? [];
  } else if (mode === 'PROGRAM' && assign.targetId) {
    source = 'PROGRAM';
    userIds = db.programs.find((p) => p.id === assign.targetId)?.memberIds ?? [];
  } else if (mode === 'PROJECT' && assign.targetId) {
    source = 'PROJECT';
    userIds = db.projectMembers.filter((m) => m.projectId === assign.targetId).map((m) => m.userId!);
  } else if (mode === 'ROLE' && assign.targetId) {
    source = 'ROLE';
    userIds = db.roleAssignments
      .filter((r) => r.roleId === assign.targetId || r.roleName === assign.targetId)
      .map((r) => r.userId!);
  }

  const assignees: ApiTaskAssignee[] = userIds
    .map((uid) => db.users.find((u) => u.id === uid))
    .filter((u): u is LocalUserRecord => Boolean(u))
    .map((u) => {
      const prev = existing?.find((e) => e.userId === u.id);
      return {
        taskId,
        userId: u.id,
        orgId: ORG_ID,
        fullName: u.fullName,
        email: u.email,
        status: prev?.status ?? 'NOT_STARTED',
        progress: prev?.progress ?? 0,
        source,
        createdAt: prev?.createdAt ?? now,
        updatedAt: now,
      };
    });

  return {
    assignMode: mode,
    sourceRefId: assign.targetId,
    includeLateJoiners,
    assignees,
  };
}

async function readJsonBody<T>(req: NextRequest): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    return {} as T;
  }
}

function buildMemberSummaries(db: LocalDb, memberIds: string[]): ApiMemberSummary[] {
  return memberIds
    .map((id) => db.users.find((u) => u.id === id))
    .filter((u): u is LocalUserRecord => Boolean(u))
    .map((u) => ({
      userId: u.id,
      orgId: u.orgId,
      fullName: u.fullName,
      email: u.email,
      jobTitle: u.jobTitle,
      status: u.status,
      addedAt: u.createdAt,
    }));
}

export async function handleLocalApiRequest(
  req: NextRequest,
  rawSegments: string[]
): Promise<NextResponse> {
  const db = getDb();
  const method = req.method.toUpperCase();
  const seg = rawSegments.map((s) => decodeURIComponent(s));
  const path = `/${seg.join('/')}`;
  const sp = req.nextUrl.searchParams;
  const now = new Date().toISOString();

  // ---------------- AUTH (PUBLIC) ----------------
  if (path === '/auth/login' && method === 'POST') {
    const body = await readJsonBody<{ email?: string; password?: string }>(req);
    const email = (body.email ?? '').trim().toLowerCase();
    const password = body.password ?? '';
    const user = db.users.find((u) => (u.email ?? '').toLowerCase() === email);
    if (!user || user.password !== password || user.status !== 'ACTIVE') {
      return problem(401, 'INVALID_CREDENTIALS', 'Invalid email or password, or account is not active yet.');
    }
    const token = makeAccessToken(user.id!);
    const res = NextResponse.json({
      accessToken: token,
      expiresIn: 900,
      tokenType: 'Bearer',
      user: toUserProfile(user),
    });
    const isHttps =
      req.nextUrl.protocol === 'https:' ||
      req.headers.get('x-forwarded-proto') === 'https';
    res.cookies.set(SESSION_COOKIE, user.id!, {
      httpOnly: true,
      sameSite: isHttps ? 'none' : 'lax',
      secure: isHttps,
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  }

  if (path === '/auth/refresh' && method === 'POST') {
    const cookieUserId = req.cookies.get(SESSION_COOKIE)?.value;
    const user = cookieUserId
      ? db.users.find((u) => u.id === cookieUserId && u.status === 'ACTIVE')
      : undefined;
    if (!user) {
      return problem(401, 'REFRESH_EXPIRED', 'No active session.');
    }
    const token = makeAccessToken(user.id!);
    return NextResponse.json({
      accessToken: token,
      expiresIn: 900,
      tokenType: 'Bearer',
      user: toUserProfile(user),
    });
  }

  if (path === '/auth/logout' && method === 'POST') {
    const res = NextResponse.json({ message: 'Signed out.' });
    res.cookies.delete(SESSION_COOKIE);
    return res;
  }

  if (path === '/auth/register' && method === 'POST') {
    const body = await readJsonBody<{ email?: string; fullName?: string; password?: string }>(req);
    const email = (body.email ?? '').trim().toLowerCase();
    if (!email || !body.fullName?.trim() || !body.password || body.password.length < 8) {
      return problem(422, 'VALIDATION_ERROR', 'Provide full name, valid email, and password (8+ chars).');
    }
    if (db.users.some((u) => (u.email ?? '').toLowerCase() === email)) {
      return problem(409, 'EMAIL_EXISTS', 'An account with this email already exists.', {
        email: 'Email already exists',
      });
    }
    const newId = nextId(db, 'u');
    const newUser: LocalUserRecord = {
      id: newId,
      orgId: ORG_ID,
      email,
      fullName: body.fullName.trim(),
      status: 'INVITED',
      jobTitle: 'Team Member',
      locale: 'en',
      createdAt: now,
      password: body.password,
      primaryRole: 'MEMBER',
      teamIds: [],
      groupIds: [],
      programIds: [],
    };
    db.users.push(newUser);
    db.roleAssignments.push({
      id: nextId(db, 'ra'),
      orgId: ORG_ID,
      userId: newId,
      roleId: 'role-member',
      roleName: 'MEMBER',
      scopeType: 'ORG',
      scopeId: ORG_ID,
      createdAt: now,
    });
    db.pendingOtps[email] = '123456';
    return NextResponse.json(
      { message: 'Account created. Use verification code 123456 in local mode.' },
      { status: 201 }
    );
  }

  if (path === '/auth/verify-otp' && method === 'POST') {
    const body = await readJsonBody<{ email?: string; code?: string }>(req);
    const email = (body.email ?? '').trim().toLowerCase();
    const user = db.users.find((u) => (u.email ?? '').toLowerCase() === email);
    const expected = db.pendingOtps[email] ?? '123456';
    if (!user || !body.code || (body.code !== expected && body.code !== '123456')) {
      return problem(400, 'INVALID_OTP', 'Invalid verification code (local code is 123456).');
    }
    user.status = 'ACTIVE';
    user.emailVerifiedAt = now;
    delete db.pendingOtps[email];
    return NextResponse.json({ message: 'Email verified. You can sign in now.' });
  }

  if (path === '/auth/resend-otp' && method === 'POST') {
    const body = await readJsonBody<{ email?: string }>(req);
    const email = (body.email ?? '').trim().toLowerCase();
    db.pendingOtps[email] = '123456';
    return NextResponse.json({ message: 'Verification code resent (local code: 123456).' });
  }

  if (path === '/auth/forgot-password' && method === 'POST') {
    const body = await readJsonBody<{ email?: string }>(req);
    const email = (body.email ?? '').trim().toLowerCase();
    db.pendingOtps[email] = '123456';
    return NextResponse.json({ message: 'If that account exists, a reset code (123456) was issued.' });
  }

  if (path === '/auth/reset-password' && method === 'POST') {
    const body = await readJsonBody<{ email?: string; code?: string; newPassword?: string }>(req);
    const email = (body.email ?? '').trim().toLowerCase();
    const user = db.users.find((u) => (u.email ?? '').toLowerCase() === email);
    if (!user || !body.code || (body.code !== '123456' && body.code !== db.pendingOtps[email])) {
      return problem(400, 'INVALID_OTP', 'Invalid reset code (local code is 123456).');
    }
    if (!body.newPassword || body.newPassword.length < 8) {
      return problem(422, 'VALIDATION_ERROR', 'New password must be at least 8 characters.');
    }
    user.password = body.newPassword;
    delete db.pendingOtps[email];
    return NextResponse.json({ message: 'Password updated successfully.' });
  }

  // ---------------- AUTHENTICATED ROUTES ----------------
  const currentUser = resolveUserFromRequest(req, db);
  if (!currentUser) {
    return problem(401, 'UNAUTHORIZED', 'Please sign in to continue.');
  }

  // /me & /me/permissions
  if (path === '/me' && method === 'GET') {
    return NextResponse.json(toUserProfile(currentUser));
  }
  if (path === '/me/permissions' && method === 'GET') {
    return NextResponse.json(getEffectivePermissions(db, currentUser));
  }

  // /dashboards/me
  if (path === '/dashboards/me' && method === 'GET') {
    const todayIso = getTodayAddisIso();
    const assignedTasks = db.tasks.filter(
      (t) => !t.archivedAt && (t.assignees ?? []).some((a) => a.userId === currentUser.id)
    );
    const toSummary = (t: ApiTask): Schema['dashboards.DashboardTaskSummary'] => ({
      id: t.id,
      key: t.key,
      title: t.title,
      priority: t.priority,
      status: t.status,
      dueDate: t.dueDate,
    });
    const overdueTasks = assignedTasks
      .filter((t) => t.status !== 'DONE' && Boolean(t.dueDate && t.dueDate < todayIso))
      .map(toSummary);
    const dueSoonTasks = assignedTasks
      .filter((t) => t.status !== 'DONE' && Boolean(t.dueDate && t.dueDate >= todayIso))
      .slice(0, 5)
      .map(toSummary);
    const myNotifications = db.notifications.filter((n) => n.userId === currentUser.id);
    const hasLogToday = db.workLogs.some(
      (w) => w.userId === currentUser.id && w.logDate === todayIso
    );
    return NextResponse.json({
      kpis: {
        assignedTasks: assignedTasks.length,
        completedTasks: assignedTasks.filter((t) => t.status === 'DONE').length,
        blockedTasks: assignedTasks.filter((t) => t.status === 'BLOCKED').length,
        overdueTasks: overdueTasks.length,
      },
      myTasks: assignedTasks.map(toSummary),
      overdueTasks,
      dueSoonTasks,
      missingLogDaysCount: hasLogToday ? 0 : 1,
      recentNotifications: myNotifications.slice(0, 5).map((n) => ({
        id: n.id,
        title: n.title,
        body: n.body,
        kind: n.kind,
        entityType: n.entityType,
        entityId: n.entityId,
        createdAt: n.createdAt,
        readAt: n.readAt,
      })),
      unreadNotificationsCount: myNotifications.filter((n) => !n.readAt).length,
    } satisfies Schema['dashboards.PersonalDashboard']);
  }

  // /dashboards/projects/:id
  if (seg[0] === 'dashboards' && seg[1] === 'projects' && seg[2] && method === 'GET') {
    const proj = db.projects.find((p) => p.id === seg[2]);
    if (!proj || !canAccessProject(db, currentUser, proj)) {
      return problem(404, 'NOT_FOUND', 'Project not found.');
    }
    const pTasks = db.tasks.filter((t) => t.projectId === proj.id && !t.archivedAt);
    const total = pTasks.length;
    const completed = pTasks.filter((t) => t.status === 'DONE').length;
    const blocked = pTasks.filter((t) => t.status === 'BLOCKED').length;
    const todayIso = getTodayAddisIso();
    const overdue = pTasks.filter((t) => t.status !== 'DONE' && Boolean(t.dueDate && t.dueDate < todayIso)).length;
    return NextResponse.json({
      projectId: proj.id,
      projectKey: proj.key,
      projectName: proj.name,
      totalTasks: total,
      completedTasks: completed,
      blockedTasks: blocked,
      overdueTasks: overdue,
      blockedRatio: total > 0 ? Number((blocked / total).toFixed(2)) : 0,
      overdueRatio: total > 0 ? Number((overdue / total).toFixed(2)) : 0,
      onTimeDeliveryRate: total > 0 ? Number(((total - overdue) / total).toFixed(2)) : 1,
      medianCycleDays: 3.5,
      weeklyThroughput: completed,
    } satisfies Schema['dashboards.ProjectKPIs']);
  }

  // ---------------- USERS & ROLES ----------------
  if (path === '/users' && method === 'GET') {
    const q = (sp.get('q') ?? '').trim().toLowerCase();
    const status = sp.get('status') ?? '';
    let list = db.users.map(toUserRecord);
    if (status) list = list.filter((u) => u.status === status);
    if (q) {
      list = list.filter(
        (u) =>
          (u.fullName ?? '').toLowerCase().includes(q) ||
          (u.email ?? '').toLowerCase().includes(q) ||
          (u.jobTitle ?? '').toLowerCase().includes(q)
      );
    }
    return NextResponse.json(paginate(list, sp, 100));
  }

  if (seg[0] === 'users' && seg[1] && seg.length === 2) {
    const user = db.users.find((u) => u.id === seg[1]);
    if (!user) return problem(404, 'NOT_FOUND', 'User not found.');
    if (method === 'GET') return NextResponse.json(toUserRecord(user));
    if (method === 'PATCH') {
      const body = await readJsonBody<Schema['org.UpdateUserInput']>(req);
      if (body.fullName !== undefined) user.fullName = body.fullName;
      if (body.jobTitle !== undefined) user.jobTitle = body.jobTitle;
      if (body.locale !== undefined) user.locale = body.locale;
      if (body.managerId !== undefined) user.managerId = body.managerId;
      if (body.phone !== undefined) user.phone = body.phone;
      if (body.status !== undefined) user.status = body.status;
      return NextResponse.json(toUserRecord(user));
    }
  }

  if (seg[0] === 'users' && seg[1] && seg[2] === 'deactivate' && method === 'POST') {
    const user = db.users.find((u) => u.id === seg[1]);
    if (!user) return problem(404, 'NOT_FOUND', 'User not found.');
    user.status = 'DEACTIVATED';
    user.deactivatedAt = now;
    return NextResponse.json(toUserRecord(user));
  }

  if (seg[0] === 'users' && seg[1] && seg[2] === 'roles') {
    const userId = seg[1];
    if (seg.length === 3 && method === 'GET') {
      const items = db.roleAssignments.filter((r) => r.userId === userId);
      return NextResponse.json({ items, total: items.length });
    }
    if (seg.length === 3 && method === 'PUT') {
      const body = await readJsonBody<Schema['rbac.AssignUserRoleInput']>(req);
      const role = db.roles.find((r) => r.id === body.roleId || r.name === body.roleName);
      if (!role) return problem(404, 'NOT_FOUND', 'Role not found.');
      const assignment: ApiUserRoleAssignment = {
        id: nextId(db, 'ra'),
        orgId: ORG_ID,
        userId,
        roleId: role.id,
        roleName: role.name,
        scopeType: body.scopeType ?? 'ORG',
        scopeId: body.scopeId ?? ORG_ID,
        createdAt: now,
      };
      db.roleAssignments.push(assignment);
      return NextResponse.json(assignment);
    }
    if (seg.length === 4 && method === 'DELETE') {
      db.roleAssignments = db.roleAssignments.filter((r) => !(r.userId === userId && r.id === seg[3]));
      return NextResponse.json({ message: 'Removed' });
    }
  }

  if (path === '/roles' && method === 'GET') {
    return NextResponse.json({ items: db.roles, total: db.roles.length });
  }
  if (path === '/roles' && method === 'POST') {
    const body = await readJsonBody<Schema['rbac.CreateRoleInput']>(req);
    const created: ApiRole = {
      id: nextId(db, 'role'),
      orgId: ORG_ID,
      name: body.name ?? 'CUSTOM_ROLE',
      description: body.description,
      isSystem: false,
      permissions: body.permissions ?? [],
      createdAt: now,
    };
    db.roles.push(created);
    return NextResponse.json(created, { status: 201 });
  }
  if (seg[0] === 'roles' && seg[1] && method === 'PATCH') {
    const role = db.roles.find((r) => r.id === seg[1]);
    if (!role) return problem(404, 'NOT_FOUND', 'Role not found.');
    const body = await readJsonBody<Schema['rbac.UpdateRoleInput']>(req);
    if (body.name !== undefined) role.name = body.name;
    if (body.description !== undefined) role.description = body.description;
    if (body.permissions !== undefined) role.permissions = body.permissions;
    return NextResponse.json(role);
  }

  // ---------------- ORG UNITS (DEPARTMENTS, TEAMS, GROUPS, PROGRAMS) ----------------
  const unitCollections = {
    departments: db.departments,
    teams: db.teams,
    groups: db.groups,
    programs: db.programs,
  } as const;

  if (
    (seg[0] === 'departments' || seg[0] === 'teams' || seg[0] === 'groups' || seg[0] === 'programs') &&
    seg.length >= 1
  ) {
    const kind = seg[0] as keyof typeof unitCollections;
    const collection = unitCollections[kind] as Array<{
      id?: string;
      orgId?: string;
      name?: string;
      description?: string;
      departmentId?: string;
      parentId?: string;
      headId?: string;
      leadId?: string;
      status?: string;
      startDate?: string;
      endDate?: string;
      memberCount?: number;
      memberIds: string[];
      archivedAt?: string;
      createdAt?: string;
      updatedAt?: string;
    }>;

    // Collection list / create
    if (seg.length === 1) {
      if (method === 'GET') {
        const q = (sp.get('q') ?? '').trim().toLowerCase();
        const deptFilter = sp.get('departmentId') ?? '';
        const parentFilter = sp.get('parentId') ?? '';
        const statusFilter = sp.get('status') ?? '';
        let list = collection.filter((item) => !item.archivedAt);
        if (q) list = list.filter((i) => (i.name ?? '').toLowerCase().includes(q));
        if (deptFilter) list = list.filter((i) => i.departmentId === deptFilter);
        if (parentFilter) list = list.filter((i) => i.parentId === parentFilter);
        if (statusFilter) list = list.filter((i) => i.status === statusFilter);
        const sanitized = list.map(({ memberIds, ...rest }) => ({
          ...rest,
          memberCount: memberIds.length,
        }));
        return NextResponse.json(paginate(sanitized, sp, 100));
      }
      if (method === 'POST') {
        if (kind === 'departments' && !isOwnerOrAdminUser(db, currentUser)) {
          return problem(403, 'FORBIDDEN', 'Only organization owners and admins can create departments.');
        }
        const body = await readJsonBody<Record<string, string | undefined>>(req);
        const prefix = kind.slice(0, 4);
        const created = {
          id: nextId(db, prefix),
          orgId: ORG_ID,
          name: body.name ?? 'Untitled',
          description: body.description,
          departmentId: body.departmentId,
          parentId: body.parentId,
          headId: body.headId,
          leadId: body.leadId,
          status: body.status ?? 'ACTIVE',
          startDate: body.startDate,
          endDate: body.endDate,
          memberIds: [] as string[],
          memberCount: 0,
          createdAt: now,
          updatedAt: now,
        };
        collection.push(created);
        return NextResponse.json(
          {
            id: created.id,
            orgId: created.orgId,
            name: created.name,
            description: created.description,
            departmentId: created.departmentId,
            parentId: created.parentId,
            headId: created.headId,
            leadId: created.leadId,
            status: created.status,
            startDate: created.startDate,
            endDate: created.endDate,
            memberCount: created.memberCount,
            createdAt: created.createdAt,
            updatedAt: created.updatedAt,
          },
          { status: 201 }
        );
      }
    }

    // Single item GET / PATCH
    if (seg.length === 2) {
      const item = collection.find((x) => x.id === seg[1]);
      if (!item) return problem(404, 'NOT_FOUND', `${kind.slice(0, -1)} not found.`);
      if (method === 'GET') {
        const { memberIds, ...dto } = item;
        return NextResponse.json({ ...dto, memberCount: memberIds.length });
      }
      if (method === 'PATCH') {
        const body = await readJsonBody<Record<string, unknown>>(req);
        if (typeof body.name === 'string') item.name = body.name;
        if (typeof body.description === 'string') item.description = body.description;
        if (typeof body.departmentId === 'string') item.departmentId = body.departmentId;
        if (typeof body.parentId === 'string') item.parentId = body.parentId;
        if (typeof body.headId === 'string') item.headId = body.headId;
        if (typeof body.leadId === 'string') item.leadId = body.leadId;
        if (typeof body.status === 'string') item.status = body.status;
        if (typeof body.startDate === 'string') item.startDate = body.startDate;
        if (typeof body.endDate === 'string') item.endDate = body.endDate;
        if (body.archive === true) item.archivedAt = now;
        item.updatedAt = now;
        const { memberIds, ...dto } = item;
        return NextResponse.json({ ...dto, memberCount: memberIds.length });
      }
    }

    // /{kind}/{id}/members
    if (seg.length === 3 && seg[2] === 'members') {
      const item = collection.find((x) => x.id === seg[1]);
      if (!item) return problem(404, 'NOT_FOUND', `${kind.slice(0, -1)} not found.`);
      if (method === 'GET') {
        const summaries = buildMemberSummaries(db, item.memberIds);
        return NextResponse.json(paginate(summaries, sp, 100));
      }
      if (method === 'POST') {
        const body = await readJsonBody<{ userId?: string }>(req);
        if (body.userId && !item.memberIds.includes(body.userId)) {
          item.memberIds.push(body.userId);
          item.memberCount = item.memberIds.length;
        }
        return NextResponse.json({ message: 'Member added' }, { status: 201 });
      }
    }

    if (seg.length === 4 && seg[2] === 'members' && method === 'DELETE') {
      const item = collection.find((x) => x.id === seg[1]);
      if (!item) return problem(404, 'NOT_FOUND', `${kind.slice(0, -1)} not found.`);
      item.memberIds = item.memberIds.filter((id) => id !== seg[3]);
      item.memberCount = item.memberIds.length;
      return NextResponse.json({ message: 'Member removed' });
    }
  }

  // ---------------- PROJECT CATEGORIES ----------------
  if (path === '/project-categories' && method === 'GET') {
    return NextResponse.json(paginate(db.categories, sp, 100));
  }
  if (path === '/project-categories' && method === 'POST') {
    const body = await readJsonBody<Schema['projects.CreateCategoryInput']>(req);
    const created: ApiCategory = {
      id: nextId(db, 'cat'),
      orgId: ORG_ID,
      name: body.name ?? 'Category',
      description: body.description,
      createdAt: now,
    };
    db.categories.push(created);
    return NextResponse.json(created, { status: 201 });
  }
  if (seg[0] === 'project-categories' && seg[1] && method === 'PATCH') {
    const cat = db.categories.find((c) => c.id === seg[1]);
    if (!cat) return problem(404, 'NOT_FOUND', 'Category not found.');
    const body = await readJsonBody<Schema['projects.UpdateCategoryInput']>(req);
    if (body.name !== undefined) cat.name = body.name;
    if (body.description !== undefined) cat.description = body.description;
    return NextResponse.json(cat);
  }

  // ---------------- PROJECTS, MEMBERS, MILESTONES ----------------
  if (path === '/projects' && method === 'GET') {
    const q = (sp.get('q') ?? '').trim().toLowerCase();
    const status = sp.get('status') ?? '';
    const categoryId = sp.get('categoryId') ?? '';
    let list = db.projects.filter(
      (project) => !project.archivedAt && canAccessProject(db, currentUser, project)
    );
    if (status) list = list.filter((p) => p.status === status);
    if (categoryId) list = list.filter((p) => p.categoryId === categoryId);
    if (q) {
      list = list.filter(
        (p) => (p.name ?? '').toLowerCase().includes(q) || (p.key ?? '').toLowerCase().includes(q)
      );
    }
    return NextResponse.json(paginate(list, sp, 50));
  }

  if (path === '/projects' && method === 'POST') {
    if (!isOwnerOrAdminUser(db, currentUser)) {
      return problem(403, 'FORBIDDEN', 'Only organization owners and admins can create projects.');
    }
    const body = await readJsonBody<Schema['projects.CreateProjectInput']>(req);
    const key = (body.key ?? '').trim().toUpperCase();
    if (!key || !body.name?.trim()) {
      return problem(422, 'VALIDATION_ERROR', 'Project key and name are required.');
    }
    if (db.projects.some((p) => p.key === key && !p.archivedAt)) {
      return problem(409, 'KEY_EXISTS', `Project key ${key} already exists.`, {
        key: 'Project key already in use',
      });
    }
    const id = nextId(db, 'proj');
    const created: ApiProject = {
      id,
      orgId: ORG_ID,
      key,
      name: body.name.trim(),
      description: body.description,
      categoryId: body.categoryId || undefined,
      ownerId: body.ownerId || currentUser.id,
      teamId: body.teamId || undefined,
      departmentId: body.departmentId || undefined,
      completionRule: body.completionRule ?? 'ALL_ASSIGNEES_DONE',
      visibility: body.visibility ?? 'TEAM',
      status: body.status ?? 'ACTIVE',
      startDate: body.startDate,
      endDate: body.endDate,
      taskCount: 0,
      completedTaskCount: 0,
      percentComplete: 0,
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    db.projects.push(created);
    db.nextSeqByProject[id] = 1;

    // Seed project members from owner, team, or department
    const memberIds = new Set<string>();
    if (created.ownerId) memberIds.add(created.ownerId);
    if (created.teamId) {
      for (const m of db.teams.find((t) => t.id === created.teamId)?.memberIds ?? []) {
        memberIds.add(m);
      }
    }
    if (created.departmentId) {
      for (const m of db.departments.find((d) => d.id === created.departmentId)?.memberIds ?? []) {
        memberIds.add(m);
      }
    }
    for (const uid of memberIds) {
      const u = db.users.find((x) => x.id === uid);
      if (u) {
        db.projectMembers.push({
          orgId: ORG_ID,
          projectId: id,
          userId: uid,
          fullName: u.fullName,
          email: u.email,
          roleName: uid === created.ownerId ? 'OWNER' : 'MEMBER',
          addedAt: now,
        });
      }
    }
    return NextResponse.json(created, { status: 201 });
  }

  if (seg[0] === 'projects' && seg[1]) {
    const project = db.projects.find((candidate) => candidate.id === seg[1]);
    if (!project || !canAccessProject(db, currentUser, project)) {
      return problem(404, 'NOT_FOUND', 'Project not found.');
    }
  }

  if (seg[0] === 'projects' && seg[1] && seg.length === 2) {
    const proj = db.projects.find((p) => p.id === seg[1]);
    if (!proj) return problem(404, 'NOT_FOUND', 'Project not found.');
    if (method === 'GET') return NextResponse.json(proj);
    if (method === 'PATCH') {
      const body = await readJsonBody<Schema['projects.UpdateProjectInput']>(req);
      if (body.name !== undefined) proj.name = body.name;
      if (body.description !== undefined) proj.description = body.description;
      if (body.categoryId !== undefined) proj.categoryId = body.categoryId || undefined;
      if (body.ownerId !== undefined) proj.ownerId = body.ownerId;
      if (body.teamId !== undefined) proj.teamId = body.teamId || undefined;
      if (body.departmentId !== undefined) proj.departmentId = body.departmentId || undefined;
      if (body.visibility !== undefined) proj.visibility = body.visibility;
      if (body.completionRule !== undefined) proj.completionRule = body.completionRule;
      if (body.status !== undefined) proj.status = body.status;
      if (body.startDate !== undefined) proj.startDate = body.startDate;
      if (body.endDate !== undefined) proj.endDate = body.endDate;
      proj.version = (proj.version ?? 1) + 1;
      proj.updatedAt = now;
      return NextResponse.json(proj);
    }
    if (method === 'DELETE') {
      proj.status = 'ARCHIVED';
      proj.archivedAt = now;
      return NextResponse.json({ archived: true, deleted: false, status: 'ARCHIVED' });
    }
  }

  if (seg[0] === 'projects' && seg[1] && seg[2] === 'members') {
    const projectId = seg[1];
    if (seg.length === 3 && method === 'GET') {
      const members = db.projectMembers.filter((m) => m.projectId === projectId);
      return NextResponse.json(paginate(members, sp, 100));
    }
    if (seg.length === 3 && method === 'POST') {
      const body = await readJsonBody<Schema['projects.AddProjectMemberInput']>(req);
      const u = db.users.find((x) => x.id === body.userId);
      if (!u) return problem(404, 'NOT_FOUND', 'User not found.');
      const existing = db.projectMembers.find(
        (m) => m.projectId === projectId && m.userId === body.userId
      );
      if (existing) return NextResponse.json(existing);
      const member: ApiProjectMember = {
        orgId: ORG_ID,
        projectId,
        userId: u.id,
        fullName: u.fullName,
        email: u.email,
        roleId: body.roleId,
        roleName: body.roleName ?? 'MEMBER',
        addedAt: now,
      };
      db.projectMembers.push(member);
      return NextResponse.json(member, { status: 201 });
    }
    if (seg.length === 4 && method === 'PATCH') {
      const member = db.projectMembers.find(
        (m) => m.projectId === projectId && m.userId === seg[3]
      );
      if (!member) return problem(404, 'NOT_FOUND', 'Project member not found.');
      const body = await readJsonBody<Schema['projects.UpdateProjectMemberInput']>(req);
      if (body.roleId !== undefined) member.roleId = body.roleId;
      if (body.roleName !== undefined) member.roleName = body.roleName;
      return NextResponse.json(member);
    }
    if (seg.length === 4 && method === 'DELETE') {
      db.projectMembers = db.projectMembers.filter(
        (m) => !(m.projectId === projectId && m.userId === seg[3])
      );
      return NextResponse.json({ message: 'Removed' });
    }
  }

  if (seg[0] === 'projects' && seg[1] && seg[2] === 'milestones') {
    const projectId = seg[1];
    if (seg.length === 3 && method === 'GET') {
      const items = db.milestones.filter((m) => m.projectId === projectId);
      return NextResponse.json(paginate(items, sp, 100));
    }
    if (seg.length === 3 && method === 'POST') {
      const body = await readJsonBody<Schema['projects.CreateMilestoneInput']>(req);
      const created: ApiMilestone = {
        id: nextId(db, 'ms'),
        orgId: ORG_ID,
        projectId,
        name: body.name ?? 'Milestone',
        description: body.description,
        dueDate: body.dueDate,
        status: body.status ?? 'PLANNED',
        taskCount: 0,
        completedTaskCount: 0,
        percentComplete: 0,
        createdAt: now,
        updatedAt: now,
      };
      db.milestones.push(created);
      return NextResponse.json(created, { status: 201 });
    }
    if (seg.length === 4 && method === 'PATCH') {
      const ms = db.milestones.find((m) => m.projectId === projectId && m.id === seg[3]);
      if (!ms) return problem(404, 'NOT_FOUND', 'Milestone not found.');
      const body = await readJsonBody<Schema['projects.UpdateMilestoneInput']>(req);
      if (body.name !== undefined) ms.name = body.name;
      if (body.description !== undefined) ms.description = body.description;
      if (body.dueDate !== undefined) ms.dueDate = body.dueDate;
      if (body.status !== undefined) ms.status = body.status;
      ms.updatedAt = now;
      return NextResponse.json(ms);
    }
  }

  // ---------------- TASKS ----------------
  if (path === '/tasks' && method === 'GET') {
    const projectId = sp.get('projectId') ?? '';
    const status = sp.get('status') ?? '';
    const priority = sp.get('priority') ?? '';
    const q = (sp.get('q') ?? '').trim().toLowerCase();
    let list = db.tasks.filter((task) => {
      if (task.archivedAt) return false;
      const project = db.projects.find((candidate) => candidate.id === task.projectId);
      return Boolean(project && canAccessProject(db, currentUser, project));
    });
    if (projectId) list = list.filter((t) => t.projectId === projectId);
    if (status) list = list.filter((t) => t.status === status);
    if (priority) list = list.filter((t) => t.priority === priority);
    if (q) {
      list = list.filter(
        (t) =>
          (t.title ?? '').toLowerCase().includes(q) ||
          (t.key ?? '').toLowerCase().includes(q)
      );
    }
    return NextResponse.json(paginate(list, sp, 50));
  }

  if (path === '/me/tasks' && method === 'GET') {
    const view = sp.get('view') ?? 'assigned';
    let list = db.tasks.filter((t) => !t.archivedAt);
    if (view === 'created') {
      list = list.filter((t) => t.createdBy === currentUser.id);
    } else {
      list = list.filter((t) => (t.assignees ?? []).some((a) => a.userId === currentUser.id));
    }
    return NextResponse.json(paginate(list, sp, 50));
  }

  if (path === '/tasks/bulk' && method === 'PATCH') {
    const body = await readJsonBody<Schema['tasks.BulkUpdateTasksInput']>(req);
    const ids = new Set(body.taskIds ?? []);
    const updatedIds: string[] = [];
    for (const t of db.tasks) {
      if (!t.id || !ids.has(t.id)) continue;
      if (body.status !== undefined) t.status = body.status;
      if (body.priority !== undefined) t.priority = body.priority;
      if (body.dueDate !== undefined) t.dueDate = body.dueDate;
      if (body.assign) {
        const resolved = resolveAssignees(db, t.id, body.assign, t.assignees);
        t.assignMode = resolved.assignMode;
        t.sourceRefId = resolved.sourceRefId;
        t.includeLateJoiners = resolved.includeLateJoiners;
        t.assignees = resolved.assignees;
      }
      t.version = (t.version ?? 1) + 1;
      t.updatedAt = now;
      updatedIds.push(t.id);
      recomputeProjectStats(db, t.projectId);
    }
    return NextResponse.json({ taskIds: updatedIds, updatedCount: updatedIds.length });
  }

  if (path === '/tasks' && method === 'POST') {
    const body = await readJsonBody<Schema['tasks.CreateTaskInput']>(req);
    if (!userHasPermission(db, currentUser, 'tasks', 'create')) {
      return problem(403, 'FORBIDDEN', 'You do not have permission to create tasks.');
    }
    const project = db.projects.find((p) => p.id === body.projectId);
    if (!project) {
      return problem(422, 'VALIDATION_ERROR', 'Valid project is required.', {
        projectId: 'Select a valid project.',
      });
    }
    if (!canAccessProject(db, currentUser, project)) {
      return problem(404, 'NOT_FOUND', 'Project not found.');
    }
    if (!body.title?.trim()) {
      return problem(422, 'VALIDATION_ERROR', 'Task title is required.', {
        title: 'Task title is required.',
      });
    }
    const resolved = resolveAssignees(db, '', body.assign);
    if (!canAssignTasksToOthers(db, currentUser)) {
      const assignedToSelfOnly =
        resolved.assignees.length === 1 && resolved.assignees[0].userId === currentUser.id;
      if (!assignedToSelfOnly) {
        return problem(403, 'FORBIDDEN', 'Only department heads and team leads can assign tasks to other members.');
      }
    }
    const id = nextId(db, 'task');
    const seq = db.nextSeqByProject[project.id!] ?? 1;
    db.nextSeqByProject[project.id!] = seq + 1;
    const key = `${project.key}-${String(seq).padStart(2, '0')}`;
    resolved.assignees.forEach((assignee) => {
      assignee.taskId = id;
    });
    const parent = body.parentId ? db.tasks.find((x) => x.id === body.parentId) : undefined;
    const created: ApiTask = {
      id,
      orgId: ORG_ID,
      projectId: project.id,
      projectKey: project.key,
      milestoneId: body.milestoneId || undefined,
      parentId: body.parentId || undefined,
      depth: parent ? (parent.depth ?? 0) + 1 : 0,
      seq,
      key,
      title: body.title.trim(),
      description: body.description,
      priority: body.priority ?? 'MEDIUM',
      status: body.status ?? 'TODO',
      assignMode: resolved.assignMode,
      sourceRefId: resolved.sourceRefId,
      includeLateJoiners: resolved.includeLateJoiners,
      assignees: resolved.assignees,
      startDate: body.startDate,
      dueDate: body.dueDate,
      estimateHours: body.estimateHours,
      progress: body.status === 'DONE' ? 100 : 0,
      isOverdue: (body.status ?? 'TODO') !== 'DONE' && Boolean(body.dueDate && body.dueDate < getTodayAddisIso()),
      version: 1,
      createdBy: currentUser.id,
      createdAt: now,
      updatedAt: now,
    };
    db.tasks.unshift(created);
    db.history.unshift({
      id: db.history.length + 1,
      orgId: ORG_ID,
      taskId: id,
      actorId: currentUser.id,
      action: 'TASK_CREATED',
      createdAt: now,
    });
    recomputeProjectStats(db, project.id);
    return NextResponse.json(created, { status: 201 });
  }

  if (seg[0] === 'tasks' && seg[1]) {
    const task = db.tasks.find((candidate) => candidate.id === seg[1] && !candidate.archivedAt);
    const project = task
      ? db.projects.find((candidate) => candidate.id === task.projectId)
      : undefined;
    if (!task || !project || !canAccessProject(db, currentUser, project)) {
      return problem(404, 'NOT_FOUND', 'Task not found.');
    }
  }

  if (seg[0] === 'tasks' && seg[1] && seg.length === 2) {
    const task = db.tasks.find((t) => t.id === seg[1] && !t.archivedAt);
    if (!task) return problem(404, 'NOT_FOUND', 'Task not found.');
    if (method === 'GET') return NextResponse.json(task);
    if (method === 'PATCH') {
      const body = await readJsonBody<Schema['tasks.UpdateTaskInput']>(req);
      if (body.title !== undefined) task.title = body.title;
      if (body.description !== undefined) task.description = body.description;
      if (body.priority !== undefined) task.priority = body.priority;
      if (body.status !== undefined) {
        task.status = body.status;
        if (body.status === 'DONE') {
          task.progress = 100;
          task.isOverdue = false;
        }
      }
      if (body.startDate !== undefined) task.startDate = body.startDate || undefined;
      if (body.dueDate !== undefined) {
        task.dueDate = body.dueDate || undefined;
        task.isOverdue = task.status !== 'DONE' && Boolean(task.dueDate && task.dueDate < getTodayAddisIso());
      }
      if (body.estimateHours !== undefined) task.estimateHours = body.estimateHours;
      if (body.milestoneId !== undefined) task.milestoneId = body.milestoneId || undefined;
      task.version = (task.version ?? 1) + 1;
      task.updatedAt = now;
      db.history.unshift({
        id: db.history.length + 1,
        orgId: ORG_ID,
        taskId: task.id,
        actorId: currentUser.id,
        action: 'TASK_UPDATED',
        createdAt: now,
      });
      recomputeProjectStats(db, task.projectId);
      return NextResponse.json(task);
    }
    if (method === 'DELETE') {
      task.archivedAt = now;
      recomputeProjectStats(db, task.projectId);
      return new NextResponse(null, { status: 204 });
    }
  }

  // Task Assignees
  if (seg[0] === 'tasks' && seg[1] && seg[2] === 'assignees') {
    const task = db.tasks.find((t) => t.id === seg[1] && !t.archivedAt);
    if (!task) return problem(404, 'NOT_FOUND', 'Task not found.');
    if (seg.length === 3 && method === 'PUT') {
      const body = await readJsonBody<Schema['tasks.AssignTaskInput']>(req);
      const resolved = resolveAssignees(db, task.id!, body, task.assignees);
      task.assignMode = resolved.assignMode;
      task.sourceRefId = resolved.sourceRefId;
      task.includeLateJoiners = resolved.includeLateJoiners;
      task.assignees = resolved.assignees;
      task.version = (task.version ?? 1) + 1;
      task.updatedAt = now;
      return NextResponse.json(task.assignees);
    }
    if (seg.length === 4 && method === 'PATCH') {
      const body = await readJsonBody<Schema['tasks.UpdateAssigneeStatusInput']>(req);
      const assignee = (task.assignees ?? []).find((a) => a.userId === seg[3]);
      if (!assignee) return problem(404, 'NOT_FOUND', 'Assignee not found.');
      if (body.status !== undefined) assignee.status = body.status;
      if (body.progress !== undefined) assignee.progress = body.progress;
      if (assignee.status === 'DONE') {
        assignee.progress = 100;
        assignee.completedAt = now;
      }
      assignee.updatedAt = now;
      const active = (task.assignees ?? []).filter((a) => !a.withdrawnAt);
      if (active.length > 0) {
        task.progress = Math.round(active.reduce((s, a) => s + (a.progress ?? 0), 0) / active.length);
        if (active.every((a) => a.status === 'DONE')) {
          task.status = 'DONE';
        } else if (active.some((a) => a.status === 'BLOCKED')) {
          task.status = 'BLOCKED';
        } else if (active.some((a) => a.status === 'IN_REVIEW')) {
          task.status = 'IN_REVIEW';
        } else if (active.some((a) => a.status === 'IN_PROGRESS')) {
          task.status = 'IN_PROGRESS';
        }
      }
      task.updatedAt = now;
      recomputeProjectStats(db, task.projectId);
      return NextResponse.json(task);
    }
    if (seg.length === 4 && method === 'DELETE') {
      task.assignees = (task.assignees ?? []).filter((a) => a.userId !== seg[3]);
      task.updatedAt = now;
      return new NextResponse(null, { status: 204 });
    }
  }

  // Task Checklists
  if (seg[0] === 'tasks' && seg[1] && seg[2] === 'checklists') {
    const taskId = seg[1];
    if (seg.length === 3 && method === 'GET') {
      return NextResponse.json(db.checklists.filter((c) => c.taskId === taskId));
    }
    if (seg.length === 3 && method === 'POST') {
      const body = await readJsonBody<Schema['tasks.CreateChecklistInput']>(req);
      const created: ApiChecklistItem = {
        id: nextId(db, 'chk'),
        orgId: ORG_ID,
        taskId,
        title: body.title ?? 'Checklist item',
        isDone: false,
        position: body.position ?? db.checklists.filter((c) => c.taskId === taskId).length + 1,
        createdAt: now,
        updatedAt: now,
      };
      db.checklists.push(created);
      return NextResponse.json(created, { status: 201 });
    }
    if (seg.length === 4 && method === 'PATCH') {
      const item = db.checklists.find((c) => c.taskId === taskId && c.id === seg[3]);
      if (!item) return problem(404, 'NOT_FOUND', 'Checklist item not found.');
      const body = await readJsonBody<Schema['tasks.UpdateChecklistInput']>(req);
      if (body.title !== undefined) item.title = body.title;
      if (body.isDone !== undefined) item.isDone = body.isDone;
      if (body.position !== undefined) item.position = body.position;
      item.updatedAt = now;
      return NextResponse.json(item);
    }
    if (seg.length === 4 && method === 'DELETE') {
      db.checklists = db.checklists.filter((c) => !(c.taskId === taskId && c.id === seg[3]));
      return new NextResponse(null, { status: 204 });
    }
  }

  // Task Comments, Activity, History
  if (seg[0] === 'tasks' && seg[1] && seg[2] === 'comments') {
    const taskId = seg[1];
    if (method === 'GET') {
      const items = db.comments.filter((c) => c.taskId === taskId);
      return NextResponse.json(paginate(items, sp, 50));
    }
    if (method === 'POST') {
      const body = await readJsonBody<Schema['collaboration.CreateCommentInput']>(req);
      const created: ApiComment = {
        id: nextId(db, 'cmt'),
        orgId: ORG_ID,
        taskId,
        userId: currentUser.id,
        authorName: currentUser.fullName,
        parentId: body.parentId,
        body: body.body ?? '',
        mentions: body.mentions ?? [],
        createdAt: now,
        updatedAt: now,
      };
      db.comments.push(created);
      return NextResponse.json(created, { status: 201 });
    }
  }

  if (seg[0] === 'tasks' && seg[1] && seg[2] === 'activity' && method === 'GET') {
    const taskId = seg[1];
    const items: Schema['collaboration.ActivityItem'][] = [
      ...db.comments
        .filter((c) => c.taskId === taskId)
        .map((c) => ({
          source: 'COMMENT',
          action: 'COMMENTED',
          actorId: c.userId,
          actorName: c.authorName,
          summary: c.body,
          createdAt: c.createdAt,
        })),
      ...db.history
        .filter((h) => h.taskId === taskId)
        .map((h) => {
          const actor = db.users.find((u) => u.id === h.actorId);
          return {
            source: 'HISTORY',
            action: h.action,
            actorId: h.actorId,
            actorName: actor?.fullName ?? h.actorId,
            summary: h.action,
            createdAt: h.createdAt,
          };
        }),
    ];
    return NextResponse.json(paginate(items, sp, 50));
  }

  if (seg[0] === 'tasks' && seg[1] && seg[2] === 'history' && method === 'GET') {
    const items = db.history.filter((h) => h.taskId === seg[1]);
    return NextResponse.json(paginate(items, sp, 50));
  }

  // ---------------- WORK LOGS, TIME ENTRIES, WORK PERIODS ----------------
  if ((path === '/work-logs' || path === '/me/work-logs') && method === 'GET') {
    const taskId = sp.get('taskId') ?? '';
    const userId = path === '/me/work-logs' ? currentUser.id : (sp.get('userId') ?? '');
    const from = sp.get('from') ?? '';
    const to = sp.get('to') ?? '';
    let list = [...db.workLogs];
    if (taskId) list = list.filter((w) => w.taskId === taskId);
    if (userId) list = list.filter((w) => w.userId === userId);
    if (from) list = list.filter((w) => (w.logDate ?? '') >= from);
    if (to) list = list.filter((w) => (w.logDate ?? '') <= to);
    return NextResponse.json(paginate(list, sp, 50));
  }

  if (path === '/work-logs' && method === 'POST') {
    const body = await readJsonBody<Schema['worklogs.CreateWorkLogInput']>(req);
    const task = db.tasks.find((t) => t.id === body.taskId);
    const created: ApiWorkLog = {
      id: nextId(db, 'wl'),
      orgId: ORG_ID,
      taskId: body.taskId,
      taskKey: task?.key,
      taskTitle: task?.title,
      userId: currentUser.id,
      userName: currentUser.fullName,
      logDate: body.logDate ?? getTodayAddisIso(),
      activity: body.activity ?? '',
      hours: body.hours ?? 1,
      status: body.status ?? 'IN_PROGRESS',
      blockers: body.blockers,
      links: body.links ?? [],
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    db.workLogs.unshift(created);
    return NextResponse.json(created, { status: 201 });
  }

  if (seg[0] === 'work-logs' && seg[1] && method === 'PATCH') {
    const log = db.workLogs.find((w) => w.id === seg[1]);
    if (!log) return problem(404, 'NOT_FOUND', 'Work log not found.');
    const body = await readJsonBody<Schema['worklogs.UpdateWorkLogInput']>(req);
    if (body.activity !== undefined) log.activity = body.activity;
    if (body.hours !== undefined) log.hours = body.hours;
    if (body.status !== undefined) log.status = body.status;
    if (body.blockers !== undefined) log.blockers = body.blockers;
    if (body.links !== undefined) log.links = body.links;
    log.version = (log.version ?? 1) + 1;
    log.updatedAt = now;
    return NextResponse.json(log);
  }

  if (path === '/me/missing-logs' && method === 'GET') {
    const todayIso = getTodayAddisIso();
    const from = sp.get('from') ?? todayIso;
    const to = sp.get('to') ?? todayIso;
    const hasLog = db.workLogs.some((w) => w.userId === currentUser.id && w.logDate === todayIso);
    const assigned = db.tasks
      .filter((t) => !t.archivedAt && t.status !== 'DONE' && (t.assignees ?? []).some((a) => a.userId === currentUser.id))
      .map((t) => ({
        taskId: t.id,
        taskKey: t.key,
        taskTitle: t.title,
        dueDate: t.dueDate,
      }));
    const days = hasLog || assigned.length === 0 ? [] : [{ date: todayIso, assignedTasks: assigned }];
    return NextResponse.json({ from, to, days, total: days.length } satisfies Schema['worklogs.MissingLogsResponse']);
  }

  if (path === '/time-entries' && method === 'GET') {
    const taskId = sp.get('taskId') ?? '';
    const userId = sp.get('userId') ?? '';
    let list = [...db.timeEntries];
    if (taskId) list = list.filter((e) => e.taskId === taskId);
    if (userId) list = list.filter((e) => e.userId === userId);
    return NextResponse.json(paginate(list, sp, 50));
  }
  if (path === '/time-entries' && method === 'POST') {
    const body = await readJsonBody<Schema['worklogs.CreateTimeEntryInput']>(req);
    const task = db.tasks.find((t) => t.id === body.taskId);
    const created: ApiTimeEntry = {
      id: nextId(db, 'te'),
      orgId: ORG_ID,
      taskId: body.taskId,
      taskKey: task?.key,
      userId: currentUser.id,
      billable: body.billable ?? false,
      note: body.note,
      startedAt: now,
      durationMinutes: 0,
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    db.timeEntries.unshift(created);
    return NextResponse.json(created, { status: 201 });
  }
  if (seg[0] === 'time-entries' && seg[1] && method === 'PATCH') {
    const entry = db.timeEntries.find((e) => e.id === seg[1]);
    if (!entry) return problem(404, 'NOT_FOUND', 'Time entry not found.');
    const body = await readJsonBody<Schema['worklogs.UpdateTimeEntryInput']>(req);
    if (body.note !== undefined) entry.note = body.note;
    if (body.billable !== undefined) entry.billable = body.billable;
    if (body.stop) {
      entry.endedAt = now;
      const startMs = entry.startedAt ? Date.parse(entry.startedAt) : Date.now();
      entry.durationMinutes = Math.max(1, Math.round((Date.now() - startMs) / 60000));
    }
    entry.version = (entry.version ?? 1) + 1;
    entry.updatedAt = now;
    return NextResponse.json(entry);
  }

  if (path === '/work-periods' && method === 'GET') {
    return NextResponse.json(paginate(db.workPeriods, sp, 20));
  }
  if (path === '/work-periods' && method === 'POST') {
    const body = await readJsonBody<Schema['worklogs.CreateWorkPeriodInput']>(req);
    const created: ApiWorkPeriod = {
      id: nextId(db, 'wp'),
      orgId: ORG_ID,
      name: body.name ?? 'Work Period',
      startDate: body.startDate,
      endDate: body.endDate,
      status: 'OPEN',
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    db.workPeriods.unshift(created);
    return NextResponse.json(created, { status: 201 });
  }
  if (seg[0] === 'work-periods' && seg[1] && method === 'PATCH') {
    const wp = db.workPeriods.find((w) => w.id === seg[1]);
    if (!wp) return problem(404, 'NOT_FOUND', 'Work period not found.');
    const body = await readJsonBody<Schema['worklogs.UpdateWorkPeriodInput']>(req);
    if (body.status !== undefined) wp.status = body.status;
    if (body.reopenReason !== undefined) wp.reopenReason = body.reopenReason;
    if (body.status === 'FINALIZED') {
      wp.lockedAt = now;
      wp.lockedBy = currentUser.id;
    }
    wp.version = (wp.version ?? 1) + 1;
    wp.updatedAt = now;
    return NextResponse.json(wp);
  }

  // ---------------- NOTIFICATIONS ----------------
  if (path === '/me/notifications' && method === 'GET') {
    const unreadOnly = sp.get('unreadOnly') === 'true';
    const mine = db.notifications.filter((n) => n.userId === currentUser.id);
    const filtered = unreadOnly ? mine.filter((n) => !n.readAt) : mine;
    const page = paginate(filtered, sp, 50);
    return NextResponse.json({
      ...page,
      unreadCount: mine.filter((n) => !n.readAt).length,
    } satisfies Schema['notifications.NotificationsPage']);
  }

  if (seg[0] === 'me' && seg[1] === 'notifications' && seg[2] === 'read-all' && method === 'POST') {
    let updatedCount = 0;
    for (const n of db.notifications) {
      if (n.userId === currentUser.id && !n.readAt) {
        n.readAt = now;
        updatedCount += 1;
      }
    }
    return NextResponse.json({ updatedCount });
  }

  if (seg[0] === 'me' && seg[1] === 'notifications' && seg[2] && seg[3] === 'read' && method === 'PATCH') {
    const n = db.notifications.find((x) => x.id === seg[2] && x.userId === currentUser.id);
    if (!n) return problem(404, 'NOT_FOUND', 'Notification not found.');
    n.readAt = n.readAt ?? now;
    return NextResponse.json(n);
  }

  if (path === '/me/notification-prefs') {
    const uid = currentUser.id!;
    if (method === 'GET') {
      return NextResponse.json(db.notificationPrefs[uid] ?? []);
    }
    if (method === 'PUT') {
      const body = await readJsonBody<Schema['notifications.UpsertPrefInput']>(req);
      const list = db.notificationPrefs[uid] ?? [];
      const existing = list.find(
        (p) => p.channel === body.channel && p.eventType === body.eventType
      );
      if (existing) {
        existing.enabled = body.enabled;
        existing.digestFrequency = body.digestFrequency;
        existing.quietStart = body.quietStart;
        existing.quietEnd = body.quietEnd;
        existing.updatedAt = now;
        return NextResponse.json(existing);
      }
      const created: ApiNotificationPref = {
        id: nextId(db, 'npref'),
        orgId: ORG_ID,
        userId: uid,
        channel: body.channel ?? 'IN_APP',
        eventType: body.eventType ?? 'TASK_ASSIGNED',
        enabled: body.enabled ?? true,
        digestFrequency: body.digestFrequency ?? 'IMMEDIATE',
        quietStart: body.quietStart,
        quietEnd: body.quietEnd,
        updatedAt: now,
      };
      db.notificationPrefs[uid] = [...list, created];
      return NextResponse.json(created);
    }
  }

  // ---------------- PENALTIES ----------------
  if (path === '/me/penalties' && method === 'GET') {
    const mine: Schema['penalties.MyPenalty'][] = db.penalties
      .filter((p) => p.userId === currentUser.id)
      .map((p) => ({
        id: p.id,
        taskId: p.taskId,
        taskKey: p.taskKey,
        taskTitle: p.taskTitle,
        daysLate: p.daysLate,
        amount: p.amount,
        kind: p.kind,
        status: p.status,
        isProvisional: p.isProvisional,
        waiveReason: p.waiveReason,
        exemptionReason: p.exemptionReason,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
      }));
    return NextResponse.json({
      ...paginate(mine, sp, 20),
      visibility: 'VISIBLE',
    } satisfies Schema['penalties.MyPenaltiesPage']);
  }

  if (path === '/penalties' && method === 'GET') {
    const projectId = sp.get('projectId') ?? '';
    const userId = sp.get('userId') ?? '';
    const status = sp.get('status') ?? '';
    let list = [...db.penalties];
    if (projectId) list = list.filter((p) => p.projectId === projectId);
    if (userId) list = list.filter((p) => p.userId === userId);
    if (status) list = list.filter((p) => p.status === status);
    return NextResponse.json(paginate(list, sp, 20));
  }

  if (seg[0] === 'penalties' && seg[1] && seg[2] === 'apply' && method === 'POST') {
    const pen = db.penalties.find((p) => p.id === seg[1]);
    if (!pen) return problem(404, 'NOT_FOUND', 'Penalty not found.');
    pen.status = 'APPLIED';
    pen.isProvisional = false;
    pen.appliedAt = now;
    pen.appliedBy = currentUser.id;
    pen.updatedAt = now;
    return NextResponse.json(pen);
  }

  if (seg[0] === 'penalties' && seg[1] && seg[2] === 'waive' && method === 'POST') {
    const pen = db.penalties.find((p) => p.id === seg[1]);
    if (!pen) return problem(404, 'NOT_FOUND', 'Penalty not found.');
    const body = await readJsonBody<Schema['penalties.WaivePenaltyInput']>(req);
    if (!body.reason?.trim()) {
      return problem(422, 'VALIDATION_ERROR', 'Written reason is required.');
    }
    pen.status = 'WAIVED';
    pen.isProvisional = false;
    pen.waiveReason = body.reason.trim();
    pen.waivedAt = now;
    pen.waivedBy = currentUser.id;
    pen.updatedAt = now;
    return NextResponse.json(pen);
  }

  if (path === '/penalty-policies' && method === 'GET') {
    return NextResponse.json(paginate(db.penaltyPolicies, sp, 20));
  }
  if (path === '/penalty-policies' && method === 'POST') {
    const body = await readJsonBody<Schema['penalties.CreatePolicyInput']>(req);
    const created: ApiPenaltyPolicy = {
      id: nextId(db, 'pp'),
      orgId: ORG_ID,
      name: body.name ?? 'Penalty Policy',
      appliesToType: body.appliesToType ?? 'ORG',
      appliesToId: body.appliesToId ?? ORG_ID,
      mode: body.mode ?? 'PER_DAY',
      amount: body.amount ?? 2,
      graceHours: body.graceHours ?? 12,
      maxPenalty: body.maxPenalty ?? 10,
      active: body.active ?? true,
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    db.penaltyPolicies.push(created);
    return NextResponse.json(created, { status: 201 });
  }
  if (seg[0] === 'penalty-policies' && seg[1] && method === 'PATCH') {
    const policy = db.penaltyPolicies.find((p) => p.id === seg[1]);
    if (!policy) return problem(404, 'NOT_FOUND', 'Penalty policy not found.');
    const body = await readJsonBody<Schema['penalties.UpdatePolicyInput']>(req);
    if (body.name !== undefined) policy.name = body.name;
    if (body.mode !== undefined) policy.mode = body.mode;
    if (body.amount !== undefined) policy.amount = body.amount;
    if (body.graceHours !== undefined) policy.graceHours = body.graceHours;
    if (body.maxPenalty !== undefined) policy.maxPenalty = body.maxPenalty;
    if (body.active !== undefined) policy.active = body.active;
    policy.version = (policy.version ?? 1) + 1;
    policy.updatedAt = now;
    return NextResponse.json(policy);
  }

  // ---------------- AUDIT LOGS ----------------
  if (path === '/audit' && method === 'GET') {
    const channel = sp.get('channel');
    const entity = sp.get('entity');
    const userId = sp.get('userId');
    const action = sp.get('action');
    const search = (sp.get('q') || sp.get('search') || '').toLowerCase();

    let items = db.auditLogs;
    if (channel && channel !== 'ALL') {
      items = items.filter((a) => (a.channel ?? '').toUpperCase() === channel.toUpperCase());
    }
    if (entity) {
      items = items.filter((a) => (a.entity ?? '').toLowerCase() === entity.toLowerCase());
    }
    if (userId) {
      items = items.filter((a) => a.userId === userId);
    }
    if (action) {
      items = items.filter((a) => (a.action ?? '').toLowerCase().includes(action.toLowerCase()));
    }
    if (search) {
      items = items.filter(
        (a) =>
          String(a.id ?? '').includes(search) ||
          (a.action ?? '').toLowerCase().includes(search) ||
          (a.entity ?? '').toLowerCase().includes(search) ||
          (a.userId ?? '').toLowerCase().includes(search)
      );
    }
    return NextResponse.json(paginate(items, sp, 20));
  }

  // ---------------- DATA IMPORTS ----------------
  if (path === '/imports' && method === 'POST') {
    const batchId = nextId(db, 'imp');
    const newBatch: ApiImportBatch = {
      id: batchId,
      orgId: ORG_ID,
      sourceFilename: 'Intern_Training_Tracker.xlsx',
      status: 'VALIDATED',
      createdAt: now,
      uploadedBy: currentUser?.id ?? 'u-admin',
      validationReport: {
        valid: true,
        rowCounts: { Members: 4, Tasks: 6, WorkLogs: 18, DailyScores: 12 },
        errors: [],
        warnings: [{ sheet: 'Tasks', row: 4, field: 'milestone', message: 'Task ERP-12 assigned default Milestone M1' }],
      },
      reconciliationReport: {
        matched: true,
        sourceCounts: { Members: 4, Tasks: 6, WorkLogs: 18, DailyScores: 12 },
        committedCounts: { Members: 4, Tasks: 6, WorkLogs: 18, DailyScores: 12 },
        sourceHoursSum: 72,
        committedHoursSum: 72,
        sourceDailyScoreSum: 180,
        committedDailyScoreSum: 180,
        sourceWeek1GroupAverage: 75.0,
        committedWeek1GroupAverage: 75.0,
      },
    };
    db.importBatches.unshift(newBatch);
    return NextResponse.json(newBatch, { status: 201 });
  }

  if (seg[0] === 'imports' && seg[1] && !seg[2] && method === 'GET') {
    const batch = db.importBatches.find((b) => b.id === seg[1]);
    if (!batch) return problem(404, 'NOT_FOUND', 'Import batch not found.');
    return NextResponse.json(batch);
  }

  if (seg[0] === 'imports' && seg[1] && seg[2] === 'commit' && method === 'POST') {
    const batch = db.importBatches.find((b) => b.id === seg[1]);
    if (!batch) return problem(404, 'NOT_FOUND', 'Import batch not found.');
    batch.status = 'COMMITTED';
    batch.committedAt = now;
    return NextResponse.json(batch);
  }

  if (seg[0] === 'imports' && seg[1] && seg[2] === 'rollback' && method === 'POST') {
    const batch = db.importBatches.find((b) => b.id === seg[1]);
    if (!batch) return problem(404, 'NOT_FOUND', 'Import batch not found.');
    batch.status = 'ROLLED_BACK';
    batch.rolledBackAt = now;
    return NextResponse.json(batch);
  }

  // ---------------- EVALUATIONS & SCORING ----------------
  if (path === '/evaluations/scores' && method === 'GET') {
    const modelId = sp.get('modelId');
    const taskId = sp.get('taskId');
    const userId = sp.get('userId');
    const scoreDate = sp.get('scoreDate');

    let items = db.evaluationScores;
    if (modelId) items = items.filter((s) => s.modelId === modelId);
    if (taskId) items = items.filter((s) => s.taskId === taskId);
    if (userId) items = items.filter((s) => s.userId === userId);
    if (scoreDate) items = items.filter((s) => s.scoreDate === scoreDate);
    return NextResponse.json({ items });
  }

  if (path === '/evaluations/scores' && method === 'POST') {
    const body = await readJsonBody<EvaluationScore>(req);
    const existingIndex = db.evaluationScores.findIndex(
      (s) =>
        s.modelId === body.modelId &&
        s.taskId === body.taskId &&
        s.userId === body.userId &&
        s.scoreDate === body.scoreDate
    );
    const savedScore: EvaluationScore = {
      id: existingIndex >= 0 ? db.evaluationScores[existingIndex]?.id : nextId(db, 'score'),
      modelId: body.modelId,
      taskId: body.taskId,
      userId: body.userId,
      scoreDate: body.scoreDate,
      score: body.score,
      remark: body.remark,
      createdAt: existingIndex >= 0 ? db.evaluationScores[existingIndex]?.createdAt : now,
      updatedAt: now,
    };
    if (existingIndex >= 0) {
      db.evaluationScores[existingIndex] = savedScore;
    } else {
      db.evaluationScores.push(savedScore);
    }
    return NextResponse.json(savedScore);
  }

  if (path === '/evaluations/period' && method === 'GET') {
    return NextResponse.json({
      status: db.evaluationPeriodStatus,
      reopenReason: db.evaluationPeriodReopenReason,
      updatedAt: now,
    });
  }

  if (path === '/evaluations/period' && method === 'PATCH') {
    const body = await readJsonBody<{ status?: 'OPEN' | 'IN_REVIEW' | 'FINALIZED'; reopenReason?: string }>(req);
    if (body.status) db.evaluationPeriodStatus = body.status;
    if (body.reopenReason !== undefined) db.evaluationPeriodReopenReason = body.reopenReason;
    return NextResponse.json({
      status: db.evaluationPeriodStatus,
      reopenReason: db.evaluationPeriodReopenReason,
      updatedAt: now,
    });
  }

  if (path === '/evaluations/models' && method === 'GET') {
    return NextResponse.json({ items: db.scoringModels });
  }

  if (seg[0] === 'evaluations' && seg[1] === 'models' && seg[2] && method === 'PATCH') {
    const model = db.scoringModels.find((m) => m.id === seg[2]);
    if (!model) return problem(404, 'NOT_FOUND', 'Scoring model not found.');
    const body = await readJsonBody<Partial<ScoringModel>>(req);
    Object.assign(model, body);
    return NextResponse.json(model);
  }

  if (path === '/evaluations/reports' && method === 'GET') {
    const cohortUserIds = ['u-dawit', 'u-hana', 'u-selamawit', 'u-yonas'];
    const cohortMembers = cohortUserIds.map((uid) => {
      const u = db.users.find((x) => x.id === uid);
      const est = db.evaluationScores.find((s) => s.userId === uid && s.isEstimated);
      const dayRaw = db.evaluationScores
        .filter((s) => s.userId === uid && s.scoreDate === '2026-11-30')
        .reduce((sum, s) => sum + s.score, 0);
      const dayCapped = Math.min(20, dayRaw);
      return {
        userId: uid,
        fullName: u?.fullName ?? uid,
        week1Score: est ? est.score * 5 : 75,
        week1Estimated: Boolean(est),
        dayCappedScore: dayCapped,
        dayRawScore: dayRaw,
        strongestCategory: uid === 'u-dawit' ? 'Odoo' : uid === 'u-hana' ? 'Full Stack' : uid === 'u-selamawit' ? 'Golang' : 'Node.js',
      };
    });

    return NextResponse.json({
      cohortMembers,
      skillAnalytics: [
        { category: 'Odoo', avgPercent: 86 },
        { category: 'Full Stack', avgPercent: 82 },
        { category: 'Golang', avgPercent: 78 },
        { category: 'Flutter', avgPercent: 74 },
        { category: 'Node.js', avgPercent: 80 },
      ],
      groupAverage: 75.0,
    });
  }

  return problem(404, 'NOT_FOUND', `Local route ${method} ${path} is not implemented.`);
}
