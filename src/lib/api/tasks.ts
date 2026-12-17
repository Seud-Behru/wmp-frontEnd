import { apiRequest } from '@/lib/api/client';
import type { components } from '@/lib/api/generated/schema';
import { diffIsoDays, getTodayAddisIso, timestampToAddisDate } from '@/lib/utils/dates';

export type ApiTask = components['schemas']['tasks.Task'];
export type TasksPage = components['schemas']['tasks.TasksPage'];
export type CreateTaskInput = components['schemas']['tasks.CreateTaskInput'];
export type UpdateTaskInput = components['schemas']['tasks.UpdateTaskInput'];
export type AssignTaskInput = components['schemas']['tasks.AssignTaskInput'];
export type ApiTaskAssignee = components['schemas']['tasks.TaskAssignee'];
export type UpdateAssigneeStatusInput = components['schemas']['tasks.UpdateAssigneeStatusInput'];
export type ApiChecklistItem = components['schemas']['tasks.ChecklistItem'];
export type CreateChecklistInput = components['schemas']['tasks.CreateChecklistInput'];
export type UpdateChecklistInput = components['schemas']['tasks.UpdateChecklistInput'];
export type ApiComment = components['schemas']['collaboration.Comment'];
export type CommentsPage = components['schemas']['collaboration.CommentsPage'];
export type CreateCommentInput = components['schemas']['collaboration.CreateCommentInput'];
export type ActivityPage = components['schemas']['collaboration.ActivityPage'];
export type TaskHistoryPage = components['schemas']['tasks.TaskHistoryPage'];
export type BulkUpdateTasksInput = components['schemas']['tasks.BulkUpdateTasksInput'];
export type BulkUpdateResult = components['schemas']['tasks.BulkUpdateResult'];

function toQuery(params: Record<string, string | number | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}

export const tasksApi = {
  list(params: {
    projectId?: string;
    status?: string;
    priority?: string;
    q?: string;
    page?: number;
    pageSize?: number;
    sort?: string;
    dir?: string;
  } = {}) {
    return apiRequest<TasksPage>(`/tasks${toQuery(params)}`);
  },

  listMyTasks(params: {
    view?: string;
    page?: number;
    pageSize?: number;
    sort?: string;
    dir?: string;
  } = {}) {
    return apiRequest<TasksPage>(`/me/tasks${toQuery(params)}`);
  },

  getById(id: string) {
    return apiRequest<ApiTask>(`/tasks/${encodeURIComponent(id)}`);
  },

  create(input: CreateTaskInput) {
    return apiRequest<ApiTask>('/tasks', { method: 'POST', body: input });
  },

  update(id: string, input: UpdateTaskInput) {
    return apiRequest<ApiTask>(`/tasks/${encodeURIComponent(id)}`, { method: 'PATCH', body: input });
  },

  archive(id: string) {
    return apiRequest<void>(`/tasks/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  bulkUpdate(input: BulkUpdateTasksInput) {
    return apiRequest<BulkUpdateResult>('/tasks/bulk', { method: 'PATCH', body: input });
  },

  // Assignees
  assign(taskId: string, input: AssignTaskInput) {
    return apiRequest<ApiTaskAssignee[]>(`/tasks/${encodeURIComponent(taskId)}/assignees`, {
      method: 'PUT',
      body: input,
    });
  },

  updateAssigneeStatus(taskId: string, userId: string, input: UpdateAssigneeStatusInput) {
    return apiRequest<ApiTask>(
      `/tasks/${encodeURIComponent(taskId)}/assignees/${encodeURIComponent(userId)}`,
      { method: 'PATCH', body: input }
    );
  },

  removeAssignee(taskId: string, userId: string) {
    return apiRequest<void>(
      `/tasks/${encodeURIComponent(taskId)}/assignees/${encodeURIComponent(userId)}`,
      { method: 'DELETE' }
    );
  },

  // Checklists
  listChecklists(taskId: string) {
    return apiRequest<ApiChecklistItem[]>(`/tasks/${encodeURIComponent(taskId)}/checklists`);
  },
  createChecklist(taskId: string, input: CreateChecklistInput) {
    return apiRequest<ApiChecklistItem>(`/tasks/${encodeURIComponent(taskId)}/checklists`, {
      method: 'POST',
      body: input,
    });
  },
  updateChecklist(taskId: string, itemId: string, input: UpdateChecklistInput) {
    return apiRequest<ApiChecklistItem>(
      `/tasks/${encodeURIComponent(taskId)}/checklists/${encodeURIComponent(itemId)}`,
      { method: 'PATCH', body: input }
    );
  },
  deleteChecklist(taskId: string, itemId: string) {
    return apiRequest<void>(
      `/tasks/${encodeURIComponent(taskId)}/checklists/${encodeURIComponent(itemId)}`,
      { method: 'DELETE' }
    );
  },

  // Comments, Activity, History
  listComments(taskId: string, page = 1, pageSize = 50) {
    return apiRequest<CommentsPage>(`/tasks/${encodeURIComponent(taskId)}/comments${toQuery({ page, pageSize })}`);
  },
  createComment(taskId: string, input: CreateCommentInput) {
    return apiRequest<ApiComment>(`/tasks/${encodeURIComponent(taskId)}/comments`, {
      method: 'POST',
      body: input,
    });
  },
  listActivity(taskId: string, page = 1, pageSize = 50) {
    return apiRequest<ActivityPage>(`/tasks/${encodeURIComponent(taskId)}/activity${toQuery({ page, pageSize })}`);
  },
  listHistory(taskId: string, page = 1, pageSize = 50) {
    return apiRequest<TaskHistoryPage>(`/tasks/${encodeURIComponent(taskId)}/history${toQuery({ page, pageSize })}`);
  },
};

export interface AssignSelectionLike {
  mode: string;
  userId?: string;
  userIds: string[];
  targetId?: string;
  includeLateJoiners: boolean;
}

export function isAssignmentSelectionValid(sel: AssignSelectionLike): boolean {
  if (sel.mode === 'ONE') return Boolean(sel.userId || sel.userIds[0]);
  if (sel.mode === 'SELECTED') return sel.userIds.length > 0;
  return Boolean(sel.targetId);
}

export function toAssignTaskInput(sel: AssignSelectionLike): AssignTaskInput {
  if (sel.mode === 'ONE') {
    return {
      mode: 'ONE',
      userId: sel.userId ?? sel.userIds[0],
      includeLateJoiners: false,
    };
  }
  if (sel.mode === 'SELECTED') {
    return {
      mode: 'SELECTED',
      userIds: sel.userIds,
      includeLateJoiners: false,
    };
  }
  return {
    mode: sel.mode,
    targetId: sel.targetId,
    includeLateJoiners: sel.includeLateJoiners,
  };
}

export function getEffectiveDueTimestampMs(
  task: Pick<ApiTask, 'dueAt' | 'dueDate'>
): number | null {
  if (task.dueAt) {
    const ms = new Date(task.dueAt).getTime();
    if (!Number.isNaN(ms)) return ms;
  }
  return null;
}

export function isTaskOverdue(
  task: Pick<ApiTask, 'status' | 'dueAt' | 'dueDate' | 'isOverdue'>,
  now: Date = new Date()
): boolean {
  if (task.status === 'DONE') return false;
  const dueMs = getEffectiveDueTimestampMs(task);
  if (dueMs !== null) {
    return dueMs < now.getTime();
  }
  if (task.isOverdue) return true;
  if (!task.dueDate) return false;
  return task.dueDate.slice(0, 10) < getTodayAddisIso(now);
}

export function isTaskDueToday(
  task: Pick<ApiTask, 'status' | 'dueAt' | 'dueDate'>,
  now: Date = new Date()
): boolean {
  if (task.status === 'DONE') return false;
  const today = getTodayAddisIso(now);
  if (task.dueAt) {
    const addisDay = timestampToAddisDate(task.dueAt);
    if (addisDay) return addisDay === today;
  }
  if (!task.dueDate) return false;
  return task.dueDate.slice(0, 10) === today;
}

export function getDaysUntilDue(
  task: Pick<ApiTask, 'status' | 'dueAt' | 'dueDate'>,
  now: Date = new Date()
): number | null {
  if (task.status === 'DONE') return null;
  const dueDay = (task.dueAt ? timestampToAddisDate(task.dueAt) : null) ?? task.dueDate?.slice(0, 10);
  if (!dueDay) return null;
  return diffIsoDays(getTodayAddisIso(now), dueDay);
}

export function isTaskDueSoon(
  task: Pick<ApiTask, 'status' | 'dueAt' | 'dueDate' | 'isOverdue'>,
  now: Date = new Date()
): boolean {
  if (task.status === 'DONE') return false;
  const dueMs = getEffectiveDueTimestampMs(task);
  if (dueMs !== null) {
    const diffMs = dueMs - now.getTime();
    return diffMs >= 0 && diffMs <= 48 * 3_600_000;
  }
  const days = getDaysUntilDue(task, now);
  return days !== null && days >= 0 && days <= 2;
}

export function isAssigneeCompletedLate(
  assignee: Pick<ApiTaskAssignee, 'completedAt'>,
  dueTimestampOrDate?: string | null
): boolean {
  if (!dueTimestampOrDate || !assignee.completedAt) return false;
  if (dueTimestampOrDate.includes('T')) {
    const completedMs = new Date(assignee.completedAt).getTime();
    const dueMs = new Date(dueTimestampOrDate).getTime();
    if (!Number.isNaN(completedMs) && !Number.isNaN(dueMs)) {
      return completedMs > dueMs;
    }
  }
  const completedDay = timestampToAddisDate(assignee.completedAt);
  return Boolean(completedDay && completedDay > dueTimestampOrDate.slice(0, 10));
}

export function isTaskCompletedLate(
  task: Pick<ApiTask, 'dueAt' | 'dueDate' | 'assignees'>
): boolean {
  const deadline = task.dueAt ?? task.dueDate;
  if (!deadline) return false;
  return (task.assignees ?? []).some((a) => isAssigneeCompletedLate(a, deadline));
}

export function getActiveAssignees(task: Pick<ApiTask, 'assignees'>): ApiTaskAssignee[] {
  return (task.assignees ?? []).filter((a) => !a.withdrawnAt && a.status !== 'WITHDRAWN');
}

export function getUserInitials(name?: string | null): string {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
