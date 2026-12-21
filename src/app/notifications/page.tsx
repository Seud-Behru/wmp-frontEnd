'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Check, ChevronLeft, ChevronRight, Lock, Send, ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { AppShell } from '@/components/layout/AppShell';
import { ApiClientError } from '@/lib/api/client';
import {
  NOTIFICATION_EVENT_TYPE_OPTIONS,
  normalizeDigestFrequency,
  normalizeNotificationChannel,
  type ApiNotificationPref,
  type NotificationChannelOption,
  type NotificationDigestOption,
  notificationsApi,
  resolveNotificationHref,
} from '@/lib/api/notifications';
import { queryKeys } from '@/lib/api/queryKeys';
import { telegramApi } from '@/lib/api/telegram';
import { useFeedbackStore } from '@/lib/feedback/feedbackStore';
import { formatTimestampAddis } from '@/lib/utils/dates';

const PREFERRED_CHANNEL_STORAGE_KEY = 'wmp_preferred_notif_channel';

function readStoredChannel(): NotificationChannelOption | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PREFERRED_CHANNEL_STORAGE_KEY);
    if (!raw) return null;
    return normalizeNotificationChannel(raw);
  } catch {
    return null;
  }
}

function writeStoredChannel(ch: NotificationChannelOption): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PREFERRED_CHANNEL_STORAGE_KEY, ch);
  } catch {
    // ignore storage errors
  }
}

function formatChannelLabel(channel?: string | null): string {
  const norm = normalizeNotificationChannel(channel);
  if (norm === 'TELEGRAM') return 'Telegram';
  if (norm === 'EMAIL') return 'Email';
  return 'In-App';
}

function formatDigestLabel(freq?: string | null): string {
  const norm = normalizeDigestFrequency(freq);
  if (norm === 'DAILY') return 'Daily summary';
  if (norm === 'WEEKLY') return 'Weekly summary';
  return 'Immediate (no digest)';
}

export default function NotificationsPage() {
  const queryClient = useQueryClient();
  const pushToast = useFeedbackStore((s) => s.pushToast);

  const [tab, setTab] = useState<'INBOX' | 'PREFS'>('INBOX');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [penaltyOnly, setPenaltyOnly] = useState(false);
  const [page, setPage] = useState(1);

  // Upsert preference form state
  const [channel, setChannel] = useState<NotificationChannelOption>('IN_APP');
  const [eventType, setEventType] = useState<string>('TASK_ASSIGNED');
  const [enabled, setEnabled] = useState(true);
  const [quietStart, setQuietStart] = useState('21:00');
  const [quietEnd, setQuietEnd] = useState('07:30');
  const [digestFrequency, setDigestFrequency] = useState<NotificationDigestOption>('DAILY');
  const hasHydratedChannelRef = useRef(false);
  const userChangedChannelRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('tab')?.toLowerCase() === 'prefs') {
      setTab('PREFS');
    }
    const stored = readStoredChannel();
    if (stored && !userChangedChannelRef.current) {
      setChannel(stored);
    }
  }, []);

  const handleSelectTab = (nextTab: 'INBOX' | 'PREFS') => {
    setTab(nextTab);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (nextTab === 'PREFS') {
        url.searchParams.set('tab', 'prefs');
      } else {
        url.searchParams.delete('tab');
      }
      window.history.replaceState({}, '', url.toString());
    }
  };

  const notificationsQuery = useQuery({
    queryKey: queryKeys.notifications({ unreadOnly, page, pageSize: 20 }),
    queryFn: () => notificationsApi.list({ unreadOnly, page, pageSize: 20 }),
  });

  const prefsQuery = useQuery({
    queryKey: queryKeys.notificationPrefs,
    queryFn: () => notificationsApi.listPrefs(),
  });

  const telegramStatusQuery = useQuery({
    queryKey: queryKeys.telegram,
    queryFn: () => telegramApi.getStatus(),
    enabled: tab === 'PREFS',
    retry: false,
  });

  const prefs = useMemo(() => prefsQuery.data ?? [], [prefsQuery.data]);

  // Hydrate channel once from saved backend preferences if user hasn't manually changed it.
  useEffect(() => {
    if (!prefsQuery.isSuccess || hasHydratedChannelRef.current || userChangedChannelRef.current) return;
    hasHydratedChannelRef.current = true;

    const stored = readStoredChannel();
    const enabledTelegram = prefs.find(
      (p) => p.enabled && normalizeNotificationChannel(p.channel) === 'TELEGRAM'
    );
    const matchingStored = stored
      ? prefs.find((p) => p.enabled && normalizeNotificationChannel(p.channel) === stored)
      : undefined;

    if (matchingStored) {
      const next = normalizeNotificationChannel(matchingStored.channel);
      setChannel(next);
      writeStoredChannel(next);
    } else if (enabledTelegram) {
      setChannel('TELEGRAM');
      writeStoredChannel('TELEGRAM');
    } else if (stored) {
      setChannel(stored);
    }
  }, [prefsQuery.isSuccess, prefs]);

  // Sync form fields whenever the selected (eventType, channel) matches a saved rule.
  useEffect(() => {
    if (!prefsQuery.isSuccess) return;
    const match = prefs.find(
      (p) =>
        (p.eventType ?? '').toUpperCase() === eventType.toUpperCase() &&
        normalizeNotificationChannel(p.channel) === channel
    );
    if (match) {
      setEnabled(Boolean(match.enabled));
      setDigestFrequency(normalizeDigestFrequency(match.digestFrequency));
      setQuietStart(match.quietStart ?? '');
      setQuietEnd(match.quietEnd ?? '');
    } else {
      setEnabled(true);
    }
  }, [prefsQuery.isSuccess, prefs, eventType, channel]);

  const markReadMutation = useMutation({
    mutationFn: (id: string) => notificationsApi.markRead(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['me', 'notifications'] });
    },
    onError: (err) => {
      pushToast({
        kind: 'error',
        title: err instanceof ApiClientError ? err.title : 'Failed to mark notification read.',
      });
    },
  });

  const markAllMutation = useMutation({
    mutationFn: () => notificationsApi.markAllRead(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['me', 'notifications'] });
      pushToast({ kind: 'success', title: 'All notifications marked read' });
    },
    onError: (err) => {
      pushToast({
        kind: 'error',
        title: err instanceof ApiClientError ? err.title : 'Failed to mark all read.',
      });
    },
  });

  const upsertPrefMutation = useMutation({
    mutationFn: (input: {
      channel: string;
      eventType: string;
      enabled: boolean;
      quietStart?: string;
      quietEnd?: string;
      digestFrequency?: string;
    }) => notificationsApi.upsertPref(input),
    onSuccess: (saved) => {
      const savedChannel = normalizeNotificationChannel(saved.channel);
      writeStoredChannel(savedChannel);
      setChannel(savedChannel);
      queryClient.setQueryData<ApiNotificationPref[]>(queryKeys.notificationPrefs, (prev = []) => {
        const idx = prev.findIndex(
          (p) =>
            (p.eventType ?? '').toUpperCase() === (saved.eventType ?? '').toUpperCase() &&
            normalizeNotificationChannel(p.channel) === savedChannel
        );
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = saved;
          return next;
        }
        return [...prev, saved];
      });
      queryClient.invalidateQueries({ queryKey: queryKeys.notificationPrefs });
      pushToast({ kind: 'success', title: 'Notification preference saved' });
    },
    onError: (err) => {
      pushToast({
        kind: 'error',
        title: err instanceof ApiClientError ? err.title : 'Failed to save preference.',
      });
    },
  });

  const rawItems = notificationsQuery.data?.items ?? [];
  const items = penaltyOnly
    ? rawItems.filter(
        (n) =>
          (n.entityType ?? '').toUpperCase() === 'PENALTY' ||
          (n.eventType ?? '').toUpperCase().includes('PENALTY') ||
          (n.kind ?? '').toUpperCase().includes('PENALTY')
      )
    : rawItems;
  const total = notificationsQuery.data?.total ?? 0;
  const unreadCount = notificationsQuery.data?.unreadCount ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / 20));

  const handleToggleExistingPref = (pref: ApiNotificationPref) => {
    if (!pref.channel || !pref.eventType || upsertPrefMutation.isPending) return;
    upsertPrefMutation.mutate({
      channel: pref.channel,
      eventType: pref.eventType,
      enabled: !pref.enabled,
      quietStart: pref.quietStart || undefined,
      quietEnd: pref.quietEnd || undefined,
      digestFrequency: normalizeDigestFrequency(pref.digestFrequency),
    });
  };

  return (
    <AppShell breadcrumb={['Notifications']}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Notifications</h1>
          <p className="font-body text-body-sm text-text-secondary mt-0.5">
            In-app notification inbox ({unreadCount} unread), security notices, and delivery preferences.
          </p>
        </div>
        {tab === 'INBOX' && (
          <button
            type="button"
            disabled={unreadCount === 0 || markAllMutation.isPending}
            onClick={() => markAllMutation.mutate()}
            className="h-9 px-3.5 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-md inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Check className="w-4 h-4" />
            {markAllMutation.isPending ? 'Marking...' : 'Mark all read'}
          </button>
        )}
      </div>

      <nav className="flex items-center gap-1 border-b border-border overflow-x-auto">
        {(
          [
            { id: 'INBOX', label: `Notification Center (${unreadCount})` },
            { id: 'PREFS', label: 'Preferences & Quiet Hours' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => handleSelectTab(t.id)}
            className={`px-3 py-2 font-label text-label-md border-b-2 whitespace-nowrap ${
              tab === t.id
                ? 'border-primary text-primary'
                : 'border-transparent text-text-secondary hover:text-on-surface'
            }`}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {tab === 'INBOX' && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded border border-border bg-surface-subtle p-0.5">
              <button
                type="button"
                onClick={() => {
                  setUnreadOnly(false);
                  setPage(1);
                }}
                className={`px-3 py-1 rounded-sm font-label text-label-sm ${
                  !unreadOnly ? 'bg-surface text-on-surface shadow-xs' : 'text-text-secondary'
                }`}
              >
                All ({total})
              </button>
              <button
                type="button"
                onClick={() => {
                  setUnreadOnly(true);
                  setPage(1);
                }}
                className={`px-3 py-1 rounded-sm font-label text-label-sm ${
                  unreadOnly ? 'bg-surface text-on-surface shadow-xs' : 'text-text-secondary'
                }`}
              >
                Unread ({unreadCount})
              </button>
              <button
                type="button"
                onClick={() => {
                  setPenaltyOnly((v) => !v);
                  setPage(1);
                }}
                className={`px-3 py-1 rounded-sm font-label text-label-sm ${
                  penaltyOnly ? 'bg-surface text-on-surface shadow-xs' : 'text-text-secondary'
                }`}
              >
                Penalty notices
              </button>
            </div>
          </div>

          {notificationsQuery.isLoading ? (
            <LoadingState message="Loading notifications..." />
          ) : notificationsQuery.isError ? (
            <EmptyState
              title="Could not load notifications"
              description={
                notificationsQuery.error instanceof ApiClientError
                  ? notificationsQuery.error.title
                  : 'An error occurred while loading notifications.'
              }
              action={
                <button
                  type="button"
                  onClick={() => notificationsQuery.refetch()}
                  className="h-9 px-4 rounded bg-primary text-on-primary font-label text-label-md"
                >
                  Try again
                </button>
              }
            />
          ) : items.length === 0 ? (
            <EmptyState
              title={unreadOnly ? 'No unread notifications' : 'No notifications yet'}
              description={
                unreadOnly
                  ? 'You have read all your notifications.'
                  : 'Task assignments, overdue alerts, and penalty updates will appear here.'
              }
            />
          ) : (
            <section className="bg-surface border border-border rounded-md divide-y divide-border">
              {items.map((n) => {
                const isUnread = !n.readAt;
                const href = resolveNotificationHref(n);
                return (
                  <div
                    key={n.id}
                    className={`p-gutter-md flex flex-wrap items-start justify-between gap-3 ${
                      isUnread ? 'bg-primary-tint/20' : ''
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <Bell className="w-4 h-4 text-primary mt-1 shrink-0" />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-title text-title-sm text-on-surface">{n.title}</span>
                          {n.isSecurity && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-warning-tint text-on-warning-tint font-label text-label-sm">
                              <Lock className="w-3 h-3" /> Security Notice
                            </span>
                          )}
                          {isUnread && (
                            <span className="px-2 py-0.5 rounded-full bg-primary text-on-primary font-label text-label-sm">
                              Unread
                            </span>
                          )}
                        </div>
                        <p className="font-body text-body-sm text-text-secondary mt-0.5 whitespace-pre-wrap">
                          {n.body}
                        </p>
                        <div className="flex flex-wrap items-center gap-3 mt-1.5 text-label-sm text-text-muted">
                          <span>Channel: {n.channel || 'IN_APP'}</span>
                          {n.eventType && <span>Event: {n.eventType}</span>}
                          <span>{formatTimestampAddis(n.createdAt)}</span>
                          {href && (
                            <Link href={href} className="text-primary hover:underline font-label">
                              View related item
                            </Link>
                          )}
                        </div>
                      </div>
                    </div>
                    {isUnread && n.id && (
                      <button
                        type="button"
                        disabled={markReadMutation.isPending}
                        onClick={() => markReadMutation.mutate(n.id!)}
                        className="px-2.5 py-1 rounded border border-border bg-surface text-label-sm hover:bg-surface-subtle shrink-0 disabled:opacity-50"
                      >
                        Mark read
                      </button>
                    )}
                  </div>
                );
              })}

              {total > 20 && (
                <div className="px-4 py-3 flex items-center justify-between text-label-sm text-text-secondary">
                  <span className="tabular-nums">
                    Page {page} of {totalPages} ({total} total)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="h-8 px-2.5 rounded border border-border-strong bg-surface disabled:opacity-50 inline-flex items-center gap-1"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" /> Prev
                    </button>
                    <button
                      type="button"
                      disabled={page >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="h-8 px-2.5 rounded border border-border-strong bg-surface disabled:opacity-50 inline-flex items-center gap-1"
                    >
                      Next <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {tab === 'PREFS' && (
        <div className="flex flex-col gap-gutter-md max-w-3xl">
          <div className="p-3 rounded border border-border bg-surface-subtle flex items-center gap-2 text-body-sm text-text-secondary">
            <ShieldAlert className="w-4 h-4 text-primary shrink-0" />
            <span>Security and mandatory audit notices remain locked ON regardless of channel toggles.</span>
          </div>

          {channel === 'TELEGRAM' && telegramStatusQuery.isSuccess && !telegramStatusQuery.data?.linked && (
            <div className="p-3 rounded border border-warning bg-warning-tint text-on-warning-tint flex flex-wrap items-center justify-between gap-2 text-body-sm">
              <div className="flex items-center gap-2">
                <Send className="w-4 h-4 shrink-0" />
                <span>
                  Your Telegram account is not linked yet. Link your Telegram chat before enabling Telegram
                  notifications.
                </span>
              </div>
              <Link href="/profile" className="font-label text-label-md underline hover:opacity-80">
                Link in Profile
              </Link>
            </div>
          )}

          <section className="bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-4">
            <h2 className="font-title text-title-md text-on-surface border-b border-border pb-2">
              Update Preference Rule
            </h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (upsertPrefMutation.isPending) return;
                const hasStart = Boolean(quietStart.trim());
                const hasEnd = Boolean(quietEnd.trim());
                if (hasStart !== hasEnd) {
                  pushToast({
                    kind: 'error',
                    title: 'Provide both Quiet Hours Start and End, or leave both blank.',
                  });
                  return;
                }
                upsertPrefMutation.mutate({
                  channel,
                  eventType,
                  enabled,
                  quietStart: hasStart ? quietStart.trim() : undefined,
                  quietEnd: hasEnd ? quietEnd.trim() : undefined,
                  digestFrequency,
                });
              }}
              className="grid grid-cols-1 sm:grid-cols-3 gap-4"
            >
              <div>
                <label htmlFor="pref-event" className="block font-label text-label-md mb-1">
                  Event Type
                </label>
                <select
                  id="pref-event"
                  value={eventType}
                  onChange={(e) => setEventType(e.target.value)}
                  className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
                >
                  {NOTIFICATION_EVENT_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="pref-channel" className="block font-label text-label-md mb-1">
                  Channel
                </label>
                <select
                  id="pref-channel"
                  value={channel}
                  onChange={(e) => {
                    const nextChannel = normalizeNotificationChannel(e.target.value);
                    userChangedChannelRef.current = true;
                    setChannel(nextChannel);
                    writeStoredChannel(nextChannel);
                  }}
                  className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
                >
                  <option value="IN_APP">In-App</option>
                  <option value="EMAIL">Email</option>
                  <option value="TELEGRAM">Telegram</option>
                </select>
              </div>
              <div>
                <label htmlFor="pref-digest" className="block font-label text-label-md mb-1">
                  Digest Cadence
                </label>
                <select
                  id="pref-digest"
                  value={digestFrequency}
                  onChange={(e) => setDigestFrequency(normalizeDigestFrequency(e.target.value))}
                  className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
                >
                  <option value="NONE">Immediate (no digest)</option>
                  <option value="DAILY">Daily summary</option>
                  <option value="WEEKLY">Weekly summary</option>
                </select>
              </div>
              <div>
                <label htmlFor="pref-qstart" className="block font-label text-label-md mb-1">
                  Quiet Hours Start
                </label>
                <input
                  id="pref-qstart"
                  type="time"
                  value={quietStart}
                  onChange={(e) => setQuietStart(e.target.value)}
                  className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface"
                />
              </div>
              <div>
                <label htmlFor="pref-qend" className="block font-label text-label-md mb-1">
                  Quiet Hours End
                </label>
                <input
                  id="pref-qend"
                  type="time"
                  value={quietEnd}
                  onChange={(e) => setQuietEnd(e.target.value)}
                  className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface"
                />
              </div>
              <div className="flex items-end pb-1">
                <label className="inline-flex items-center gap-2 font-label text-label-md cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enabled}
                    onChange={(e) => setEnabled(e.target.checked)}
                    className="w-4 h-4 rounded-sm text-primary"
                  />
                  <span>Enabled</span>
                </label>
              </div>
              <div className="sm:col-span-3 flex justify-end">
                <button
                  type="submit"
                  disabled={upsertPrefMutation.isPending}
                  className="h-9 px-4 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md disabled:opacity-50"
                >
                  {upsertPrefMutation.isPending ? 'Saving...' : 'Save preference'}
                </button>
              </div>
            </form>
          </section>

          <section className="bg-surface border border-border rounded-md overflow-hidden">
            <div className="px-4 py-3 border-b border-border">
              <h2 className="font-title text-title-sm text-on-surface">
                Saved Preferences ({prefs.length})
              </h2>
            </div>
            {prefsQuery.isLoading ? (
              <LoadingState message="Loading saved preferences..." />
            ) : prefs.length === 0 ? (
              <p className="p-4 text-body-sm text-text-secondary">
                Using default notification settings. Save a rule above to customize by channel and event.
              </p>
            ) : (
              <div className="divide-y divide-border">
                {prefs.map((p) => (
                  <div
                    key={p.id ?? `${p.channel}-${p.eventType}`}
                    className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-body-sm"
                  >
                    <div>
                      <div className="font-label text-label-md text-on-surface">
                        {p.eventType} ·{' '}
                        <span className="font-mono text-primary">{formatChannelLabel(p.channel)}</span>
                      </div>
                      <div className="font-label text-label-sm text-text-secondary">
                        Digest: {formatDigestLabel(p.digestFrequency)} · Quiet: {p.quietStart || '—'}–
                        {p.quietEnd || '—'}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const nextChannel = normalizeNotificationChannel(p.channel);
                          userChangedChannelRef.current = true;
                          if (p.eventType) setEventType(p.eventType.toUpperCase());
                          setChannel(nextChannel);
                          writeStoredChannel(nextChannel);
                          setEnabled(Boolean(p.enabled));
                          setDigestFrequency(normalizeDigestFrequency(p.digestFrequency));
                          setQuietStart(p.quietStart ?? '');
                          setQuietEnd(p.quietEnd ?? '');
                        }}
                        className="h-8 px-2.5 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-sm text-on-surface"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={upsertPrefMutation.isPending}
                        onClick={() => handleToggleExistingPref(p)}
                        className={`h-8 px-3 rounded border font-label text-label-sm ${
                          p.enabled
                            ? 'border-primary bg-primary-tint text-on-primary-tint'
                            : 'border-border-strong bg-surface text-text-secondary'
                        }`}
                      >
                        {p.enabled ? 'Enabled' : 'Disabled'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </AppShell>
  );
}
