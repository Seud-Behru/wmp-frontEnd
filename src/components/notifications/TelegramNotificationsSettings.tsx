'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Clock3, ExternalLink, RefreshCw, Send, ShieldCheck, Unlink } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ApiClientError } from '@/lib/api/client';
import {
  NOTIFICATION_EVENT_TYPE_OPTIONS,
  notificationsApi,
} from '@/lib/api/notifications';
import { queryKeys } from '@/lib/api/queryKeys';
import { telegramApi, type TelegramLinkResponse } from '@/lib/api/telegram';

interface ActiveTelegramLink extends TelegramLinkResponse {
  expiresAt: number;
}

function getActionableError(error: unknown, fallback: string): string {
  if (!(error instanceof ApiClientError)) return fallback;

  const code = error.code.toUpperCase();
  if (error.status === 401) return 'Your session expired. Sign in again, then retry.';
  if (error.status === 410 || code.includes('EXPIRED')) {
    return 'This Telegram link has expired. Request a fresh link to continue.';
  }
  if (code === 'NETWORK_ERROR' || code === 'TIMEOUT') {
    return 'Check your internet connection, then try again.';
  }
  if (error.status >= 500) return 'Telegram notifications are temporarily unavailable. Please try again.';
  return error.title || fallback;
}

function formatDuration(seconds: number): string {
  const totalSeconds = Math.max(0, Math.floor(seconds));
  if (totalSeconds < 60) return `${totalSeconds} seconds`;

  const minutes = Math.floor(totalSeconds / 60);
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  if (hours === 0) return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
  if (remainingMinutes === 0) return `${hours} ${hours === 1 ? 'hour' : 'hours'}`;
  return `${hours} ${hours === 1 ? 'hour' : 'hours'} ${remainingMinutes} ${
    remainingMinutes === 1 ? 'minute' : 'minutes'
  }`;
}

function formatCountdown(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds].map((part) => String(part).padStart(2, '0')).join(':');
}

export function TelegramNotificationsSettings() {
  const queryClient = useQueryClient();
  const [activeLink, setActiveLink] = useState<ActiveTelegramLink | null>(null);
  const [currentTime, setCurrentTime] = useState(() => Date.now());
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [actionError, setActionError] = useState('');
  const headingRef = useRef<HTMLHeadingElement>(null);
  const cancelDisconnectRef = useRef<HTMLButtonElement>(null);

  const statusQuery = useQuery({
    queryKey: queryKeys.telegram,
    queryFn: () => telegramApi.getStatus(),
    refetchOnWindowFocus: true,
    refetchInterval: (query) =>
      activeLink && activeLink.expiresAt > Date.now() && query.state.data?.linked !== true
        ? 3000
        : false,
  });

  const prefsQuery = useQuery({
    queryKey: queryKeys.notificationPrefs,
    queryFn: () => notificationsApi.listPrefs(),
    enabled: statusQuery.data?.linked === true,
  });

  const linkMutation = useMutation({
    mutationFn: () => telegramApi.createLink(),
    onSuccess: (link) => {
      setActiveLink({ ...link, expiresAt: Date.now() + link.expiresInSeconds * 1000 });
      setCurrentTime(Date.now());
      setActionError('');
      setFeedback('Your Telegram link is ready. Open it in a private chat with the bot.');
    },
    onError: (error) => {
      setActionError(getActionableError(error, 'Unable to create a Telegram link. Please try again.'));
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: () => telegramApi.disconnect(),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.telegram }),
        queryClient.invalidateQueries({ queryKey: queryKeys.notificationPrefs }),
      ]);
      setActiveLink(null);
      setConfirmDisconnect(false);
      setActionError('');
      setFeedback('Telegram has been disconnected from your WMP account.');
    },
  });

  const savePreferenceMutation = useMutation({
    mutationFn: (preference: { eventType: string; enabled: boolean }) =>
      notificationsApi.upsertPref({
        eventType: preference.eventType,
        channel: 'telegram',
        enabled: preference.enabled,
      }),
    onSuccess: async (_saved, preference) => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.notificationPrefs });
      const eventLabel = NOTIFICATION_EVENT_TYPE_OPTIONS.find(
        (option) => option.value === preference.eventType
      )?.label;
      setFeedback(
        `${eventLabel ?? 'Notification'} Telegram notifications turned ${preference.enabled ? 'on' : 'off'}.`
      );
      setActionError('');
    },
    onError: (error) => {
      setActionError(getActionableError(error, 'Unable to save this notification preference. Please try again.'));
    },
  });

  useEffect(() => {
    if (!activeLink) return;
    if (statusQuery.data?.linked === true) {
      setActiveLink(null);
      setActionError('');
      setFeedback('Your Telegram account is now connected.');
      return;
    }
    const timer = window.setInterval(() => setCurrentTime(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [activeLink, statusQuery.data?.linked]);

  useEffect(() => {
    if (!confirmDisconnect) return;

    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const fallbackFocusTarget = headingRef.current;
    cancelDisconnectRef.current?.focus();

    const handleDialogKeys = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setConfirmDisconnect(false);
        return;
      }

      if (event.key !== 'Tab') return;
      const dialog = document.getElementById('telegram-disconnect-dialog');
      const focusable = dialog?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (!focusable?.length) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleDialogKeys);
    return () => {
      document.removeEventListener('keydown', handleDialogKeys);
      if (previouslyFocused?.isConnected) previouslyFocused.focus();
      else fallbackFocusTarget?.focus();
    };
  }, [confirmDisconnect]);

  const preferences = prefsQuery.data ?? [];
  const telegramPreferences = preferences.filter(
    (preference) => preference.channel?.toLowerCase() === 'telegram'
  );
  const remainingSeconds = activeLink
    ? Math.max(0, Math.ceil((activeLink.expiresAt - currentTime) / 1000))
    : 0;
  const linkExpired = Boolean(activeLink && remainingSeconds === 0);

  return (
    <section
      aria-labelledby="telegram-settings-heading"
      aria-busy={statusQuery.isLoading || prefsQuery.isLoading || undefined}
      className="bg-surface border border-border rounded-md overflow-hidden"
    >
      <div className="flex flex-col gap-5 p-gutter-md sm:p-gutter-lg">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3">
            <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-tint text-primary">
              <Send className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="telegram-settings-heading"
                ref={headingRef}
                tabIndex={-1}
                className="font-title text-title-md text-on-surface focus:outline-none"
              >
                Telegram Notifications
              </h2>
              <p className="mt-1 max-w-2xl font-body text-body-sm text-text-secondary">
                Link your personal Telegram account and choose which WMP updates you receive there.
              </p>
            </div>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-label text-label-sm ${
              statusQuery.data?.linked
                ? 'bg-success-tint text-on-success-tint'
                : 'bg-surface-subtle text-text-secondary'
            }`}
          >
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 rounded-full ${statusQuery.data?.linked ? 'bg-success' : 'bg-text-muted'}`}
            />
            {statusQuery.isLoading
              ? 'Checking connection'
              : statusQuery.data?.linked
                ? 'Connected'
                : 'Not connected'}
          </span>
        </div>

        {actionError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded border border-danger bg-danger-tint p-3 text-on-danger-tint"
          >
            <div className="flex items-start gap-2 font-body text-body-sm">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{actionError}</span>
            </div>
            {actionError.includes('expired') && (
              <button
                type="button"
                disabled={linkMutation.isPending}
                onClick={() => {
                  setActionError('');
                  linkMutation.mutate();
                }}
                className="min-h-9 rounded border border-danger px-3 font-label text-label-md hover:bg-danger-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger disabled:opacity-60"
              >
                Request a fresh link
              </button>
            )}
          </div>
        )}

        {statusQuery.isError ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded border border-danger bg-danger-tint p-3 text-on-danger-tint"
          >
            <span className="font-body text-body-sm">
              {getActionableError(statusQuery.error, 'Unable to check your Telegram connection.')}
            </span>
            <button
              type="button"
              onClick={() => void statusQuery.refetch()}
              className="min-h-9 rounded border border-danger px-3 font-label text-label-md hover:bg-danger-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger"
            >
              Try again
            </button>
          </div>
        ) : statusQuery.isLoading ? (
          <p role="status" className="font-body text-body-sm text-text-secondary">
            Checking your Telegram connection…
          </p>
        ) : statusQuery.data?.linked ? (
          <>
            <div className="flex flex-col gap-4 rounded-md border border-success/30 bg-success-tint/40 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden="true" />
                <div>
                  <p className="font-label text-label-lg text-on-surface">Your Telegram account is connected</p>
                  <p className="mt-1 font-body text-body-sm text-text-secondary">
                    Choose the work updates you want delivered in your private chat with the WMP bot.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={disconnectMutation.isPending}
                onClick={() => {
                  setActionError('');
                  setConfirmDisconnect(true);
                }}
                className="min-h-9 shrink-0 rounded border border-danger/50 bg-surface px-3 font-label text-label-md text-danger hover:bg-danger-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger disabled:opacity-60"
              >
                <span className="inline-flex items-center gap-2">
                  <Unlink className="h-4 w-4" aria-hidden="true" />
                  Disconnect
                </span>
              </button>
            </div>

            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h3 className="font-title text-title-sm text-on-surface">Choose your Telegram alerts</h3>
                  <p className="mt-1 font-body text-body-sm text-text-secondary">
                    Events without a saved Telegram preference are off until you enable them.
                  </p>
                </div>
                <span className="font-label text-label-sm text-text-secondary">
                  {NOTIFICATION_EVENT_TYPE_OPTIONS.length} notification types
                </span>
              </div>

                  {savePreferenceMutation.isPending && (
                    <p role="status" className="font-body text-body-sm text-text-secondary">
                      Saving your Telegram preference…
                    </p>
                  )}

              {prefsQuery.isError ? (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-3 rounded border border-danger bg-danger-tint p-3 text-on-danger-tint"
                >
                  <span className="font-body text-body-sm">
                    {getActionableError(prefsQuery.error, 'Unable to load Telegram preferences.')}
                  </span>
                  <button
                    type="button"
                    onClick={() => void prefsQuery.refetch()}
                    className="min-h-9 rounded border border-danger px-3 font-label text-label-md hover:bg-danger-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger"
                  >
                    Reload preferences
                  </button>
                </div>
              ) : prefsQuery.isLoading ? (
                <p role="status" className="font-body text-body-sm text-text-secondary">
                  Loading your notification preferences…
                </p>
              ) : (
                <div className="overflow-hidden rounded-md border border-border">
                  {NOTIFICATION_EVENT_TYPE_OPTIONS.map((option, index) => {
                    const preference = telegramPreferences.find(
                      (item) => item.eventType === option.value
                    );
                    const enabled = preference?.enabled === true;
                    return (
                      <div
                        key={option.value}
                        className={`flex items-center justify-between gap-4 px-3 py-3 sm:px-4 ${
                          index > 0 ? 'border-t border-border' : ''
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="font-label text-label-md text-on-surface">{option.label}</p>
                          <p className="mt-0.5 font-body text-body-sm text-text-secondary">
                            {enabled ? 'Sent to your Telegram chat' : 'Not sent to Telegram'}
                          </p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={enabled}
                          aria-label={`Telegram notifications for ${option.label}`}
                          disabled={savePreferenceMutation.isPending || prefsQuery.isFetching}
                          onClick={() => {
                            setActionError('');
                            savePreferenceMutation.mutate({
                              eventType: option.value,
                              enabled: !enabled,
                            });
                          }}
                          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 ${
                            enabled ? 'bg-primary' : 'bg-border-strong'
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                              enabled ? 'translate-x-6' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex items-start gap-2 rounded border border-border bg-surface-subtle p-3 font-body text-body-sm text-text-secondary">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <span>
                Your Telegram account is linked securely. WMP never asks for your Telegram password or bot token.
              </span>
            </div>
          </>
        ) : (
          <div className="flex flex-col gap-4 rounded-md border border-border bg-surface-subtle/70 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <Clock3 className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
              <div>
                <p className="font-label text-label-lg text-on-surface">Connect your own Telegram account</p>
                <p className="mt-1 max-w-xl font-body text-body-sm text-text-secondary">
                  WMP will create a private, one-time link. Open it in a private chat with the WMP bot before it expires.
                </p>
              </div>
            </div>

            {activeLink && !linkExpired ? (
              <div className="flex w-full flex-col gap-2 sm:w-auto sm:min-w-48">
                <a
                  href={activeLink.linkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-10 items-center justify-center gap-2 rounded bg-primary px-4 font-label text-label-md text-on-primary hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                >
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  Open Telegram
                </a>
                <p className="text-center font-label text-label-sm text-text-secondary">
                  Valid for {formatDuration(activeLink.expiresInSeconds)} · {formatCountdown(remainingSeconds)} remaining
                </p>
                <button
                  type="button"
                  disabled={statusQuery.isFetching}
                  onClick={() => void statusQuery.refetch()}
                  className="min-h-9 rounded border border-border-strong bg-surface px-3 font-label text-label-sm text-on-surface hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60"
                >
                  {statusQuery.isFetching ? 'Checking connection…' : "I've opened Telegram — check status"}
                </button>
              </div>
            ) : (
              <div className="flex w-full flex-col gap-2 sm:w-auto">
                {linkExpired && (
                  <p role="status" className="font-label text-label-sm text-warning">
                    This link has expired. Request a fresh one.
                  </p>
                )}
                <button
                  type="button"
                  disabled={linkMutation.isPending}
                  onClick={() => {
                    setActionError('');
                    setFeedback('');
                    linkMutation.mutate();
                  }}
                  className="inline-flex min-h-10 items-center justify-center gap-2 rounded bg-primary px-4 font-label text-label-md text-on-primary hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {linkMutation.isPending ? (
                    <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Send className="h-4 w-4" aria-hidden="true" />
                  )}
                  {linkMutation.isPending
                    ? 'Preparing link…'
                    : linkExpired
                      ? 'Request a fresh link'
                      : 'Connect Telegram'}
                </button>
              </div>
            )}
          </div>
        )}

        {feedback && (
          <p role="status" className="flex items-center gap-2 font-body text-body-sm text-on-success-tint">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
            <span>{feedback}</span>
          </p>
        )}
      </div>

      {confirmDisconnect && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-on-background/40 p-4">
          <div
            id="telegram-disconnect-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="telegram-disconnect-title"
            aria-describedby="telegram-disconnect-description"
            className="w-full max-w-md rounded-lg border border-border bg-surface p-5 shadow-xl"
          >
            <h3 id="telegram-disconnect-title" className="font-title text-title-md text-on-surface">
              Disconnect Telegram?
            </h3>
            <p id="telegram-disconnect-description" className="mt-2 font-body text-body-sm text-text-secondary">
              WMP will stop sending notifications to this Telegram account. Your other notification preferences will not change.
            </p>
            {disconnectMutation.isError && (
              <p role="alert" className="mt-3 rounded border border-danger bg-danger-tint p-2.5 font-body text-body-sm text-on-danger-tint">
                {getActionableError(
                  disconnectMutation.error,
                  'Unable to disconnect Telegram. Please try again.'
                )}
              </p>
            )}
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                ref={cancelDisconnectRef}
                type="button"
                onClick={() => setConfirmDisconnect(false)}
                className="min-h-9 rounded border border-border-strong bg-surface px-3.5 font-label text-label-md text-on-surface hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                Keep connected
              </button>
              <button
                type="button"
                disabled={disconnectMutation.isPending}
                onClick={() => disconnectMutation.mutate()}
                className="min-h-9 rounded bg-danger px-3.5 font-label text-label-md text-on-danger hover:bg-critical focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger disabled:opacity-60"
              >
                {disconnectMutation.isPending ? 'Disconnecting…' : 'Disconnect'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
