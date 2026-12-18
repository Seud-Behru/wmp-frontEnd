import { apiRequest } from '@/lib/api/client';
import type { components } from '@/lib/api/generated/schema';

export type ApiNotification = components['schemas']['notifications.NotificationItem'];
export type NotificationsPage = components['schemas']['notifications.NotificationsPage'];
export type ApiNotificationPref = components['schemas']['notifications.NotificationPref'];
export type UpsertPrefInput = components['schemas']['notifications.UpsertPrefInput'];

export const NOTIFICATION_EVENT_TYPE_OPTIONS = [
  { value: 'TASK_ASSIGNED', label: 'Task Assigned' },
  { value: 'TASK_OVERDUE', label: 'Task Overdue / Deadline' },
  { value: 'WORKLOG_REMINDER', label: 'Missing Work Log Reminder' },
  { value: 'COMMENT_MENTION', label: 'Comment & @Mention' },
  { value: 'PENALTY_NOTICE', label: 'Late-Submission Penalty Notice' },
] as const;

function toQuery(params: Record<string, string | number | boolean | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}

export const notificationsApi = {
  list(params: { unreadOnly?: boolean; page?: number; pageSize?: number } = {}) {
    return apiRequest<NotificationsPage>(`/me/notifications${toQuery(params)}`);
  },

  markRead(id: string) {
    return apiRequest<ApiNotification>(`/me/notifications/${encodeURIComponent(id)}/read`, {
      method: 'PATCH',
    });
  },

  markAllRead() {
    return apiRequest<{ updatedCount?: number }>('/me/notifications/read-all', {
      method: 'POST',
    });
  },

  listPrefs() {
    return apiRequest<ApiNotificationPref[]>('/me/notification-prefs');
  },

  upsertPref(input: UpsertPrefInput) {
    return apiRequest<ApiNotificationPref>('/me/notification-prefs', {
      method: 'PUT',
      body: input,
    });
  },
};

export function resolveNotificationHref(n: Pick<ApiNotification, 'entityType' | 'entityId' | 'eventType'>): string | null {
  const type = (n.entityType ?? '').toUpperCase();
  if (type === 'TASK' && n.entityId) return `/tasks/${n.entityId}`;
  if (type === 'PROJECT' && n.entityId) return `/projects/${n.entityId}`;
  if (type === 'WORK_LOG' || type === 'WORKLOG') return '/work-logs';
  if (type === 'PENALTY' || (n.eventType ?? '').toUpperCase().includes('PENALTY')) return '/my-penalties';
  return null;
}
