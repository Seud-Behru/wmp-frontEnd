'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  Unlink,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ForbiddenState } from '@/components/feedback/ForbiddenState';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { AppShell } from '@/components/layout/AppShell';
import { ApiClientError } from '@/lib/api/client';
import { queryKeys } from '@/lib/api/queryKeys';
import {
  telegramAdminApi,
  type TelegramAdminConfig,
  type TelegramCommandSetting,
  type TelegramLinkedMember,
  type TelegramTestResult,
  type TelegramWebhookStatus,
} from '@/lib/api/telegram';
import { canManageTelegram } from '@/lib/auth/permissions';
import { useAuthSession } from '@/lib/auth/tokenStore';
import { useFeedbackStore } from '@/lib/feedback/feedbackStore';
import { formatTimestampAddis } from '@/lib/utils/dates';

interface TelegramFieldErrors {
  botUsername?: string;
  webhookSecret?: string;
  rateLimitPerMinute?: string;
  linkCodeExpiryMinutes?: string;
  webhookUrl?: string;
}

const DEFAULT_TELEGRAM_WEBHOOK_URL = 'https://wmp-1.onrender.com/api/v1/telegram/webhook';

function normalizeWebhookUrl(raw?: string): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed || trimmed === '/api/v1/telegram/webhook') {
    return DEFAULT_TELEGRAM_WEBHOOK_URL;
  }
  return trimmed;
}

function generateRandomSecret(): string {
  const bytes = new Uint8Array(24);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function isValidTelegramUsername(raw: string): boolean {
  const clean = raw.trim().replace(/^@/, '');
  if (clean.length < 4 || clean.length > 32) return false;
  return /^[A-Za-z0-9_]+$/.test(clean) && clean.toLowerCase().endsWith('bot');
}

function getWebhookStatusDisplay(status: TelegramWebhookStatus): {
  label: string;
  textClass: string;
} {
  switch (status) {
    case 'VERIFIED':
      return { label: 'Verified', textClass: 'text-success' };
    case 'ERROR':
      return { label: 'Attention needed', textClass: 'text-danger' };
    case 'DISABLED':
      return { label: 'Disabled', textClass: 'text-text-muted' };
    default:
      return { label: 'Not verified', textClass: 'text-warning' };
  }
}

export default function AdminTelegramConfigPage() {
  const queryClient = useQueryClient();
  const permissions = useAuthSession((s) => s.permissions);
  const pushToast = useFeedbackStore((s) => s.pushToast);

  const canManage = canManageTelegram(permissions);

  const configQuery = useQuery({
    queryKey: queryKeys.telegramAdminConfig,
    queryFn: () => telegramAdminApi.getConfig(),
    enabled: canManage,
    retry: false,
  });

  const [memberSearch, setMemberSearch] = useState('');
  const linksQuery = useQuery({
    queryKey: queryKeys.telegramAdminLinks({ page: 1, pageSize: 50 }),
    queryFn: () => telegramAdminApi.listLinkedMembers({ page: 1, pageSize: 50 }),
    enabled: canManage,
    retry: false,
  });

  const [enabled, setEnabled] = useState(true);
  const [botUsername, setBotUsername] = useState('@SimbatechWMPBot');
  const [botTokenInput, setBotTokenInput] = useState('');
  const [showBotToken, setShowBotToken] = useState(false);
  const [webhookSecretInput, setWebhookSecretInput] = useState('');
  const [showWebhookSecret, setShowWebhookSecret] = useState(false);
  const [webhookUrl, setWebhookUrl] = useState(DEFAULT_TELEGRAM_WEBHOOK_URL);
  const [rateLimitPerMinute, setRateLimitPerMinute] = useState('30');
  const [linkCodeExpiryMinutes, setLinkCodeExpiryMinutes] = useState('10');
  const [notifyTaskAssigned, setNotifyTaskAssigned] = useState(true);
  const [notifyTaskOverdue, setNotifyTaskOverdue] = useState(true);
  const [notifyWorkLogReview, setNotifyWorkLogReview] = useState(true);
  const [notifyPenaltyApplied, setNotifyPenaltyApplied] = useState(true);
  const [allowedCommands, setAllowedCommands] = useState<TelegramCommandSetting[]>([]);
  const [hydrated, setHydrated] = useState(false);

  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [testResult, setTestResult] = useState<TelegramTestResult | null>(null);
  const [fieldErrors, setFieldErrors] = useState<TelegramFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<TelegramLinkedMember | null>(null);

  useEffect(() => {
    const cfg = configQuery.data;
    if (!cfg || hydrated) return;
    setEnabled(cfg.enabled);
    setBotUsername(cfg.botUsername || '');
    setWebhookUrl(normalizeWebhookUrl(cfg.webhookUrl));
    setRateLimitPerMinute(String(cfg.rateLimitPerMinute ?? 30));
    setLinkCodeExpiryMinutes(String(cfg.linkCodeExpiryMinutes ?? 10));
    setNotifyTaskAssigned(cfg.notifyTaskAssigned);
    setNotifyTaskOverdue(cfg.notifyTaskOverdue);
    setNotifyWorkLogReview(cfg.notifyWorkLogReview);
    setNotifyPenaltyApplied(cfg.notifyPenaltyApplied);
    setAllowedCommands(cfg.allowedCommands ?? []);
    setHydrated(true);
  }, [configQuery.data, hydrated]);

  const syncFormFromServer = (cfg: TelegramAdminConfig) => {
    setEnabled(cfg.enabled);
    setBotUsername(cfg.botUsername || '');
    setWebhookUrl(normalizeWebhookUrl(cfg.webhookUrl));
    setRateLimitPerMinute(String(cfg.rateLimitPerMinute ?? 30));
    setLinkCodeExpiryMinutes(String(cfg.linkCodeExpiryMinutes ?? 10));
    setNotifyTaskAssigned(cfg.notifyTaskAssigned);
    setNotifyTaskOverdue(cfg.notifyTaskOverdue);
    setNotifyWorkLogReview(cfg.notifyWorkLogReview);
    setNotifyPenaltyApplied(cfg.notifyPenaltyApplied);
    setAllowedCommands(cfg.allowedCommands ?? []);
    setBotTokenInput('');
    setWebhookSecretInput('');
  };

  const resolvedWebhookDisplayUrl = useMemo(() => {
    const raw = normalizeWebhookUrl(webhookUrl);
    if (raw.startsWith('http://') || raw.startsWith('https://')) {
      return raw;
    }
    return `https://wmp-1.onrender.com${raw.startsWith('/') ? raw : `/${raw}`}`;
  }, [webhookUrl]);

  const saveMutation = useMutation({
    mutationFn: () =>
      telegramAdminApi.updateConfig({
        enabled,
        botUsername: botUsername.trim(),
        ...(botTokenInput.trim() ? { botToken: botTokenInput.trim() } : {}),
        ...(webhookSecretInput.trim() ? { webhookSecret: webhookSecretInput.trim() } : {}),
        webhookUrl: normalizeWebhookUrl(webhookUrl),
        rateLimitPerMinute: Number(rateLimitPerMinute),
        linkCodeExpiryMinutes: Number(linkCodeExpiryMinutes),
        notifyTaskAssigned,
        notifyTaskOverdue,
        notifyWorkLogReview,
        notifyPenaltyApplied,
        allowedCommands,
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.telegramAdminConfig, updated);
      syncFormFromServer(updated);
      setFormError(null);
      setFieldErrors({});
      setTestResult(null);
      pushToast({ kind: 'success', title: 'Telegram configuration saved' });
    },
    onError: (err) => {
      if (err instanceof ApiClientError) {
        setFormError(err.title);
        if (err.fieldErrors) {
          setFieldErrors({
            botUsername: err.fieldErrors.botUsername,
            webhookSecret: err.fieldErrors.webhookSecret,
            rateLimitPerMinute: err.fieldErrors.rateLimitPerMinute,
            linkCodeExpiryMinutes: err.fieldErrors.linkCodeExpiryMinutes,
            webhookUrl: err.fieldErrors.webhookUrl,
          });
        }
      } else {
        setFormError('Failed to save Telegram configuration.');
      }
      pushToast({
        kind: 'error',
        title: err instanceof ApiClientError ? err.title : 'Failed to save configuration',
      });
    },
  });

  const testMutation = useMutation({
    mutationFn: () => telegramAdminApi.testConnection(),
    onSuccess: (res) => {
      setTestResult(res);
      queryClient.setQueryData(queryKeys.telegramAdminConfig, res.config);
      syncFormFromServer(res.config);
      pushToast({
        kind: res.ok ? 'success' : 'warning',
        title: res.ok ? 'Telegram bot connection verified' : 'Telegram verification reported an issue',
        description: res.message,
      });
    },
    onError: (err) => {
      pushToast({
        kind: 'error',
        title: err instanceof ApiClientError ? err.title : 'Failed to verify Telegram connection',
      });
    },
  });

  const revokeMutation = useMutation({
    mutationFn: (userId: string) => telegramAdminApi.revokeMemberLink(userId),
    onSuccess: () => {
      setRevokeTarget(null);
      queryClient.invalidateQueries({ queryKey: ['admin', 'integrations', 'telegram'] });
      pushToast({ kind: 'success', title: 'Member Telegram link revoked' });
    },
    onError: (err) => {
      pushToast({
        kind: 'error',
        title: err instanceof ApiClientError ? err.title : 'Failed to revoke link',
      });
    },
  });

  const validateAndSubmit = (e?: FormEvent) => {
    e?.preventDefault();
    const nextErrors: TelegramFieldErrors = {};
    const trimmedName = botUsername.trim();
    if (trimmedName && !isValidTelegramUsername(trimmedName)) {
      nextErrors.botUsername =
        'Bot username must use letters, digits, or underscores and end with "bot" (e.g. @SimbatechWMPBot).';
    }
    if (webhookSecretInput.trim() && webhookSecretInput.trim().length < 12) {
      nextErrors.webhookSecret = 'Webhook secret must be at least 12 characters.';
    }
    const rl = Number(rateLimitPerMinute);
    if (!rateLimitPerMinute.trim() || Number.isNaN(rl) || rl < 1 || rl > 1000) {
      nextErrors.rateLimitPerMinute = 'Rate limit must be between 1 and 1000 messages/min.';
    }
    const exp = Number(linkCodeExpiryMinutes);
    if (!linkCodeExpiryMinutes.trim() || Number.isNaN(exp) || exp < 1 || exp > 60) {
      nextErrors.linkCodeExpiryMinutes = 'Link code expiry must be between 1 and 60 minutes.';
    }
    if (!webhookUrl.trim()) {
      nextErrors.webhookUrl = 'Webhook endpoint path or URL is required.';
    }

    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setFormError('Review the highlighted fields before saving.');
      return;
    }

    setFormError(null);
    saveMutation.mutate();
  };

  const handleCopyWebhook = async () => {
    try {
      await navigator.clipboard.writeText(resolvedWebhookDisplayUrl);
      setCopiedWebhook(true);
      setTimeout(() => setCopiedWebhook(false), 2000);
      pushToast({ kind: 'success', title: 'Webhook URL copied' });
    } catch {
      pushToast({ kind: 'error', title: 'Unable to copy to clipboard' });
    }
  };

  const toggleCommand = (command: string) => {
    setAllowedCommands((prev) =>
      prev.map((c) => (c.command === command ? { ...c, enabled: !c.enabled } : c))
    );
  };

  const linkedMembers = useMemo(() => {
    const all = linksQuery.data?.items ?? [];
    const q = memberSearch.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (m) =>
        m.fullName.toLowerCase().includes(q) ||
        (m.email ?? '').toLowerCase().includes(q) ||
        (m.telegramHandle ?? '').toLowerCase().includes(q)
    );
  }, [linksQuery.data, memberSearch]);

  if (permissions && !canManage) {
    return (
      <AppShell breadcrumb={['Administration', 'Telegram Configuration']}>
        <ForbiddenState
          title="Telegram Configuration Restricted"
          description="Only organization administrators and owners can configure the workspace Telegram bot."
        />
      </AppShell>
    );
  }

  const serverConfig = configQuery.data;
  const webhookStatusInfo = getWebhookStatusDisplay(
    serverConfig?.webhookStatus ?? (enabled ? 'UNVERIFIED' : 'DISABLED')
  );
  const linkedCount = serverConfig?.linkedMembersCount ?? linkedMembers.length;
  const linksEndpointUnavailable =
    linksQuery.isError &&
    linksQuery.error instanceof ApiClientError &&
    linksQuery.error.status === 404;

  return (
    <AppShell breadcrumb={['Administration', 'Telegram Configuration']}>
      {/* Top Bar */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">
            Telegram Bot Configuration
          </h1>
          <p className="font-body text-body-sm text-text-secondary mt-0.5">
            Configure BotFather credentials, webhook verification, notification triggers, and allowed slash commands.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={configQuery.isLoading || testMutation.isPending}
            onClick={() => testMutation.mutate()}
            className="h-9 px-3.5 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-md inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${testMutation.isPending ? 'animate-spin' : ''}`} />
            {testMutation.isPending ? 'Testing...' : 'Test Connection'}
          </button>
          <button
            type="button"
            disabled={configQuery.isLoading || saveMutation.isPending}
            onClick={() => validateAndSubmit()}
            className="h-9 px-4 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saveMutation.isPending ? 'Saving...' : 'Save Configuration'}
          </button>
        </div>
      </div>

      {configQuery.isLoading ? (
        <LoadingState message="Loading Telegram bot configuration..." />
      ) : configQuery.isError ? (
        <div
          role="alert"
          className="p-4 rounded-md border border-danger bg-danger-tint text-on-danger-tint flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2 font-body text-body-sm">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>
              {configQuery.error instanceof ApiClientError
                ? configQuery.error.title
                : 'Could not load Telegram configuration.'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => configQuery.refetch()}
            className="h-8 px-3 rounded bg-surface border border-danger text-on-surface font-label text-label-sm"
          >
            Retry
          </button>
        </div>
      ) : (
        <form onSubmit={validateAndSubmit} className="flex flex-col gap-gutter-lg" noValidate>
          {/* Status Summary Strip */}
          <section
            aria-label="Telegram integration summary"
            className="bg-surface border border-border rounded-md grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-border"
          >
            <div className="p-4 flex flex-col gap-1">
              <span className="font-label text-label-sm text-text-muted uppercase tracking-wide">
                Integration Status
              </span>
              <span
                className={`font-title text-title-md ${enabled ? 'text-success' : 'text-text-muted'}`}
              >
                {enabled ? 'Enabled' : 'Disabled'}
              </span>
              <span className="font-mono text-mono-sm text-text-secondary truncate">
                {botUsername || 'Not set'}
              </span>
            </div>

            <div className="p-4 flex flex-col gap-1">
              <span className="font-label text-label-sm text-text-muted uppercase tracking-wide">
                Webhook Status
              </span>
              <span className={`font-title text-title-md ${webhookStatusInfo.textClass}`}>
                {webhookStatusInfo.label}
              </span>
              <span className="font-body text-body-sm text-text-secondary tabular-nums">
                {serverConfig?.lastVerifiedAt
                  ? `Checked ${formatTimestampAddis(serverConfig.lastVerifiedAt)}`
                  : 'Run Test Connection to verify'}
              </span>
            </div>

            <div className="p-4 flex flex-col gap-1">
              <span className="font-label text-label-sm text-text-muted uppercase tracking-wide">
                Linked Accounts
              </span>
              <span className="font-title text-title-md text-on-surface tabular-nums">
                {linkedCount}
              </span>
              <span className="font-body text-body-sm text-text-secondary">
                Active staff links
              </span>
            </div>

            <div className="p-4 flex flex-col gap-1">
              <span className="font-label text-label-sm text-text-muted uppercase tracking-wide">
                Rate &amp; Code Policy
              </span>
              <span className="font-title text-title-md text-on-surface tabular-nums">
                {rateLimitPerMinute || '30'} msg/min
              </span>
              <span className="font-body text-body-sm text-text-secondary tabular-nums">
                Link expires in {linkCodeExpiryMinutes || '10'}m
              </span>
            </div>
          </section>

          {formError && (
            <div
              role="alert"
              className="p-3 rounded-md border border-danger bg-danger-tint text-on-danger-tint font-label text-label-md flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {serverConfig?.lastError && !testResult && (
            <div
              role="alert"
              className="p-3 rounded-md border border-warning bg-warning-tint text-on-warning-tint font-body text-body-sm flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>Last webhook error: {serverConfig.lastError}</span>
            </div>
          )}

          {testResult && (
            <div
              role="status"
              className={`p-3 rounded-md border font-body text-body-sm flex items-start gap-2 ${
                testResult.ok
                  ? 'border-success bg-success-tint text-on-success-tint'
                  : 'border-warning bg-warning-tint text-on-warning-tint'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <div>
                <div className="font-label text-label-md">{testResult.message}</div>
                <div className="text-label-sm opacity-90 tabular-nums mt-0.5">
                  Status: {testResult.webhookStatus} · Checked {formatTimestampAddis(testResult.checkedAt)}
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
            {/* Credentials & Webhook */}
            <section className="lg:col-span-7 bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-4">
              <div className="pb-3 border-b border-border flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bot className="w-4 h-4 text-primary" />
                  <h2 className="font-title text-title-md text-on-surface">
                    Bot Credentials &amp; Webhook
                  </h2>
                </div>
                <label className="inline-flex items-center gap-2 font-label text-label-md text-on-surface cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enabled}
                    onChange={(e) => setEnabled(e.target.checked)}
                    className="rounded border-border-strong text-primary focus:ring-primary"
                  />
                  <span>Enable Telegram Bot</span>
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="tg-bot-username" className="block font-label text-label-md text-on-surface mb-1">
                    Bot Username
                  </label>
                  <input
                    id="tg-bot-username"
                    type="text"
                    value={botUsername}
                    onChange={(e) => setBotUsername(e.target.value)}
                    placeholder="@SimbatechWMPBot"
                    aria-invalid={Boolean(fieldErrors.botUsername)}
                    className={`w-full h-9 px-3 rounded border text-body-sm bg-surface font-mono ${
                      fieldErrors.botUsername ? 'border-danger' : 'border-border-strong'
                    }`}
                  />
                  {fieldErrors.botUsername && (
                    <p className="mt-1 text-label-sm text-danger">{fieldErrors.botUsername}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="tg-webhook-path" className="block font-label text-label-md text-on-surface mb-1">
                    Webhook Route
                  </label>
                  <input
                    id="tg-webhook-path"
                    type="text"
                    value={webhookUrl}
                    onChange={(e) => setWebhookUrl(e.target.value)}
                    placeholder={DEFAULT_TELEGRAM_WEBHOOK_URL}
                    aria-invalid={Boolean(fieldErrors.webhookUrl)}
                    className={`w-full h-9 px-3 rounded border text-body-sm bg-surface font-mono ${
                      fieldErrors.webhookUrl ? 'border-danger' : 'border-border-strong'
                    }`}
                  />
                  {fieldErrors.webhookUrl && (
                    <p className="mt-1 text-label-sm text-danger">{fieldErrors.webhookUrl}</p>
                  )}
                </div>
              </div>

              {/* Write-only Bot Token */}
              <div className="p-3.5 rounded border border-border bg-surface-subtle flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="tg-bot-token" className="font-label text-label-md text-on-surface inline-flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-primary" />
                    BotFather API Token
                  </label>
                  <span className="font-mono text-label-sm text-text-secondary">
                    {serverConfig?.hasBotToken
                      ? `Stored (${serverConfig.botTokenMasked ?? 'configured'})`
                      : 'Not configured'}
                  </span>
                </div>

                <div className="relative">
                  <input
                    id="tg-bot-token"
                    type={showBotToken ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={botTokenInput}
                    onChange={(e) => setBotTokenInput(e.target.value)}
                    placeholder={
                      serverConfig?.hasBotToken
                        ? 'Enter a new token only if rotating credentials...'
                        : 'Paste token from @BotFather (stored encrypted server-side)'
                    }
                    className="w-full h-9 pl-3 pr-9 rounded border border-border-strong bg-surface text-body-sm font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowBotToken((v) => !v)}
                    aria-label={showBotToken ? 'Hide entered token' : 'Show entered token'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-text-muted hover:text-on-surface"
                  >
                    {showBotToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="font-body text-label-sm text-text-muted">
                  Write-only credential. Existing tokens are encrypted at rest and never returned to the browser.
                </p>
              </div>

              {/* Webhook Endpoint Copy & Secret */}
              <div className="flex flex-col gap-3">
                <div>
                  <span className="block font-label text-label-md text-on-surface mb-1">
                    Full Webhook Endpoint URL
                  </span>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      aria-label="Full webhook endpoint URL"
                      value={resolvedWebhookDisplayUrl}
                      className="flex-1 h-9 px-3 rounded border border-border bg-surface-subtle font-mono text-label-sm text-text-secondary"
                    />
                    <button
                      type="button"
                      onClick={handleCopyWebhook}
                      className="h-9 px-3 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-sm inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      {copiedWebhook ? <Check className="w-3.5 h-3.5 text-success" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedWebhook ? 'Copied' : 'Copy URL'}
                    </button>
                  </div>
                </div>

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                    <label htmlFor="tg-webhook-secret" className="font-label text-label-md text-on-surface">
                      Webhook Secret Header Token
                    </label>
                    <span className="font-mono text-label-sm text-text-secondary">
                      {serverConfig?.hasWebhookSecret
                        ? `Stored (${serverConfig.webhookSecretMasked ?? 'configured'})`
                        : 'Optional (min 12 chars)'}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 min-w-[200px]">
                      <input
                        id="tg-webhook-secret"
                        type={showWebhookSecret ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={webhookSecretInput}
                        onChange={(e) => setWebhookSecretInput(e.target.value)}
                        aria-invalid={Boolean(fieldErrors.webhookSecret)}
                        placeholder="X-Telegram-Bot-Api-Secret-Token value..."
                        className={`w-full h-9 pl-3 pr-9 rounded border bg-surface text-body-sm font-mono ${
                          fieldErrors.webhookSecret ? 'border-danger' : 'border-border-strong'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowWebhookSecret((v) => !v)}
                        aria-label={showWebhookSecret ? 'Hide webhook secret' : 'Show webhook secret'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-text-muted hover:text-on-surface"
                      >
                        {showWebhookSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setWebhookSecretInput(generateRandomSecret())}
                      className="h-9 px-3 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-sm whitespace-nowrap"
                    >
                      Generate Secret
                    </button>
                  </div>
                  {fieldErrors.webhookSecret && (
                    <p className="mt-1 text-label-sm text-danger">{fieldErrors.webhookSecret}</p>
                  )}
                </div>
              </div>
            </section>

            {/* Right: Notification Triggers, Guardrails & Privacy */}
            <section className="lg:col-span-5 bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-4">
              <div className="pb-3 border-b border-border">
                <h2 className="font-title text-title-md text-on-surface">
                  Notifications &amp; Guardrails
                </h2>
                <p className="font-body text-body-sm text-text-secondary mt-0.5">
                  Control outbound alerts, throttling limits, and privacy policies.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="tg-rate-limit" className="block font-label text-label-md text-on-surface mb-1">
                    Rate Limit (msg/min) *
                  </label>
                  <input
                    id="tg-rate-limit"
                    type="number"
                    min={1}
                    max={1000}
                    value={rateLimitPerMinute}
                    onChange={(e) => setRateLimitPerMinute(e.target.value)}
                    aria-invalid={Boolean(fieldErrors.rateLimitPerMinute)}
                    className={`w-full h-9 px-3 rounded border font-mono text-mono-sm tabular-nums bg-surface ${
                      fieldErrors.rateLimitPerMinute ? 'border-danger' : 'border-border-strong'
                    }`}
                  />
                  {fieldErrors.rateLimitPerMinute && (
                    <p className="mt-1 text-label-sm text-danger">{fieldErrors.rateLimitPerMinute}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="tg-code-expiry" className="block font-label text-label-md text-on-surface mb-1">
                    Link Expiry (min) *
                  </label>
                  <input
                    id="tg-code-expiry"
                    type="number"
                    min={1}
                    max={60}
                    value={linkCodeExpiryMinutes}
                    onChange={(e) => setLinkCodeExpiryMinutes(e.target.value)}
                    aria-invalid={Boolean(fieldErrors.linkCodeExpiryMinutes)}
                    className={`w-full h-9 px-3 rounded border font-mono text-mono-sm tabular-nums bg-surface ${
                      fieldErrors.linkCodeExpiryMinutes ? 'border-danger' : 'border-border-strong'
                    }`}
                  />
                  {fieldErrors.linkCodeExpiryMinutes && (
                    <p className="mt-1 text-label-sm text-danger">{fieldErrors.linkCodeExpiryMinutes}</p>
                  )}
                </div>
              </div>

              <fieldset className="flex flex-col gap-2 pt-2 border-t border-border">
                <legend className="font-label text-label-md text-on-surface mb-1">
                  Outbound Bot Notifications
                </legend>
                {[
                  {
                    id: 'notif-task-assigned',
                    label: 'Task assigned or reassigned',
                    checked: notifyTaskAssigned,
                    onChange: setNotifyTaskAssigned,
                  },
                  {
                    id: 'notif-task-overdue',
                    label: 'Overdue task reminders',
                    checked: notifyTaskOverdue,
                    onChange: setNotifyTaskOverdue,
                  },
                  {
                    id: 'notif-worklog-review',
                    label: 'Work log review approvals & rejections',
                    checked: notifyWorkLogReview,
                    onChange: setNotifyWorkLogReview,
                  },
                  {
                    id: 'notif-penalty-applied',
                    label: 'Penalty & score adjustment alerts',
                    checked: notifyPenaltyApplied,
                    onChange: setNotifyPenaltyApplied,
                  },
                ].map((opt) => (
                  <label
                    key={opt.id}
                    htmlFor={opt.id}
                    className="flex items-center gap-2.5 py-1 text-body-sm text-on-surface cursor-pointer"
                  >
                    <input
                      id={opt.id}
                      type="checkbox"
                      checked={opt.checked}
                      onChange={(e) => opt.onChange(e.target.checked)}
                      className="rounded border-border-strong text-primary focus:ring-primary"
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </fieldset>

              <div className="p-3 rounded border border-border bg-surface-subtle flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <div className="text-body-sm text-text-secondary">
                  <div className="font-label text-label-md text-on-surface">
                    Confidentiality &amp; Audit Enforcement
                  </div>
                  <p className="mt-0.5">
                    Supervisor evaluation scores and private remarks are always blocked from Telegram delivery (FR-TGM-24). Bot configuration changes and link events log under{' '}
                    <span className="font-mono text-on-surface">channel=telegram</span> / <span className="font-mono text-on-surface">web</span>.{' '}
                    <Link href="/admin/audit" className="text-primary hover:underline font-label">
                      View Audit Log
                    </Link>
                  </p>
                </div>
              </div>
            </section>
          </div>

          {/* Allowed Slash Commands Matrix */}
          <section className="bg-surface border border-border rounded-md overflow-hidden">
            <div className="px-4 py-3 border-b border-border flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-title text-title-md text-on-surface">
                  Allowed Bot Commands
                </h2>
                <p className="font-body text-body-sm text-text-secondary">
                  Enable or restrict slash commands executed by linked members in Telegram.
                </p>
              </div>
              <span className="font-mono text-label-sm text-text-secondary tabular-nums">
                {allowedCommands.filter((c) => c.enabled).length} of {allowedCommands.length} active
              </span>
            </div>

            {allowedCommands.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  title="No commands configured"
                  description="Command definitions will appear once the integration profile loads."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[600px] text-left border-collapse">
                  <thead className="bg-surface-subtle border-b border-border">
                    <tr>
                      <th className="px-4 py-2.5 font-label text-label-sm text-text-secondary uppercase">
                        Command
                      </th>
                      <th className="px-4 py-2.5 font-label text-label-sm text-text-secondary uppercase">
                        Description
                      </th>
                      <th className="px-4 py-2.5 font-label text-label-sm text-text-secondary uppercase text-right">
                        Enabled
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border text-body-sm">
                    {allowedCommands.map((cmd) => (
                      <tr key={cmd.command} className="hover:bg-surface-subtle/60 h-10">
                        <td className="px-4 py-2 font-mono text-mono-sm text-on-surface whitespace-nowrap">
                          {cmd.command}
                        </td>
                        <td className="px-4 py-2 text-text-secondary">{cmd.description}</td>
                        <td className="px-4 py-2 text-right">
                          <input
                            type="checkbox"
                            aria-label={`Enable ${cmd.command}`}
                            checked={cmd.enabled}
                            onChange={() => toggleCommand(cmd.command)}
                            className="rounded border-border-strong text-primary focus:ring-primary"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Linked Member Accounts */}
          <section className="bg-surface border border-border rounded-md overflow-hidden">
            <div className="px-4 py-3 border-b border-border flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-title text-title-md text-on-surface">
                  Linked Member Accounts
                </h2>
                <p className="font-body text-body-sm text-text-secondary">
                  {linkedCount} active staff {linkedCount === 1 ? 'account' : 'accounts'} connected to {botUsername || 'the Telegram bot'}.
                </p>
              </div>
              {!linksEndpointUnavailable && (
                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    placeholder="Search member or @handle..."
                    aria-label="Search linked members"
                    className="w-full h-9 pl-9 pr-3 rounded border border-border-strong bg-surface text-body-sm"
                  />
                </div>
              )}
            </div>

            {linksQuery.isLoading ? (
              <div className="p-4">
                <LoadingState message="Loading linked accounts..." />
              </div>
            ) : linksEndpointUnavailable ? (
              <div className="p-4">
                <EmptyState
                  title={`${linkedCount} linked ${linkedCount === 1 ? 'account' : 'accounts'} active`}
                  description="Staff link and unlink their Telegram accounts from their own notification settings. Individual member listing is not enabled on this backend endpoint."
                />
              </div>
            ) : linksQuery.isError ? (
              <div className="p-4 flex items-center justify-between gap-3 text-body-sm text-danger">
                <span>Could not load linked Telegram accounts.</span>
                <button
                  type="button"
                  onClick={() => linksQuery.refetch()}
                  className="h-8 px-3 rounded border border-border-strong text-on-surface font-label text-label-sm"
                >
                  Retry
                </button>
              </div>
            ) : linkedMembers.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  title="No linked Telegram accounts"
                  description={
                    memberSearch.trim()
                      ? 'No linked members match your search filter.'
                      : 'Members can connect their account from their notification settings using a one-time Telegram link.'
                  }
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-left border-collapse">
                  <thead className="bg-surface-subtle border-b border-border">
                    <tr>
                      <th className="px-4 py-2.5 font-label text-label-sm text-text-secondary uppercase">
                        Member
                      </th>
                      <th className="px-4 py-2.5 font-label text-label-sm text-text-secondary uppercase">
                        Telegram Handle
                      </th>
                      <th className="px-4 py-2.5 font-label text-label-sm text-text-secondary uppercase">
                        Chat ID
                      </th>
                      <th className="px-4 py-2.5 font-label text-label-sm text-text-secondary uppercase">
                        Linked
                      </th>
                      <th className="px-4 py-2.5 font-label text-label-sm text-text-secondary uppercase text-right">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border text-body-sm">
                    {linkedMembers.map((member) => (
                      <tr key={member.userId} className="hover:bg-surface-subtle/60 h-11">
                        <td className="px-4 py-2">
                          <div className="font-title text-title-sm text-on-surface">
                            {member.fullName}
                          </div>
                          <div className="text-label-sm text-text-secondary">
                            {member.jobTitle ? `${member.jobTitle} · ` : ''}
                            {member.email}
                          </div>
                        </td>
                        <td className="px-4 py-2 font-mono text-mono-sm text-primary">
                          {member.telegramHandle || '—'}
                        </td>
                        <td className="px-4 py-2 font-mono text-mono-sm text-text-secondary tabular-nums">
                          {member.telegramChatId || '—'}
                        </td>
                        <td className="px-4 py-2 text-text-secondary tabular-nums whitespace-nowrap">
                          {member.linkedAt ? formatTimestampAddis(member.linkedAt) : '—'}
                        </td>
                        <td className="px-4 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => setRevokeTarget(member)}
                            className="h-8 px-2.5 rounded border border-border-strong hover:border-danger hover:text-danger font-label text-label-sm inline-flex items-center gap-1 whitespace-nowrap"
                          >
                            <Unlink className="w-3.5 h-3.5" />
                            Revoke
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </form>
      )}

      {/* Revoke Member Confirmation Modal */}
      {revokeTarget && (
        <div
          className="fixed inset-0 z-50 bg-on-background/30 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="revoke-telegram-heading"
        >
          <div className="w-full max-w-md bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-3">
            <h2 id="revoke-telegram-heading" className="font-headline text-headline-md text-on-surface">
              Revoke Telegram link?
            </h2>
            <p className="font-body text-body-sm text-text-secondary">
              Disconnect{' '}
              <strong className="text-on-surface">{revokeTarget.fullName}</strong> (
              <span className="font-mono">{revokeTarget.telegramHandle || revokeTarget.userId}</span>
              ) from the workspace Telegram bot? They will need a new one-time link to reconnect.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={revokeMutation.isPending}
                onClick={() => setRevokeTarget(null)}
                className="h-9 px-3 rounded border border-border-strong font-label text-label-md"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={revokeMutation.isPending}
                onClick={() => revokeMutation.mutate(revokeTarget.userId)}
                className="h-9 px-4 rounded bg-danger text-on-danger disabled:opacity-50 font-label text-label-md inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {revokeMutation.isPending ? 'Revoking...' : 'Confirm Revoke'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
