'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Save, ShieldAlert, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ForbiddenState } from '@/components/feedback/ForbiddenState';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { AppShell } from '@/components/layout/AppShell';
import { aiApi, type AiSettingsResponse, type UpdateAiSettingsRequest } from '@/lib/api/ai';
import { ApiClientError } from '@/lib/api/client';
import { queryKeys } from '@/lib/api/queryKeys';
import { canManageAi } from '@/lib/auth/permissions';
import { useAuthSession } from '@/lib/auth/tokenStore';
import { useFeedbackStore } from '@/lib/feedback/feedbackStore';

const SENSITIVE_KEY_RE = /(api[_-]?key|secret|token|credential)/i;

function findRedactedKeyFields(obj: unknown): string[] {
  if (!obj || typeof obj !== 'object') return [];
  return Object.keys(obj as Record<string, unknown>).filter((k) => {
    if (k === 'monthlyTokenBudget' || k === 'monthlyTokensUsed') return false;
    return SENSITIVE_KEY_RE.test(k);
  });
}

function clampPercent(used?: number, limit?: number): number {
  if (typeof used !== 'number' || typeof limit !== 'number' || limit <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((used / limit) * 100)));
}

function UsageBar({
  label,
  used,
  limit,
}: {
  label: string;
  used?: number;
  limit?: number;
}) {
  const hasValues = typeof used === 'number' && typeof limit === 'number' && limit > 0;
  const pct = clampPercent(used, limit);
  const nearLimit = pct >= 85;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-body-sm">
        <span className="font-label text-label-md text-on-surface">{label}</span>
        <span className="font-mono text-label-sm text-text-secondary tabular-nums">
          {hasValues
            ? `${used.toLocaleString()} / ${limit.toLocaleString()} (${pct}%)`
            : 'Not reported'}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        className="h-2.5 w-full rounded-full bg-surface-subtle border border-border overflow-hidden"
      >
        <div
          className={`h-full transition-all ${nearLimit ? 'bg-warning' : 'bg-primary'}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      {nearLimit && hasValues && (
        <p className="text-label-sm text-warning font-label">Approaching limit ({pct}%).</p>
      )}
    </div>
  );
}

export default function AdminAiSettingsPage() {
  const queryClient = useQueryClient();
  const permissions = useAuthSession((s) => s.permissions);
  const userId = useAuthSession((s) => s.user?.id ?? null);
  const pushToast = useFeedbackStore((s) => s.pushToast);

  const canManage = canManageAi(permissions);

  const settingsQuery = useQuery({
    queryKey: queryKeys.aiSettings,
    queryFn: () => aiApi.getSettings(),
    enabled: canManage,
    retry: false,
  });

  const usageQuery = useQuery({
    queryKey: queryKeys.aiUsage,
    queryFn: () => aiApi.getUsage(),
    enabled: canManage,
    retry: false,
  });

  const [enabled, setEnabled] = useState(false);
  const [enabledFeatures, setEnabledFeatures] = useState<string[]>([]);
  const [provider, setProvider] = useState('');
  const [model, setModel] = useState('');
  const [monthlyTokenBudget, setMonthlyTokenBudget] = useState('');
  const [perUserDailyRequests, setPerUserDailyRequests] = useState('');
  const [retentionDays, setRetentionDays] = useState('');
  const [storeContent, setStoreContent] = useState(false);
  const [allowedDataClasses, setAllowedDataClasses] = useState('');
  const [hydrated, setHydrated] = useState(false);

  const hydrateFrom = (data: AiSettingsResponse) => {
    setEnabled(Boolean(data.enabled));
    setEnabledFeatures(data.enabledFeatures ?? []);
    setProvider(data.provider ?? '');
    setModel(data.model ?? '');
    setMonthlyTokenBudget(
      typeof data.monthlyTokenBudget === 'number' ? String(data.monthlyTokenBudget) : ''
    );
    setPerUserDailyRequests(
      typeof data.perUserDailyRequests === 'number' ? String(data.perUserDailyRequests) : ''
    );
    setRetentionDays(typeof data.retentionDays === 'number' ? String(data.retentionDays) : '');
    setStoreContent(Boolean(data.storeContent));
    setAllowedDataClasses((data.allowedDataClasses ?? []).join(', '));
  };

  useEffect(() => {
    if (settingsQuery.data && !hydrated) {
      hydrateFrom(settingsQuery.data);
      setHydrated(true);
    }
  }, [settingsQuery.data, hydrated]);

  const availableFeatures = useMemo(
    () => settingsQuery.data?.enabledFeatures ?? [],
    [settingsQuery.data?.enabledFeatures]
  );

  const redactedKeyFields = useMemo(
    () => findRedactedKeyFields(settingsQuery.data),
    [settingsQuery.data]
  );

  const updateMutation = useMutation({
    mutationFn: (payload: UpdateAiSettingsRequest) => aiApi.updateSettings(payload),
    onSuccess: (updated: AiSettingsResponse) => {
      hydrateFrom(updated);
      queryClient.setQueryData(queryKeys.aiSettings, updated);
      queryClient.setQueryData(queryKeys.aiStatus(userId), {
        enabled: Boolean(updated.enabled),
        features: updated.enabledFeatures,
        mock: updated.mock,
      });
      pushToast({ kind: 'success', title: 'AI settings saved.' });
    },
    onError: (err) => {
      const msg = err instanceof ApiClientError ? err.title : 'Failed to save AI settings.';
      pushToast({ kind: 'error', title: msg });
    },
  });

  if (permissions && !canManage) {
    return (
      <AppShell breadcrumb={['Administration', 'AI Assistant']}>
        <ForbiddenState />
      </AppShell>
    );
  }

  const isUnavailable =
    settingsQuery.error instanceof ApiClientError &&
    (settingsQuery.error.status === 404 || settingsQuery.error.status === 403);

  const handleToggleFeature = (feature: string) => {
    setEnabledFeatures((prev) =>
      prev.includes(feature) ? prev.filter((f) => f !== feature) : [...prev, feature]
    );
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (updateMutation.isPending) return;
    const payload: UpdateAiSettingsRequest = {
      enabled,
      storeContent,
      ...(availableFeatures.length > 0 ? { enabledFeatures } : {}),
      ...(provider.trim() ? { provider: provider.trim() } : {}),
      ...(model.trim() ? { model: model.trim() } : {}),
      ...(monthlyTokenBudget.trim() !== '' && Number.isFinite(Number(monthlyTokenBudget))
        ? { monthlyTokenBudget: Number(monthlyTokenBudget) }
        : {}),
      ...(perUserDailyRequests.trim() !== '' && Number.isFinite(Number(perUserDailyRequests))
        ? { perUserDailyRequests: Number(perUserDailyRequests) }
        : {}),
      ...(retentionDays.trim() !== '' && Number.isFinite(Number(retentionDays))
        ? { retentionDays: Number(retentionDays) }
        : {}),
      ...(allowedDataClasses.trim() !== ''
        ? {
            allowedDataClasses: allowedDataClasses
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
          }
        : {}),
    };
    updateMutation.mutate(payload);
  };

  return (
    <AppShell breadcrumb={['Administration', 'AI Assistant']}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-primary" aria-hidden="true" />
            <span>AI Assistant Settings</span>
            {settingsQuery.data?.mock && (
              <span className="px-2 py-0.5 rounded bg-warning-tint text-on-warning-tint font-mono text-label-sm">
                MOCK
              </span>
            )}
          </h1>
          <p className="font-body text-body-sm text-text-secondary mt-0.5">
            Monitor AI usage, token budgets, and organization-level availability.
          </p>
        </div>
      </div>

      <div
        role="note"
        className="p-3 rounded-md border border-warning bg-warning-tint text-on-warning-tint font-label text-label-md flex items-center gap-2"
      >
        <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>Do not send confidential evaluation data to external AI.</span>
      </div>

      {redactedKeyFields.length > 0 && (
        <div
          role="alert"
          className="p-3 rounded-md border border-danger bg-danger-tint text-on-danger-tint font-label text-label-sm flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>
            Hidden sensitive field(s) returned by backend: {redactedKeyFields.join(', ')}. Ask the
            back end not to send API keys to the client.
          </span>
        </div>
      )}

      {settingsQuery.isLoading ? (
        <LoadingState message="Loading AI settings..." />
      ) : isUnavailable ? (
        <EmptyState
          title="AI settings unavailable"
          description="The AI configuration endpoint is not enabled or you do not have access."
        />
      ) : settingsQuery.isError ? (
        <EmptyState
          title="Could not load AI settings"
          description={
            settingsQuery.error instanceof ApiClientError
              ? settingsQuery.error.title
              : 'An unexpected error occurred.'
          }
          action={
            <button
              type="button"
              onClick={() => void settingsQuery.refetch()}
              className="h-9 px-4 rounded bg-primary text-on-primary font-label text-label-md"
            >
              Retry
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
          <section className="lg:col-span-7 bg-surface border border-border rounded-md p-gutter-lg space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-border pb-2">
              <h2 className="font-title text-title-md text-on-surface">Configuration</h2>
              <span
                className={`px-2 py-0.5 rounded font-label text-label-sm ${
                  settingsQuery.data?.enabled
                    ? 'bg-success-tint text-on-success-tint'
                    : 'bg-surface-subtle text-text-secondary border border-border'
                }`}
              >
                {settingsQuery.data?.enabled ? 'Enabled' : 'Disabled'}
              </span>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <label className="flex items-center gap-2.5 cursor-pointer font-label text-label-md text-on-surface">
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                  className="w-4 h-4 rounded-sm text-primary"
                />
                <span>Enable AI assistant for this organization</span>
              </label>

              {availableFeatures.length > 0 && (
                <fieldset className="space-y-2">
                  <legend className="font-label text-label-md text-on-surface">
                    Enabled features
                  </legend>
                  <div className="flex flex-col gap-2 pl-1">
                    {availableFeatures.map((feature) => (
                      <label
                        key={feature}
                        className="inline-flex items-center gap-2 font-body text-body-sm text-on-surface cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={enabledFeatures.includes(feature)}
                          onChange={() => handleToggleFeature(feature)}
                          className="w-4 h-4 rounded-sm text-primary"
                        />
                        <span className="font-mono text-label-sm">{feature}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1 block">
                  <span className="font-label text-label-sm text-text-secondary">Provider</span>
                  <input
                    type="text"
                    value={provider}
                    onChange={(e) => setProvider(e.target.value)}
                    className="w-full h-9 px-3 rounded border border-border-strong bg-surface text-body-sm text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  />
                </label>
                <label className="space-y-1 block">
                  <span className="font-label text-label-sm text-text-secondary">Model</span>
                  <input
                    type="text"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    className="w-full h-9 px-3 rounded border border-border-strong bg-surface text-body-sm text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  />
                </label>
                <label className="space-y-1 block">
                  <span className="font-label text-label-sm text-text-secondary">
                    Monthly token budget
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={monthlyTokenBudget}
                    onChange={(e) => setMonthlyTokenBudget(e.target.value)}
                    className="w-full h-9 px-3 rounded border border-border-strong bg-surface text-body-sm text-on-surface tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  />
                </label>
                <label className="space-y-1 block">
                  <span className="font-label text-label-sm text-text-secondary">
                    Daily requests per user
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={perUserDailyRequests}
                    onChange={(e) => setPerUserDailyRequests(e.target.value)}
                    className="w-full h-9 px-3 rounded border border-border-strong bg-surface text-body-sm text-on-surface tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  />
                </label>
                <label className="space-y-1 block">
                  <span className="font-label text-label-sm text-text-secondary">
                    Retention days
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={retentionDays}
                    onChange={(e) => setRetentionDays(e.target.value)}
                    className="w-full h-9 px-3 rounded border border-border-strong bg-surface text-body-sm text-on-surface tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  />
                </label>
                <label className="space-y-1 block">
                  <span className="font-label text-label-sm text-text-secondary">
                    Allowed data classes (comma-separated)
                  </span>
                  <input
                    type="text"
                    value={allowedDataClasses}
                    onChange={(e) => setAllowedDataClasses(e.target.value)}
                    className="w-full h-9 px-3 rounded border border-border-strong bg-surface text-body-sm text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  />
                </label>
              </div>

              <label className="flex items-center gap-2.5 cursor-pointer font-label text-label-md text-on-surface">
                <input
                  type="checkbox"
                  checked={storeContent}
                  onChange={(e) => setStoreContent(e.target.checked)}
                  className="w-4 h-4 rounded-sm text-primary"
                />
                <span>Store prompt/response content</span>
              </label>

              <div className="pt-2 border-t border-border flex justify-end">
                <button
                  type="submit"
                  disabled={updateMutation.isPending}
                  className="h-9 px-4 rounded bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-60 inline-flex items-center gap-1.5 font-label text-label-md"
                >
                  <Save className="w-4 h-4" aria-hidden="true" />
                  <span>{updateMutation.isPending ? 'Saving...' : 'Save settings'}</span>
                </button>
              </div>
            </form>
          </section>

          <section className="lg:col-span-5 bg-surface border border-border rounded-md p-gutter-lg space-y-4">
            <h2 className="font-title text-title-md text-on-surface border-b border-border pb-2">
              Usage &amp; Budget
            </h2>

            {usageQuery.isLoading ? (
              <LoadingState message="Loading usage..." />
            ) : usageQuery.isError ? (
              <p className="font-body text-body-sm text-text-secondary">
                Usage metrics are currently unavailable.
              </p>
            ) : (
              <div className="space-y-4">
                <UsageBar
                  label="Monthly tokens used"
                  used={usageQuery.data?.monthlyTokensUsed}
                  limit={usageQuery.data?.monthlyTokenBudget}
                />
                <dl className="grid grid-cols-2 gap-3 pt-2 border-t border-border">
                  <div className="rounded border border-border bg-surface-subtle p-3">
                    <dt className="font-label text-label-sm text-text-secondary">
                      Requests (month)
                    </dt>
                    <dd className="font-mono text-title-md text-on-surface tabular-nums mt-0.5">
                      {typeof usageQuery.data?.totalRequestsMonth === 'number'
                        ? usageQuery.data.totalRequestsMonth.toLocaleString()
                        : '—'}
                    </dd>
                  </div>
                  <div className="rounded border border-border bg-surface-subtle p-3">
                    <dt className="font-label text-label-sm text-text-secondary">
                      Failed (month)
                    </dt>
                    <dd className="font-mono text-title-md text-on-surface tabular-nums mt-0.5">
                      {typeof usageQuery.data?.failedRequestsMonth === 'number'
                        ? usageQuery.data.failedRequestsMonth.toLocaleString()
                        : '—'}
                    </dd>
                  </div>
                </dl>
              </div>
            )}
          </section>
        </div>
      )}
    </AppShell>
  );
}
