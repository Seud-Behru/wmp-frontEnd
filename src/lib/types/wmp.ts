export type RoleCode =
  | 'OWNER'
  | 'ADMIN'
  | 'MANAGER'
  | 'TEAM_LEAD'
  | 'MEMBER'
  | 'GUEST'
  | 'VIEWER';

export type UserStatus = 'INVITED' | 'ACTIVE' | 'ON_LEAVE' | 'DEACTIVATED';
export type ProjectStatus = 'PLANNED' | 'ACTIVE' | 'ON_HOLD' | 'COMPLETED' | 'ARCHIVED';
export type ProjectVisibility = 'PRIVATE' | 'TEAM' | 'DEPARTMENT' | 'COMPANY';
export type ProjectHealth = 'ON_TRACK' | 'AT_RISK' | 'OFF_TRACK';
export type TaskPriority = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
export type WorkflowCategory = 'TO_DO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'BLOCKED' | 'DONE';
export type AssigneeStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'IN_REVIEW' | 'BLOCKED' | 'DONE' | 'WITHDRAWN';
export type AssignMode = 'ONE' | 'SELECTED' | 'GROUP';
export type AssigneeSource = 'MANUAL' | 'TEAM' | 'PROJECT' | 'DEPARTMENT' | 'GROUP' | 'PROGRAM' | 'ROLE';
export type ProjectCompletionRule = 'ALL_ASSIGNEES_DONE' | 'ANY_ASSIGNEE_DONE' | 'MANUAL';
export type AuditChannel = 'web' | 'telegram' | 'ai' | 'api';
export type EvaluationVisibilityPolicy = 'HIDDEN' | 'REMARKS_ONLY' | 'TOTALS_ONLY' | 'FULL';
export type PeriodStatus = 'OPEN' | 'IN_REVIEW' | 'FINALIZED';

export interface UserSkill {
  skillId: string;
  name: string;
  proficiency: 'Beginner' | 'Intermediate' | 'Advanced';
}

export interface User {
  id: string;
  orgId: string;
  email: string;
  fullName: string;
  initials: string;
  status: UserStatus;
  role: RoleCode;
  jobTitle: string;
  departmentId: string;
  teamIds: string[];
  groupIds: string[];
  programIds: string[];
  managerId?: string;
  phone?: string;
  locale: 'en' | 'am';
  calendarMode: 'gregorian' | 'ethiopian';
  skills: UserSkill[];
  telegramHandle?: string;
  telegramLinked: boolean;
  weeklyCapacityHours: number;
  assignedHoursThisWeek: number;
  mustChangePassword?: boolean;
  mfaEnabled?: boolean;
  aiOptOut?: boolean;
  privacyAcceptedAt?: string;
}

export interface Department {
  id: string;
  orgId: string;
  name: string;
  parentId?: string;
  headId: string;
}

export interface Team {
  id: string;
  orgId: string;
  departmentId?: string;
  name: string;
  leadId: string;
  memberIds: string[];
  crossDepartment?: boolean;
}

export interface UserGroup {
  id: string;
  orgId: string;
  name: string;
  description: string;
  memberIds: string[];
}

export interface Program {
  id: string;
  orgId: string;
  name: string;
  code: string;
  description: string;
  status: 'PLANNED' | 'ACTIVE' | 'COMPLETED';
  startDate: string; // YYYY-MM-DD
  endDate: string;
  tracks: string[];
  memberIds: string[];
  projectIds: string[];
  leadId: string;
}

export interface Portfolio {
  id: string;
  orgId: string;
  name: string;
  description: string;
  ownerId: string;
  projectIds: string[];
}

export interface WorkflowStatus {
  id: string;
  name: string;
  category: WorkflowCategory;
  order: number;
  wipLimit?: number;
}

export interface WorkflowTransition {
  fromStatusId: string;
  toStatusId: string;
  allowedRoles: RoleCode[];
  requiresComment?: boolean;
  requiresApproval?: boolean;
}

export interface Workflow {
  id: string;
  orgId: string;
  name: string;
  description: string;
  projectTypes: string[];
  statuses: WorkflowStatus[];
  transitions: WorkflowTransition[];
  isDefault?: boolean;
}

export interface Milestone {
  id: string;
  projectId: string;
  title: string;
  dueDate: string;
  status: 'PLANNED' | 'IN_PROGRESS' | 'COMPLETED' | 'AT_RISK';
  ownerId: string;
  linkedTaskIds: string[];
}

export interface ProjectMember {
  userId: string;
  projectRole: RoleCode;
}

export interface Project {
  id: string;
  orgId: string;
  key: string;
  name: string;
  description: string;
  category: string; // e.g. 'Odoo', 'Golang', 'Flutter', 'Node.js', 'Full Stack', 'Operations'
  type: string;
  ownerId: string;
  teamIds: string[];
  members: ProjectMember[];
  workflowId: string;
  completionRule: ProjectCompletionRule;
  visibility: ProjectVisibility;
  status: ProjectStatus;
  healthOverride?: ProjectHealth;
  healthNote?: string;
  startDate: string;
  endDate: string;
  estimatedHours?: number;
  tags: string[];
  noExternalAi?: boolean;
  programId?: string;
}

export interface TaskAssignee {
  taskId: string;
  userId: string;
  status: AssigneeStatus;
  progress: number;
  source: AssigneeSource;
  withdrawnAt?: string;
}

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface TaskAttachment {
  id: string;
  name: string;
  sizeBytes: number;
  mimeType: string;
  uploadedBy: string;
  uploadedAt: string;
}

export interface TaskComment {
  id: string;
  taskId: string;
  authorId: string;
  body: string;
  createdAt: string;
  parentId?: string;
  reactions?: { emoji: string; count: number }[];
  mentions?: string[];
}

export interface Task {
  id: string;
  projectId: string;
  seq: number;
  key: string; // e.g., ERP-123
  parentId?: string; // supports up to 5 levels of subtasks
  title: string;
  description: string;
  priority: TaskPriority;
  statusId: string;
  statusName: string;
  statusCategory: WorkflowCategory;
  accountableOwnerId?: string;
  assignMode: AssignMode;
  assignedGroupRef?: { type: AssigneeSource; id: string; label: string };
  includeLateJoiners: boolean;
  assignees: TaskAssignee[];
  watcherIds: string[];
  startDate?: string;
  dueDate?: string;
  estimateHours?: number;
  labels: string[];
  skillTags: string[];
  checklist: ChecklistItem[];
  blockedByIds: string[];
  blocksIds: string[];
  attachments: TaskAttachment[];
  links: { label: string; url: string }[];
  recurrence?: 'NONE' | 'DAILY' | 'WEEKLY' | 'MONTHLY';
  version: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  archived?: boolean;
}

export interface WorkLog {
  id: string;
  taskId: string;
  userId: string;
  logDate: string; // YYYY-MM-DD
  activity: string;
  hours: number;
  statusUpdate: AssigneeStatus;
  blockers?: string;
  links?: string[];
  billable?: boolean;
  channel: AuditChannel;
  periodLocked?: boolean;
  version: number;
  createdAt: string;
}

export interface ScoringModel {
  id: string;
  orgId: string;
  name: string;
  description: string;
  min: number;
  max: number;
  frequency: 'DAILY' | 'WEEKLY' | 'PER_TASK' | 'PER_PERIOD';
  capPerDay: number;
  maxPerPeriod: number;
  capPolicy: 'CAP' | 'REJECT';
  aggregation: 'SUM' | 'AVERAGE';
  workingDays: number[]; // 1..5 Mon-Fri
  isDefault?: boolean;
}

export interface ScoreEntry {
  id: string;
  modelId: string;
  taskId: string;
  userId: string;
  scoreDate: string; // YYYY-MM-DD
  score: number;
  remark?: string;
  isEstimated: boolean;
  scoredBy: string;
  updatedAt: string;
  version: number;
}

export interface RubricCriterion {
  id: string;
  name: string;
  maxPoints: number;
  weightPercent: number;
}

export interface RubricAssessment {
  id: string;
  title: string;
  programId?: string;
  date: string;
  evaluatorIds: string[];
  criteria: RubricCriterion[];
  participants: {
    userId: string;
    drawnItem: string;
    scoresByCriterion: Record<string, number>;
    remark: string;
  }[];
}

export interface Goal {
  id: string;
  title: string;
  ownerId: string;
  period: string;
  progress: number;
  status: 'ON_TRACK' | 'AT_RISK' | 'COMPLETED';
  keyResults: { id: string; title: string; current: number; target: number; unit: string }[];
}

export interface WikiDocument {
  id: string;
  projectId?: string;
  teamId?: string;
  title: string;
  content: string;
  updatedBy: string;
  updatedAt: string;
  version: number;
  versions: { version: number; updatedBy: string; updatedAt: string; summary: string }[];
}

export interface ApprovalRequest {
  id: string;
  type: 'TASK_COMPLETION' | 'SCOPE_CHANGE' | 'REASSIGNMENT' | 'TIME_SIGNOFF';
  title: string;
  description: string;
  taskId?: string;
  projectId: string;
  requestedBy: string;
  approverId: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAt: string;
  decisionNote?: string;
}

export interface AutomationRule {
  id: string;
  name: string;
  projectId?: string;
  enabled: boolean;
  trigger: string;
  condition: string;
  action: string;
  lastRunAt?: string;
  runCount: number;
}

export interface NotificationItem {
  id: string;
  userId: string;
  type: 'ASSIGNMENT' | 'MENTION' | 'DUE_SOON' | 'OVERDUE' | 'BLOCKER' | 'MISSING_LOG' | 'APPROVAL' | 'SECURITY';
  title: string;
  body: string;
  taskId?: string;
  taskKey?: string;
  read: boolean;
  createdAt: string;
  channel: 'in_app' | 'email' | 'telegram';
}

export interface AuditLogEntry {
  id: string;
  at: string;
  userId: string;
  channel: AuditChannel;
  action: string;
  entity: string;
  entityId: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  ip: string;
}

export interface AiProposal {
  id: string;
  action: 'create_task' | 'update_task' | 'add_comment' | 'log_work' | 'draft_remark';
  title: string;
  preview: Record<string, unknown>;
  status: 'PENDING' | 'CONFIRMED' | 'REJECTED';
}

export interface AiMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  at: string;
  sources?: { type: 'task' | 'project' | 'doc'; key: string; label: string; id: string }[];
  proposals?: AiProposal[];
  feedback?: 'up' | 'down';
  blockedReason?: string;
}

export interface AiConversation {
  id: string;
  title: string;
  projectId?: string;
  updatedAt: string;
  messages: AiMessage[];
}

export interface FeatureFlags {
  telegramBotEnabled: boolean;
  aiAssistantEnabled: boolean;
  aiSemanticSearch: boolean;
  aiDrafting: boolean;
  aiTaskProposals: boolean;
  aiEvalSummary: boolean;
  ethiopianCalendarAvailable: boolean;
}

export interface SystemSettings {
  orgName: string;
  timezone: string;
  weekStart: 1 | 7;
  dateFormat: 'DD-MMM-YYYY';
  defaultDailyHours: number;
  maxUploadMb: number;
  evalVisibilityPolicy: EvaluationVisibilityPolicy;
  sessionTimeoutMinutes: number;
  requireMfaForAdmins: boolean;
  primaryColor: string;
}

export interface ApiProblemError {
  code: string;
  status: 401 | 403 | 404 | 409 | 422 | 429;
  title: string;
  detail?: string;
}
