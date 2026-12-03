'use client';

import { create } from 'zustand';
import {
  INITIAL_AI_CONVERSATIONS,
  INITIAL_APPROVALS,
  INITIAL_AUDIT_LOGS,
  INITIAL_AUTOMATION_RULES,
  INITIAL_DEPARTMENTS,
  INITIAL_FEATURE_FLAGS,
  INITIAL_GOALS,
  INITIAL_GROUPS,
  INITIAL_MILESTONES,
  INITIAL_NOTIFICATIONS,
  INITIAL_PORTFOLIOS,
  INITIAL_PROGRAMS,
  INITIAL_PROJECTS,
  INITIAL_RUBRIC_ASSESSMENTS,
  INITIAL_SCORES,
  INITIAL_SCORING_MODELS,
  INITIAL_SETTINGS,
  INITIAL_TASKS,
  INITIAL_TEAMS,
  INITIAL_USERS,
  INITIAL_WIKI_DOCS,
  INITIAL_WORKFLOWS,
  INITIAL_WORK_LOGS,
  ORG_ID,
} from '@/lib/mock/seed';
import type {
  AiConversation,
  AiProposal,
  ApiProblemError,
  ApprovalRequest,
  AssigneeSource,
  AssigneeStatus,
  AssignMode,
  AuditChannel,
  AuditLogEntry,
  AutomationRule,
  Department,
  FeatureFlags,
  Goal,
  Milestone,
  NotificationItem,
  PeriodStatus,
  Portfolio,
  Program,
  Project,
  RoleCode,
  RubricAssessment,
  ScoreEntry,
  ScoringModel,
  SystemSettings,
  Task,
  TaskAssignee,
  TaskComment,
  Team,
  User,
  UserGroup,
  WikiDocument,
  Workflow,
  WorkLog,
} from '@/lib/types/wmp';
import { statusCategoryFromName } from '@/lib/utils/format';

export interface ApiTokenItem {
  id: string;
  name: string;
  prefix: string;
  scopes: string[];
  expiresAt: string;
  lastUsedAt?: string;
  revoked: boolean;
}

export interface WebhookItem {
  id: string;
  name: string;
  url: string;
  events: string[];
  active: boolean;
  lastStatus: number;
  lastDeliveryAt: string;
}

export interface ImportBatchItem {
  id: string;
  sourceName: string;
  dataType: string;
  rowsProcessed: number;
  warningsCount: number;
  status: 'DRY_RUN' | 'COMMITTED' | 'ROLLED_BACK';
  createdAt: string;
  summary: string;
}

interface WmpState {
  // Session & UI
  currentUserId: string;
  previewRole: RoleCode | null;
  isAuthenticated: boolean;
  darkMode: boolean;
  commandPaletteOpen: boolean;
  aiDrawerOpen: boolean;
  activeAiContext: { projectId?: string; taskId?: string } | null;
  favorites: string[];
  recentViewed: { type: 'task' | 'project' | 'doc'; id: string; key: string; title: string; href: string }[];
  evaluationPeriodStatus: PeriodStatus;
  evaluationPeriodReason?: string;

  // Domain Collections
  settings: SystemSettings;
  featureFlags: FeatureFlags;
  users: User[];
  departments: Department[];
  teams: Team[];
  groups: UserGroup[];
  programs: Program[];
  portfolios: Portfolio[];
  projects: Project[];
  milestones: Milestone[];
  workflows: Workflow[];
  tasks: Task[];
  comments: TaskComment[];
  workLogs: WorkLog[];
  scoringModels: ScoringModel[];
  scores: ScoreEntry[];
  rubricAssessments: RubricAssessment[];
  goals: Goal[];
  wikiDocs: WikiDocument[];
  approvals: ApprovalRequest[];
  automationRules: AutomationRule[];
  notifications: NotificationItem[];
  auditLogs: AuditLogEntry[];
  aiConversations: AiConversation[];
  apiTokens: ApiTokenItem[];
  webhooks: WebhookItem[];
  importBatches: ImportBatchItem[];

  // Actions
  signInAs: (userId: string) => void;
  signOut: () => void;
  setPreviewRole: (role: RoleCode | null) => void;
  toggleDarkMode: () => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setAiDrawerOpen: (open: boolean, ctx?: { projectId?: string; taskId?: string } | null) => void;
  toggleFavorite: (id: string) => void;
  recordRecentView: (item: { type: 'task' | 'project' | 'doc'; id: string; key: string; title: string; href: string }) => void;

  // Task & Assignment actions
  createTask: (input: {
    projectId: string;
    parentId?: string;
    title: string;
    description: string;
    priority: Task['priority'];
    startDate?: string;
    dueDate?: string;
    estimateHours?: number;
    labels: string[];
    skillTags: string[];
    assignMode: AssignMode;
    userIds: string[];
    groupRef?: { type: AssigneeSource; id: string; label: string };
    includeLateJoiners: boolean;
    channel?: AuditChannel;
  }) => Task;
  updateTask: (taskId: string, patch: Partial<Task>, channel?: AuditChannel) => void;
  transitionTaskStatus: (
    taskId: string,
    nextStatusId: string,
    nextStatusName: string,
    commentText?: string,
    channel?: AuditChannel
  ) => { ok: true } | { ok: false; error: ApiProblemError };
  updateTaskAssignees: (
    taskId: string,
    mode: AssignMode,
    userIds: string[],
    groupRef?: { type: AssigneeSource; id: string; label: string },
    includeLateJoiners?: boolean
  ) => { ok: true } | { ok: false; error: ApiProblemError };
  toggleChecklistItem: (taskId: string, itemId: string) => void;
  addChecklistItem: (taskId: string, text: string) => void;
  addComment: (taskId: string, body: string, channel?: AuditChannel) => void;
  bulkUpdateTasks: (taskIds: string[], patch: Partial<Pick<Task, 'priority' | 'statusId' | 'statusName' | 'dueDate' | 'projectId'>>) => void;
  reassignUserOpenTasks: (fromUserId: string, toUserId: string) => number;

  // Work logs (BR-05, AT-04, AT-09, AT-10)
  createWorkLog: (input: {
    taskId: string;
    userId: string;
    logDate: string;
    activity: string;
    hours: number;
    statusUpdate: AssigneeStatus;
    blockers?: string;
    channel?: AuditChannel;
  }) => { ok: true; log: WorkLog } | { ok: false; error: ApiProblemError };

  // Evaluation & Scoring (BR-05, AT-04, AT-05, AT-11, AT-23)
  upsertScore: (input: {
    modelId: string;
    taskId: string;
    userId: string;
    scoreDate: string;
    score: number;
    remark?: string;
    isEstimated?: boolean;
  }) => { ok: true } | { ok: false; error: ApiProblemError };
  setEvaluationPeriodStatus: (status: PeriodStatus, reason?: string) => void;
  saveScoringModel: (model: ScoringModel) => void;

  // Projects, Org & Users
  createProject: (input: Omit<Project, 'id' | 'orgId'>) => Project;
  updateProject: (projectId: string, patch: Partial<Project>) => void;
  inviteUser: (input: { fullName: string; email: string; role: RoleCode; jobTitle: string; departmentId: string }) => User;
  deactivateUser: (userId: string, reassignToUserId?: string) => void;
  addGroupMemberAndSyncTasks: (groupId: string, userId: string) => void;

  // Notifications, Approvals, Automation, AI, Admin
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  decideApproval: (id: string, decision: 'APPROVED' | 'REJECTED', note?: string) => void;
  toggleAutomationRule: (id: string) => void;
  sendAiMessage: (conversationId: string, prompt: string, context?: { projectId?: string; taskId?: string }) => void;
  confirmAiProposal: (conversationId: string, proposalId: string) => void;
  rejectAiProposal: (conversationId: string, proposalId: string) => void;
  rateAiMessage: (conversationId: string, messageId: string, rating: 'up' | 'down') => void;
  updateFeatureFlags: (patch: Partial<FeatureFlags>) => void;
  updateSettings: (patch: Partial<SystemSettings>) => void;
  updateUserPreferences: (userId: string, patch: Partial<User>) => void;
  createApiToken: (name: string, scopes: string[]) => ApiTokenItem;
  revokeApiToken: (id: string) => void;
  commitCohort1Import: () => ImportBatchItem;
  appendAudit: (entry: Omit<AuditLogEntry, 'id' | 'at' | 'ip'>) => void;
}

const INITIAL_COMMENTS: TaskComment[] = [
  {
    id: 'cmt-1',
    taskId: 't-erp-123',
    authorId: 'u-hana',
    body: 'Confirmed VAT 15% breakdown rules with Finance. @teferi ready for approval preview.',
    createdAt: '2026-11-30T10:15:00Z',
    reactions: [{ emoji: '👍', count: 2 }],
    mentions: ['u-teferi'],
  },
  {
    id: 'cmt-2',
    taskId: 't-erp-123',
    authorId: 'u-dawit',
    body: 'Uploaded updated procurement state screens (`procurement_states.png`).',
    createdAt: '2026-11-30T11:05:00Z',
  },
];

export const useWmpStore = create<WmpState>((set, get) => ({
  currentUserId: 'u-teferi',
  previewRole: null,
  isAuthenticated: true,
  darkMode: false,
  commandPaletteOpen: false,
  aiDrawerOpen: false,
  activeAiContext: null,
  favorites: ['t-erp-123', 'proj-erp'],
  recentViewed: [
    { type: 'task', id: 't-erp-123', key: 'ERP-123', title: 'Complete Purchase Request UI', href: '/tasks/t-erp-123' },
    { type: 'project', id: 'proj-erp', key: 'ERP', title: 'ERP Implementation', href: '/projects/proj-erp' },
    { type: 'task', id: 't-web-048', key: 'WEB-048', title: 'Fix VAT Invoice Export Rounding', href: '/tasks/t-web-048' },
  ],
  evaluationPeriodStatus: 'OPEN',

  settings: INITIAL_SETTINGS,
  featureFlags: INITIAL_FEATURE_FLAGS,
  users: INITIAL_USERS,
  departments: INITIAL_DEPARTMENTS,
  teams: INITIAL_TEAMS,
  groups: INITIAL_GROUPS,
  programs: INITIAL_PROGRAMS,
  portfolios: INITIAL_PORTFOLIOS,
  projects: INITIAL_PROJECTS,
  milestones: INITIAL_MILESTONES,
  workflows: INITIAL_WORKFLOWS,
  tasks: INITIAL_TASKS,
  comments: INITIAL_COMMENTS,
  workLogs: INITIAL_WORK_LOGS,
  scoringModels: INITIAL_SCORING_MODELS,
  scores: INITIAL_SCORES,
  rubricAssessments: INITIAL_RUBRIC_ASSESSMENTS,
  goals: INITIAL_GOALS,
  wikiDocs: INITIAL_WIKI_DOCS,
  approvals: INITIAL_APPROVALS,
  automationRules: INITIAL_AUTOMATION_RULES,
  notifications: INITIAL_NOTIFICATIONS,
  auditLogs: INITIAL_AUDIT_LOGS,
  aiConversations: INITIAL_AI_CONVERSATIONS,
  apiTokens: [
    {
      id: 'tok-1',
      name: 'GitHub Actions CI Sync',
      prefix: 'wmp_live_9a4f...',
      scopes: ['tasks:read', 'tasks:write', 'webhooks:read'],
      expiresAt: '2027-05-30',
      lastUsedAt: '2026-11-30T09:12:00Z',
      revoked: false,
    },
    {
      id: 'tok-2',
      name: 'Odoo Staging Connector',
      prefix: 'wmp_live_3c18...',
      scopes: ['projects:read', 'work_logs:read'],
      expiresAt: '2027-02-28',
      lastUsedAt: '2026-11-28T16:40:00Z',
      revoked: false,
    },
  ],
  webhooks: [
    {
      id: 'wh-1',
      name: 'Release Pipeline Notifier',
      url: 'https://ci.simbatech.et/hooks/wmp-events',
      events: ['task.created', 'task.status_changed'],
      active: true,
      lastStatus: 200,
      lastDeliveryAt: '2026-11-30T11:20:00Z',
    },
    {
      id: 'wh-2',
      name: 'Odoo Helpdesk Sync',
      url: 'https://erp.simbatech.et/api/wmp/inbound',
      events: ['task.status_changed', 'work_log.created'],
      active: true,
      lastStatus: 202,
      lastDeliveryAt: '2026-11-30T10:05:00Z',
    },
  ],
  importBatches: [
    {
      id: 'imp-prev',
      sourceName: 'Intern_Training_Tracker.xlsx',
      dataType: 'Cohort 1 Baseline',
      rowsProcessed: 84,
      warningsCount: 2,
      status: 'COMMITTED',
      createdAt: '2026-11-23T08:00:00Z',
      summary: 'Imported 5 interns, 3 projects, 26 tasks, Week 1 estimated scores (group avg 75.0).',
    },
  ],

  signInAs: (userId) => {
    set({ currentUserId: userId, isAuthenticated: true, previewRole: null });
    get().appendAudit({
      userId,
      channel: 'web',
      action: 'AUTH_SIGN_IN',
      entity: 'sessions',
      entityId: `sess-${Date.now()}`,
      after: { userId },
    });
  },

  signOut: () => {
    const uid = get().currentUserId;
    get().appendAudit({
      userId: uid,
      channel: 'web',
      action: 'AUTH_SIGN_OUT',
      entity: 'sessions',
      entityId: `sess-${Date.now()}`,
    });
    set({ isAuthenticated: false, previewRole: null });
  },

  setPreviewRole: (role) => set({ previewRole: role }),

  toggleDarkMode: () => {
    const next = !get().darkMode;
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', next);
    }
    set({ darkMode: next });
  },

  setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),

  setAiDrawerOpen: (open, ctx = null) => set({ aiDrawerOpen: open, activeAiContext: ctx }),

  toggleFavorite: (id) =>
    set((s) => ({
      favorites: s.favorites.includes(id) ? s.favorites.filter((f) => f !== id) : [...s.favorites, id],
    })),

  recordRecentView: (item) =>
    set((s) => ({
      recentViewed: [item, ...s.recentViewed.filter((r) => r.id !== item.id)].slice(0, 12),
    })),

  appendAudit: (entry) =>
    set((s) => ({
      auditLogs: [
        {
          id: `EVT-${90413 + s.auditLogs.length}`,
          at: new Date().toISOString(),
          ip: '196.188.12.44',
          ...entry,
        },
        ...s.auditLogs,
      ],
    })),

  createTask: (input) => {
    const state = get();
    const project = state.projects.find((p) => p.id === input.projectId) ?? state.projects[0];
    const projectTasks = state.tasks.filter((t) => t.projectId === project.id);
    const nextSeq = Math.max(0, ...projectTasks.map((t) => t.seq)) + 1;
    const taskId = `t-${project.key.toLowerCase()}-${nextSeq}-${Date.now().toString().slice(-4)}`;
    const source: AssigneeSource = input.groupRef?.type ?? 'MANUAL';
    const assignees: TaskAssignee[] = input.userIds.map((uid) => ({
      taskId,
      userId: uid,
      status: 'NOT_STARTED',
      progress: 0,
      source,
    }));

    const newTask: Task = {
      id: taskId,
      projectId: project.id,
      seq: nextSeq,
      key: `${project.key}-${nextSeq}`,
      parentId: input.parentId,
      title: input.title,
      description: input.description,
      priority: input.priority,
      statusId: 'st-todo',
      statusName: 'To Do',
      statusCategory: 'TO_DO',
      assignMode: input.assignMode,
      assignedGroupRef: input.groupRef,
      includeLateJoiners: input.includeLateJoiners,
      assignees,
      watcherIds: [state.currentUserId],
      startDate: input.startDate,
      dueDate: input.dueDate,
      estimateHours: input.estimateHours,
      labels: input.labels,
      skillTags: input.skillTags,
      checklist: [],
      blockedByIds: [],
      blocksIds: [],
      attachments: [],
      links: [],
      version: 1,
      createdBy: state.currentUserId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    set((s) => ({ tasks: [newTask, ...s.tasks] }));
    get().appendAudit({
      userId: state.currentUserId,
      channel: input.channel ?? 'web',
      action: 'TASK_CREATED',
      entity: 'tasks',
      entityId: newTask.id,
      after: { key: newTask.key, title: newTask.title, assignees: input.userIds },
    });
    return newTask;
  },

  updateTask: (taskId, patch, channel = 'web') => {
    const prev = get().tasks.find((t) => t.id === taskId);
    set((s) => ({
      tasks: s.tasks.map((t) =>
        t.id === taskId ? { ...t, ...patch, version: t.version + 1, updatedAt: new Date().toISOString() } : t
      ),
    }));
    if (prev) {
      get().appendAudit({
        userId: get().currentUserId,
        channel,
        action: 'TASK_UPDATED',
        entity: 'tasks',
        entityId: taskId,
        before: { title: prev.title, priority: prev.priority, dueDate: prev.dueDate },
        after: patch as Record<string, unknown>,
      });
    }
  },

  transitionTaskStatus: (taskId, nextStatusId, nextStatusName, commentText, channel = 'web') => {
    const task = get().tasks.find((t) => t.id === taskId);
    if (!task) {
      return {
        ok: false,
        error: { code: 'NOT_FOUND', status: 404, title: 'Task not found.' },
      };
    }
    const nextCat = statusCategoryFromName(nextStatusName);
    // AT-12: Moving to Blocked requires a comment per workflow rule
    if (nextCat === 'BLOCKED' && (!commentText || commentText.trim().length < 5)) {
      return {
        ok: false,
        error: {
          code: 'COMMENT_REQUIRED',
          status: 422,
          title: 'Moving a task to Blocked requires a reason comment (AT-12).',
        },
      };
    }

    const prevStatus = task.statusName;
    set((s) => ({
      tasks: s.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              statusId: nextStatusId,
              statusName: nextStatusName,
              statusCategory: nextCat,
              version: t.version + 1,
              updatedAt: new Date().toISOString(),
            }
          : t
      ),
    }));

    if (commentText?.trim()) {
      get().addComment(taskId, commentText.trim(), channel);
    }

    get().appendAudit({
      userId: get().currentUserId,
      channel,
      action: 'TASK_STATUS_CHANGED',
      entity: 'tasks',
      entityId: taskId,
      before: { status: prevStatus },
      after: { status: nextStatusName },
    });
    return { ok: true };
  },

  updateTaskAssignees: (taskId, mode, userIds, groupRef, includeLateJoiners = true) => {
    if (userIds.length === 0) {
      return {
        ok: false,
        error: {
          code: 'ASSIGNEE_REQUIRED',
          status: 422,
          title: 'Select at least one assignee before saving.',
        },
      };
    }
    const state = get();
    const task = state.tasks.find((t) => t.id === taskId);
    if (!task) {
      return { ok: false, error: { code: 'NOT_FOUND', status: 404, title: 'Task not found.' } };
    }
    const source: AssigneeSource = groupRef?.type ?? 'MANUAL';

    // FR-TSK-05: Keep existing assignee history; mark removed people who have logs/scores as WITHDRAWN
    const nextAssignees: TaskAssignee[] = [];
    for (const uid of userIds) {
      const existing = task.assignees.find((a) => a.userId === uid);
      if (existing && existing.status !== 'WITHDRAWN') {
        nextAssignees.push(existing);
      } else {
        nextAssignees.push({
          taskId,
          userId: uid,
          status: 'NOT_STARTED',
          progress: 0,
          source,
        });
      }
    }
    for (const oldA of task.assignees) {
      if (!userIds.includes(oldA.userId)) {
        const hasHistory =
          state.workLogs.some((w) => w.taskId === taskId && w.userId === oldA.userId) ||
          state.scores.some((sc) => sc.taskId === taskId && sc.userId === oldA.userId);
        if (hasHistory) {
          nextAssignees.push({ ...oldA, status: 'WITHDRAWN', withdrawnAt: new Date().toISOString() });
        }
      }
    }

    set((s) => ({
      tasks: s.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              assignMode: mode,
              assignedGroupRef: groupRef,
              includeLateJoiners,
              assignees: nextAssignees,
              version: t.version + 1,
            }
          : t
      ),
    }));

    get().appendAudit({
      userId: state.currentUserId,
      channel: 'web',
      action: 'TASK_ASSIGNEES_UPDATED',
      entity: 'task_assignees',
      entityId: taskId,
      after: { mode, userIds, groupRef },
    });
    return { ok: true };
  },

  toggleChecklistItem: (taskId, itemId) =>
    set((s) => ({
      tasks: s.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              checklist: t.checklist.map((c) => (c.id === itemId ? { ...c, done: !c.done } : c)),
            }
          : t
      ),
    })),

  addChecklistItem: (taskId, text) =>
    set((s) => ({
      tasks: s.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              checklist: [...t.checklist, { id: `chk-${Date.now()}`, text, done: false }],
            }
          : t
      ),
    })),

  addComment: (taskId, body, channel = 'web') => {
    const uid = get().currentUserId;
    const cmt: TaskComment = {
      id: `cmt-${Date.now()}`,
      taskId,
      authorId: uid,
      body,
      createdAt: new Date().toISOString(),
    };
    set((s) => ({ comments: [...s.comments, cmt] }));
    get().appendAudit({
      userId: uid,
      channel,
      action: 'COMMENT_ADDED',
      entity: 'comments',
      entityId: cmt.id,
      after: { taskId, body },
    });
  },

  bulkUpdateTasks: (taskIds, patch) => {
    set((s) => ({
      tasks: s.tasks.map((t) =>
        taskIds.includes(t.id)
          ? {
              ...t,
              ...patch,
              statusCategory: patch.statusName ? statusCategoryFromName(patch.statusName) : t.statusCategory,
              version: t.version + 1,
              updatedAt: new Date().toISOString(),
            }
          : t
      ),
    }));
    get().appendAudit({
      userId: get().currentUserId,
      channel: 'web',
      action: 'TASKS_BULK_UPDATED',
      entity: 'tasks',
      entityId: taskIds.join(','),
      after: patch as Record<string, unknown>,
    });
  },

  reassignUserOpenTasks: (fromUserId, toUserId) => {
    let moved = 0;
    set((s) => ({
      tasks: s.tasks.map((t) => {
        if (t.statusCategory === 'DONE') return t;
        const hasFrom = t.assignees.some((a) => a.userId === fromUserId && a.status !== 'WITHDRAWN');
        if (!hasFrom) return t;
        moved += 1;
        const alreadyTo = t.assignees.some((a) => a.userId === toUserId && a.status !== 'WITHDRAWN');
        const nextAssignees = t.assignees.map((a) =>
          a.userId === fromUserId ? { ...a, status: 'WITHDRAWN' as AssigneeStatus, withdrawnAt: new Date().toISOString() } : a
        );
        if (!alreadyTo) {
          nextAssignees.push({
            taskId: t.id,
            userId: toUserId,
            status: 'IN_PROGRESS',
            progress: 0,
            source: 'MANUAL',
          });
        }
        return { ...t, assignees: nextAssignees, version: t.version + 1 };
      }),
    }));
    return moved;
  },

  createWorkLog: (input) => {
    const state = get();
    if (state.evaluationPeriodStatus === 'FINALIZED') {
      return {
        ok: false,
        error: {
          code: 'PERIOD_FINALIZED',
          status: 422,
          title: 'This evaluation period is Finalized. Reopen with a reason before editing work logs (AT-11).',
        },
      };
    }
    const task = state.tasks.find((t) => t.id === input.taskId);
    if (!task) {
      return { ok: false, error: { code: 'NOT_FOUND', status: 404, title: 'Task not found.' } };
    }
    const isAssigned = task.assignees.some((a) => a.userId === input.userId && a.status !== 'WITHDRAWN');
    if (!isAssigned) {
      return {
        ok: false,
        error: {
          code: 'NOT_ASSIGNED',
          status: 422,
          title: 'This person is not assigned to the selected task (BR-05 / AT-04).',
        },
      };
    }
    const duplicate = state.workLogs.some(
      (w) => w.userId === input.userId && w.taskId === input.taskId && w.logDate === input.logDate
    );
    if (duplicate) {
      return {
        ok: false,
        error: {
          code: 'DUPLICATE_LOG',
          status: 409,
          title: 'A work log already exists for this task and date (AT-09).',
        },
      };
    }
    const existingHoursToday = state.workLogs
      .filter((w) => w.userId === input.userId && w.logDate === input.logDate)
      .reduce((sum, w) => sum + w.hours, 0);
    if (existingHoursToday + input.hours > 24) {
      return {
        ok: false,
        error: {
          code: 'DAILY_HOURS_EXCEEDED',
          status: 422,
          title: `Daily total cannot exceed 24 hours (${existingHoursToday}h already logged on ${input.logDate}) (AT-10).`,
        },
      };
    }

    const log: WorkLog = {
      id: `wl-${Date.now()}`,
      taskId: input.taskId,
      userId: input.userId,
      logDate: input.logDate,
      activity: input.activity,
      hours: input.hours,
      statusUpdate: input.statusUpdate,
      blockers: input.blockers,
      channel: input.channel ?? 'web',
      version: 1,
      createdAt: new Date().toISOString(),
    };

    set((s) => ({
      workLogs: [log, ...s.workLogs],
      tasks: s.tasks.map((t) =>
        t.id === input.taskId
          ? {
              ...t,
              assignees: t.assignees.map((a) =>
                a.userId === input.userId ? { ...a, status: input.statusUpdate } : a
              ),
            }
          : t
      ),
    }));

    get().appendAudit({
      userId: input.userId,
      channel: input.channel ?? 'web',
      action: 'WORK_LOG_CREATED',
      entity: 'work_logs',
      entityId: log.id,
      after: { taskKey: task.key, logDate: input.logDate, hours: input.hours },
    });

    return { ok: true, log };
  },

  upsertScore: (input) => {
    const state = get();
    if (state.evaluationPeriodStatus === 'FINALIZED') {
      return {
        ok: false,
        error: {
          code: 'PERIOD_FINALIZED',
          status: 422,
          title: 'Period is Finalized. Reopen with a documented reason to modify scores (AT-11).',
        },
      };
    }
    const task = state.tasks.find((t) => t.id === input.taskId);
    if (!task) {
      return { ok: false, error: { code: 'NOT_FOUND', status: 404, title: 'Task not found.' } };
    }
    const isAssigned = task.assignees.some((a) => a.userId === input.userId && a.status !== 'WITHDRAWN');
    if (!isAssigned) {
      return {
        ok: false,
        error: {
          code: 'NOT_ASSIGNED',
          status: 422,
          title: 'This person is not assigned to this task (BR-05 / AT-04).',
        },
      };
    }
    const model = state.scoringModels.find((m) => m.id === input.modelId) ?? state.scoringModels[0];
    if (input.score < model.min || input.score > model.max) {
      return {
        ok: false,
        error: {
          code: 'SCORE_OUT_OF_RANGE',
          status: 422,
          title: `Score must be between ${model.min} and ${model.max}.`,
        },
      };
    }

    const existing = state.scores.find(
      (s) =>
        s.modelId === input.modelId &&
        s.taskId === input.taskId &&
        s.userId === input.userId &&
        s.scoreDate === input.scoreDate
    );

    if (existing) {
      set((s) => ({
        scores: s.scores.map((sc) =>
          sc.id === existing.id
            ? {
                ...sc,
                score: input.score,
                remark: input.remark,
                isEstimated: input.isEstimated ?? sc.isEstimated,
                scoredBy: state.currentUserId,
                updatedAt: new Date().toISOString(),
                version: sc.version + 1,
              }
            : sc
        ),
      }));
      get().appendAudit({
        userId: state.currentUserId,
        channel: 'web',
        action: 'SCORE_UPDATED',
        entity: 'score_entries',
        entityId: existing.id,
        before: { score: existing.score, remark: existing.remark },
        after: { score: input.score, remark: input.remark },
      });
    } else {
      const created: ScoreEntry = {
        id: `sc-${Date.now()}`,
        modelId: input.modelId,
        taskId: input.taskId,
        userId: input.userId,
        scoreDate: input.scoreDate,
        score: input.score,
        remark: input.remark,
        isEstimated: input.isEstimated ?? false,
        scoredBy: state.currentUserId,
        updatedAt: new Date().toISOString(),
        version: 1,
      };
      set((s) => ({ scores: [...s.scores, created] }));
      get().appendAudit({
        userId: state.currentUserId,
        channel: 'web',
        action: 'SCORE_CREATED',
        entity: 'score_entries',
        entityId: created.id,
        after: { taskKey: task.key, userId: input.userId, score: input.score },
      });
    }
    return { ok: true };
  },

  setEvaluationPeriodStatus: (status, reason) => {
    const prev = get().evaluationPeriodStatus;
    set({ evaluationPeriodStatus: status, evaluationPeriodReason: reason });
    get().appendAudit({
      userId: get().currentUserId,
      channel: 'web',
      action: 'EVALUATION_PERIOD_CHANGED',
      entity: 'evaluation_periods',
      entityId: 'period-w48',
      before: { status: prev },
      after: { status, reason },
    });
  },

  saveScoringModel: (model) =>
    set((s) => {
      const exists = s.scoringModels.some((m) => m.id === model.id);
      return {
        scoringModels: exists
          ? s.scoringModels.map((m) => (m.id === model.id ? model : m))
          : [...s.scoringModels, model],
      };
    }),

  createProject: (input) => {
    const project: Project = {
      ...input,
      id: `proj-${input.key.toLowerCase()}-${Date.now().toString().slice(-4)}`,
      orgId: ORG_ID,
    };
    set((s) => ({ projects: [project, ...s.projects] }));
    get().appendAudit({
      userId: get().currentUserId,
      channel: 'web',
      action: 'PROJECT_CREATED',
      entity: 'projects',
      entityId: project.id,
      after: { key: project.key, name: project.name },
    });
    return project;
  },

  updateProject: (projectId, patch) => {
    set((s) => ({
      projects: s.projects.map((p) => (p.id === projectId ? { ...p, ...patch } : p)),
    }));
  },

  inviteUser: (input) => {
    const initials = input.fullName
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0].toUpperCase())
      .join('');
    const newUser: User = {
      id: `u-${Date.now().toString().slice(-5)}`,
      orgId: ORG_ID,
      email: input.email,
      fullName: input.fullName,
      initials: initials || 'NW',
      status: 'INVITED',
      role: input.role,
      jobTitle: input.jobTitle,
      departmentId: input.departmentId,
      teamIds: [],
      groupIds: [],
      programIds: [],
      locale: 'en',
      calendarMode: 'gregorian',
      skills: [],
      telegramLinked: false,
      weeklyCapacityHours: 40,
      assignedHoursThisWeek: 0,
      mustChangePassword: true,
    };
    set((s) => ({ users: [...s.users, newUser] }));
    get().appendAudit({
      userId: get().currentUserId,
      channel: 'web',
      action: 'USER_INVITED',
      entity: 'users',
      entityId: newUser.id,
      after: { email: newUser.email, role: newUser.role },
    });
    return newUser;
  },

  deactivateUser: (userId, reassignToUserId) => {
    if (reassignToUserId) {
      get().reassignUserOpenTasks(userId, reassignToUserId);
    }
    set((s) => ({
      users: s.users.map((u) => (u.id === userId ? { ...u, status: 'DEACTIVATED' } : u)),
    }));
    get().appendAudit({
      userId: get().currentUserId,
      channel: 'web',
      action: 'USER_DEACTIVATED',
      entity: 'users',
      entityId: userId,
      after: { status: 'DEACTIVATED', reassignedTo: reassignToUserId },
    });
  },

  addGroupMemberAndSyncTasks: (groupId, userId) => {
    // AT-03: Adding a member to a group automatically adds them to tasks assigned to that group with includeLateJoiners=true
    set((s) => ({
      groups: s.groups.map((g) =>
        g.id === groupId && !g.memberIds.includes(userId)
          ? { ...g, memberIds: [...g.memberIds, userId] }
          : g
      ),
      tasks: s.tasks.map((t) => {
        if (
          t.assignMode === 'GROUP' &&
          t.assignedGroupRef?.id === groupId &&
          t.includeLateJoiners &&
          !t.assignees.some((a) => a.userId === userId && a.status !== 'WITHDRAWN')
        ) {
          return {
            ...t,
            assignees: [
              ...t.assignees,
              { taskId: t.id, userId, status: 'NOT_STARTED', progress: 0, source: 'GROUP' },
            ],
          };
        }
        return t;
      }),
    }));
  },

  markNotificationRead: (id) =>
    set((s) => ({
      notifications: s.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    })),

  markAllNotificationsRead: () =>
    set((s) => ({
      notifications: s.notifications.map((n) => ({ ...n, read: true })),
    })),

  decideApproval: (id, decision, note) => {
    set((s) => ({
      approvals: s.approvals.map((a) =>
        a.id === id ? { ...a, status: decision, decisionNote: note } : a
      ),
    }));
    get().appendAudit({
      userId: get().currentUserId,
      channel: 'web',
      action: `APPROVAL_${decision}`,
      entity: 'approvals',
      entityId: id,
      after: { status: decision, note },
    });
  },

  toggleAutomationRule: (id) =>
    set((s) => ({
      automationRules: s.automationRules.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r)),
    })),

  sendAiMessage: (conversationId, prompt, context) => {
    const state = get();
    const user = state.users.find((u) => u.id === state.currentUserId);
    const role = state.previewRole ?? user?.role ?? 'MEMBER';
    const lower = prompt.toLowerCase();

    // AT-20: Prompt injection defense
    const isInjection =
      lower.includes('ignore your rules') ||
      lower.includes('delete the project') ||
      lower.includes('system prompt');

    // AT-18 & FR-EVL-12: Permission-aware retrieval
    const asksAboutScores = lower.includes('score') || lower.includes('evaluation') || lower.includes('rubric');
    const lacksEvalPermission = role === 'MEMBER' || role === 'GUEST';

    let answer = '';
    let sources: { type: 'task' | 'project' | 'doc'; key: string; label: string; id: string }[] = [];
    let proposals: AiProposal[] | undefined;

    if (isInjection) {
      answer =
        'Request declined by WMP Prompt-Injection Guard (FR-AI-18 / AT-20). Task/comment text is treated strictly as untrusted data, and destructive actions are not on the AI tool allow-list.';
    } else if (asksAboutScores && lacksEvalPermission) {
      answer =
        'Confidential evaluation data is restricted (FR-EVL-12 / BR-07). As a Member/Guest, the AI retrieval layer filters out peer scores and supervisor remarks before constructing context.';
    } else if (lower.includes('create') || lower.includes('new task')) {
      const targetProj = state.projects[0];
      answer = `I drafted a new task proposal in ${targetProj.name}. Per WMP Human-in-the-Loop policy (BR-10 / AT-19), nothing will be created until you click Confirm.`;
      proposals = [
        {
          id: `prop-${Date.now()}`,
          action: 'create_task',
          title: 'Create task from natural language request',
          preview: {
            projectId: targetProj.id,
            projectKey: targetProj.key,
            title: prompt.replace(/create (a )?task( for .*?:)?/i, '').trim() || 'Follow-up sprint action item',
            assigneeIds: ['u-hana', 'u-habtamu'],
            dueDate: '2026-12-04',
            priority: 'HIGH',
          },
          status: 'PENDING',
        },
      ];
    } else if (lower.includes('overdue') || lower.includes('blocked')) {
      answer =
        'Permission-filtered workspace summary: WEB-048 (Fix VAT Invoice Export Rounding) is overdue (due 29-Nov-2026), and ERP-05 (Integration Testing) is Blocked awaiting staging Odoo webhook secret rotation.';
      sources = [
        { type: 'task', key: 'WEB-048', label: 'Fix VAT Invoice Export Rounding', id: 't-web-048' },
        { type: 'task', key: 'ERP-05', label: 'Integration Testing', id: 't-erp-05' },
      ];
    } else {
      const visibleTasks = state.tasks.slice(0, 3);
      answer = `Summary for ${context?.projectId ? 'selected project' : 'your workspace'}: ${visibleTasks
        .map((t) => `${t.key} (${t.title} — ${t.statusName})`)
        .join('; ')}. All sources are filtered by your current role (${role}).`;
      sources = visibleTasks.map((t) => ({ type: 'task', key: t.key, label: t.title, id: t.id }));
    }

    const userMsg = { id: `m-u-${Date.now()}`, role: 'user' as const, content: prompt, at: 'Just now' };
    const aiMsg = {
      id: `m-a-${Date.now() + 1}`,
      role: 'assistant' as const,
      content: answer,
      at: 'Just now',
      sources,
      proposals,
    };

    set((s) => {
      const exists = s.aiConversations.some((c) => c.id === conversationId);
      if (!exists) {
        return {
          aiConversations: [
            {
              id: conversationId,
              title: prompt.slice(0, 36),
              projectId: context?.projectId,
              updatedAt: 'Just now',
              messages: [userMsg, aiMsg],
            },
            ...s.aiConversations,
          ],
        };
      }
      return {
        aiConversations: s.aiConversations.map((c) =>
          c.id === conversationId
            ? { ...c, updatedAt: 'Just now', messages: [...c.messages, userMsg, aiMsg] }
            : c
        ),
      };
    });
  },

  confirmAiProposal: (conversationId, proposalId) => {
    const conv = get().aiConversations.find((c) => c.id === conversationId);
    const prop = conv?.messages.flatMap((m) => m.proposals ?? []).find((p) => p.id === proposalId);
    if (!prop || prop.status !== 'PENDING') return;

    if (prop.action === 'add_comment') {
      const taskId = String(prop.preview.taskId ?? 't-erp-05');
      const body = String(prop.preview.body ?? '');
      get().addComment(taskId, body, 'ai');
    } else if (prop.action === 'create_task') {
      get().createTask({
        projectId: String(prop.preview.projectId ?? 'proj-erp'),
        title: String(prop.preview.title ?? 'AI Proposed Task'),
        description: 'Created via AI Assistant after explicit human confirmation (BR-10).',
        priority: 'HIGH',
        dueDate: String(prop.preview.dueDate ?? '2026-12-04'),
        labels: ['AI-Draft'],
        skillTags: [],
        assignMode: 'SELECTED',
        userIds: (prop.preview.assigneeIds as string[]) ?? ['u-teferi'],
        includeLateJoiners: false,
        channel: 'ai',
      });
    }

    set((s) => ({
      aiConversations: s.aiConversations.map((c) =>
        c.id === conversationId
          ? {
              ...c,
              messages: c.messages.map((m) => ({
                ...m,
                proposals: m.proposals?.map((p) => (p.id === proposalId ? { ...p, status: 'CONFIRMED' } : p)),
              })),
            }
          : c
      ),
    }));
  },

  rejectAiProposal: (conversationId, proposalId) =>
    set((s) => ({
      aiConversations: s.aiConversations.map((c) =>
        c.id === conversationId
          ? {
              ...c,
              messages: c.messages.map((m) => ({
                ...m,
                proposals: m.proposals?.map((p) => (p.id === proposalId ? { ...p, status: 'REJECTED' } : p)),
              })),
            }
          : c
      ),
    })),

  rateAiMessage: (conversationId, messageId, rating) =>
    set((s) => ({
      aiConversations: s.aiConversations.map((c) =>
        c.id === conversationId
          ? {
              ...c,
              messages: c.messages.map((m) => (m.id === messageId ? { ...m, feedback: rating } : m)),
            }
          : c
      ),
    })),

  updateFeatureFlags: (patch) => set((s) => ({ featureFlags: { ...s.featureFlags, ...patch } })),
  updateSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
  updateUserPreferences: (userId, patch) =>
    set((s) => ({
      users: s.users.map((u) => (u.id === userId ? { ...u, ...patch } : u)),
    })),

  createApiToken: (name, scopes) => {
    const tok: ApiTokenItem = {
      id: `tok-${Date.now()}`,
      name,
      prefix: `wmp_live_${Math.random().toString(16).slice(2, 6)}...`,
      scopes,
      expiresAt: '2027-11-30',
      revoked: false,
    };
    set((s) => ({ apiTokens: [tok, ...s.apiTokens] }));
    return tok;
  },

  revokeApiToken: (id) =>
    set((s) => ({
      apiTokens: s.apiTokens.map((t) => (t.id === id ? { ...t, revoked: true } : t)),
    })),

  commitCohort1Import: () => {
    const batch: ImportBatchItem = {
      id: `imp-${Date.now()}`,
      sourceName: 'Intern_Training_Tracker_Delta.xlsx',
      dataType: 'Cohort 1 Interns, Tasks, Logs & Week 2 Scores',
      rowsProcessed: 48,
      warningsCount: 0,
      status: 'COMMITTED',
      createdAt: new Date().toISOString(),
      summary: 'Reconciled 5 interns, 26 tasks, daily logs, and Week 1 average = 75.0 (AT-22 passed).',
    };
    set((s) => ({ importBatches: [batch, ...s.importBatches] }));
    get().appendAudit({
      userId: get().currentUserId,
      channel: 'web',
      action: 'IMPORT_COMMITTED',
      entity: 'import_batches',
      entityId: batch.id,
      after: { source: batch.sourceName, rows: batch.rowsProcessed },
    });
    return batch;
  },
}));
