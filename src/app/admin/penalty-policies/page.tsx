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
import Link from 'next/link';
import { useState } from 'react';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { AppShell } from '@/components/layout/AppShell';
import { ApiClientError } from '@/lib/api/client';
import { penaltiesApi, type PenaltyPolicy } from '@/lib/api/penalties';
import { queryKeys } from '@/lib/api/queryKeys';
import { hasAnyRole, hasPermission } from '@/lib/auth/permissions';
import { useAuthSession } from '@/lib/auth/tokenStore';
import { useFeedbackStore } from '@/lib/feedback/feedbackStore';
import { formatTimestampAddis } from '@/lib/utils/dates';

export default function AdminPenaltyPoliciesPage() {
  const queryClient = useQueryClient();
  const permissions = useAuthSession((s) => s.permissions);
  const pushToast = useFeedbackStore((s) => s.pushToast);

  const canManagePolicies =
    hasPermission(permissions, 'penalty_policies', 'read') ||
    hasPermission(permissions, 'penalty_policies', 'create') ||
    hasPermission(permissions, 'penalties', 'manage') ||
    hasAnyRole(permissions, ['OWNER', 'ADMIN']);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PenaltyPolicy | null>(null);
  const [name, setName] = useState('');
  const [mode, setMode] = useState('FLAT');
  const [amount, setAmount] = useState('5');
  const [graceHours, setGraceHours] = useState('0');
  const [maxPenalty, setMaxPenalty] = useState('');
  const [appliesToType, setAppliesToType] = useState('ORG');
  const [appliesToId, setAppliesToId] = useState('');
  const [active, setActive] = useState(false);

  const [formError, setFormError] = useState<string | null>(null);
  const [conflictNotice, setConflictNotice] = useState<string | null>(null);

  const policiesQuery = useQuery({
    queryKey: queryKeys.penaltyPolicies({ page: 1, pageSize: 50 }),
    queryFn: () => penaltiesApi.listPolicies({ page: 1, pageSize: 50 }),
    enabled: canManagePolicies,
    retry: false,
  });

  const openCreateModal = () => {
    setEditing(null);
    setName('');
    setMode('FLAT');
    setAmount('5');
    setGraceHours('0');
    setMaxPenalty('');
    setAppliesToType('ORG');
    setAppliesToId('');
    setActive(false);
    setFormError(null);
    setConflictNotice(null);
    setModalOpen(true);
  };

  const openEditModal = (policy: PenaltyPolicy) => {
    setEditing(policy);
    setName(policy.name ?? '');
    setMode(policy.mode ?? 'FLAT');
    setAmount(policy.amount !== undefined ? String(policy.amount) : '0');
    setGraceHours(policy.graceHours !== undefined ? String(policy.graceHours) : '0');
    setMaxPenalty(policy.maxPenalty !== undefined ? String(policy.maxPenalty) : '');
    setAppliesToType(policy.appliesToType ?? 'ORG');
    setAppliesToId(policy.appliesToId ?? '');
    setActive(Boolean(policy.active));
    setFormError(null);
    setConflictNotice(null);
    setModalOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const parsedAmount = Number(amount);
      const parsedGrace = Math.trunc(Number(graceHours));
      const parsedMax = maxPenalty.trim() ? Number(maxPenalty) : undefined;

      if (editing?.id) {
        return penaltiesApi.updatePolicy(editing.id, {
          name: name.trim(),
          mode,
          amount: parsedAmount,
          graceHours: parsedGrace,
          maxPenalty: parsedMax,
          appliesToType,
          appliesToId: appliesToType === 'ORG' ? undefined : appliesToId.trim() || undefined,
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
        appliesToId: appliesToType === 'ORG' ? undefined : appliesToId.trim() || undefined,
        active,
      });
    },
    onSuccess: () => {
      setModalOpen(false);
      setEditing(null);
      setFormError(null);
      setConflictNotice(null);
      queryClient.invalidateQueries({ queryKey: ['penalty-policies'] });
      pushToast({ kind: 'success', title: 'Penalty policy saved' });
    },
    onError: (err) => {
      if (err instanceof ApiClientError && err.status === 409) {
        setConflictNotice(err.title || 'This was changed by someone else. Reload?');
      } else {
        setFormError(err instanceof ApiClientError ? err.title : 'Could not save penalty policy.');
      }
    },
  });

  if (permissions && !canManagePolicies) {
    return (
      <AppShell breadcrumb={['Administration', 'Penalty Policies']}>
        <EmptyState
          title="Administrator permission required"
          description="Only organization administrators can manage late-submission penalty policies."
          action={
            <Link
              href="/my-penalties"
              className="h-9 px-4 rounded bg-primary text-on-primary font-label text-label-md inline-flex items-center"
            >
              View My Penalties
            </Link>
          }
        />
      </AppShell>
    );
  }

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setConflictNotice(null);

    if (name.trim().length < 2) {
      setFormError('Policy name must be at least 2 characters.');
      return;
    }
    const amt = Number(amount);
    if (Number.isNaN(amt) || amt < 0) {
      setFormError('Penalty amount must be 0 or greater.');
      return;
    }
    const gh = Number(graceHours);
    if (Number.isNaN(gh) || gh < 0 || !Number.isInteger(gh)) {
      setFormError('Grace hours must be a whole number (0 or greater).');
      return;
    }
    if (maxPenalty.trim()) {
      const mx = Number(maxPenalty);
      if (Number.isNaN(mx) || mx < 0) {
        setFormError('Maximum penalty must be 0 or greater.');
        return;
      }
      if (mx < amt) {
        setFormError('Maximum penalty should be greater than or equal to the base amount.');
        return;
      }
    }
    if (appliesToType !== 'ORG' && !appliesToId.trim()) {
      setFormError(`Enter the target ${appliesToType.toLowerCase()} ID when scope is not ORG.`);
      return;
    }
    if (saveMutation.isPending) return;
    saveMutation.mutate();
  };

  const policies = policiesQuery.data?.items ?? [];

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
          className="h-9 px-4 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md inline-flex items-center gap-1.5"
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
              {policies.map((pol) => (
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
                    {pol.appliesToType || 'ORG'}
                    {pol.isDefault ? ' (Default)' : ''}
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
                      className="h-8 px-2.5 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-sm inline-flex items-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Edit
                    </button>
                  </td>
                </tr>
              ))}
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
        >
          <form
            onSubmit={handleSave}
            className="w-full max-w-lg bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-3"
          >
            <h2 className="font-headline text-headline-md text-on-surface">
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
                Policy Name
              </label>
              <input
                id="pol-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Standard Daily Late Policy"
                className="w-full h-9 px-3 rounded border border-border-strong bg-surface text-body-sm"
              />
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
                  className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
                >
                  <option value="FLAT">FLAT</option>
                  <option value="PER_DAY">PER_DAY</option>
                  <option value="PERCENT">PERCENT</option>
                  <option value="FIXED">FIXED</option>
                </select>
              </div>
              <div>
                <label htmlFor="pol-amount" className="block font-label text-label-sm mb-1">
                  Amount
                </label>
                <input
                  id="pol-amount"
                  type="number"
                  step="0.5"
                  min="0"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface font-mono text-mono-sm"
                />
              </div>
              <div>
                <label htmlFor="pol-grace" className="block font-label text-label-sm mb-1">
                  Grace Hours
                </label>
                <input
                  id="pol-grace"
                  type="number"
                  step="1"
                  min="0"
                  value={graceHours}
                  onChange={(e) => setGraceHours(e.target.value)}
                  className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface font-mono text-mono-sm"
                />
              </div>
              <div>
                <label htmlFor="pol-max" className="block font-label text-label-sm mb-1">
                  Max Penalty (optional)
                </label>
                <input
                  id="pol-max"
                  type="number"
                  step="0.5"
                  min="0"
                  value={maxPenalty}
                  onChange={(e) => setMaxPenalty(e.target.value)}
                  placeholder="No cap"
                  className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface font-mono text-mono-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="pol-scope" className="block font-label text-label-sm mb-1">
                  Applies To
                </label>
                <select
                  id="pol-scope"
                  value={appliesToType}
                  onChange={(e) => setAppliesToType(e.target.value)}
                  className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
                >
                  <option value="ORG">Organization (ORG)</option>
                  <option value="PROJECT">Project</option>
                  <option value="TEAM">Team</option>
                  <option value="PROGRAM">Program</option>
                </select>
              </div>
              {appliesToType !== 'ORG' && (
                <div>
                  <label htmlFor="pol-target-id" className="block font-label text-label-sm mb-1">
                    Target {appliesToType} UUID
                  </label>
                  <input
                    id="pol-target-id"
                    type="text"
                    value={appliesToId}
                    onChange={(e) => setAppliesToId(e.target.value)}
                    placeholder="UUID"
                    className="w-full h-9 px-3 rounded border border-border-strong bg-surface font-mono text-mono-sm"
                  />
                </div>
              )}
            </div>

            <div className="p-3 rounded border border-border bg-surface-subtle flex flex-col gap-1">
              <label className="inline-flex items-center gap-2 font-label text-label-md text-on-surface cursor-pointer">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="w-4 h-4 rounded-sm text-primary"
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
                className="h-9 px-3 rounded border border-border-strong bg-surface font-label text-label-md"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saveMutation.isPending}
                className="h-9 px-4 rounded bg-primary text-on-primary font-label text-label-md disabled:opacity-50"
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
