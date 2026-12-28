'use client';

import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Clock3, XCircle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { aiApi, type AiProposal } from '@/lib/api/ai';
import { ApiClientError } from '@/lib/api/client';
import { queryKeys } from '@/lib/api/queryKeys';

type ProposalState = 'pending' | 'confirming' | 'rejecting' | 'confirmed' | 'rejected' | 'expired' | 'error';

function formatActionLabel(action: string): string {
  const cleaned = action.replace(/[_-]+/g, ' ').trim();
  if (!cleaned) return 'Proposed action';
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function formatFieldLabel(key: string): string {
  return key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim();
}

function formatPreviewValue(value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function formatRemaining(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function initialProposalState(status?: string): ProposalState {
  const upper = status?.toUpperCase();
  if (upper === 'CONFIRMED' || upper === 'EXECUTED' || upper === 'APPLIED') return 'confirmed';
  if (upper === 'REJECTED' || upper === 'CANCELLED') return 'rejected';
  if (upper === 'EXPIRED') return 'expired';
  return 'pending';
}

export function AiProposalCard({
  proposal,
  onAnnounce,
}: {
  proposal: AiProposal;
  onAnnounce?: (text: string) => void;
}) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<ProposalState>(() => initialProposalState(proposal.status));
  const [resultMessage, setResultMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Synchronous guard prevents rapid double-clicks from dispatching duplicate requests.
  const inFlightRef = useRef(false);

  const expiresAtMs = proposal.expiresAt ? new Date(proposal.expiresAt).getTime() : NaN;
  const hasExpiry = Number.isFinite(expiresAtMs);
  const remainingMs = hasExpiry ? expiresAtMs - nowMs : Infinity;
  const isExpired = hasExpiry && remainingMs <= 0;
  const isExpiringSoon = hasExpiry && !isExpired && remainingMs <= 2 * 60_000;

  useEffect(() => {
    if (!hasExpiry || state === 'confirmed' || state === 'rejected' || state === 'expired') {
      return;
    }
    if (Date.now() >= expiresAtMs) {
      setState('expired');
      return;
    }
    const timer = setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (current >= expiresAtMs) {
        setState((prev) =>
          prev === 'pending' || prev === 'error' ? 'expired' : prev
        );
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [expiresAtMs, hasExpiry, state]);

  const invalidateAffectedQueries = () => {
    void queryClient.invalidateQueries({ queryKey: ['tasks'] });
    void queryClient.invalidateQueries({ queryKey: ['me', 'tasks'] });
    void queryClient.invalidateQueries({ queryKey: ['work-logs'] });
    void queryClient.invalidateQueries({ queryKey: ['me', 'work-logs'] });
    void queryClient.invalidateQueries({ queryKey: ['projects'] });
    void queryClient.invalidateQueries({ queryKey: queryKeys.dashboardMe });
  };

  const handleConfirm = async () => {
    if (inFlightRef.current || state === 'confirmed' || state === 'rejected' || isExpired) {
      return;
    }
    inFlightRef.current = true;
    setState('confirming');
    setErrorMessage(null);

    try {
      const res = await aiApi.confirmProposal(proposal.proposalId);
      const msg = res?.entityKey ? `Action confirmed (${res.entityKey}).` : 'Action confirmed.';
      setState('confirmed');
      setResultMessage(msg);
      invalidateAffectedQueries();
      onAnnounce?.(msg);
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.status === 404) {
          const msg = 'This proposal has expired or does not belong to you.';
          setState('expired');
          setErrorMessage(msg);
          onAnnounce?.(msg);
          return;
        }
        if (err.status === 409 || err.status === 422) {
          const msg = err.title || 'Proposal could not be applied.';
          setState('error');
          setErrorMessage(msg);
          onAnnounce?.(msg);
          return;
        }
        setState('error');
        setErrorMessage(err.title || 'Could not confirm proposal.');
        onAnnounce?.(err.title || 'Could not confirm proposal.');
        inFlightRef.current = false;
        return;
      }
      setState('error');
      setErrorMessage('Could not confirm proposal. Please try again.');
      onAnnounce?.('Could not confirm proposal. Please try again.');
      inFlightRef.current = false;
    }
  };

  const handleReject = async () => {
    if (inFlightRef.current || state === 'confirmed' || state === 'rejected') {
      return;
    }
    inFlightRef.current = true;
    setState('rejecting');
    setErrorMessage(null);

    try {
      await aiApi.rejectProposal(proposal.proposalId);
      const msg = 'Proposal cancelled.';
      setState('rejected');
      setResultMessage(msg);
      onAnnounce?.(msg);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 404) {
        const msg = 'This proposal has expired or does not belong to you.';
        setState('expired');
        setErrorMessage(msg);
        onAnnounce?.(msg);
        return;
      }
      const msg =
        err instanceof ApiClientError ? err.title : 'Could not cancel proposal.';
      setState('error');
      setErrorMessage(msg);
      onAnnounce?.(msg);
      inFlightRef.current = false;
    }
  };

  const previewEntries =
    proposal.preview && typeof proposal.preview === 'object'
      ? Object.entries(proposal.preview)
      : [];

  const busy = state === 'confirming' || state === 'rejecting';
  const terminal = state === 'confirmed' || state === 'rejected' || state === 'expired';
  const canConfirm = !busy && !terminal && !isExpired;
  const canCancel = !busy && !terminal;

  return (
    <div
      data-testid={`ai-proposal-${proposal.proposalId}`}
      className="rounded-md border border-border-strong bg-surface-subtle p-2.5 space-y-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <span className="font-label text-[11px] uppercase tracking-wider text-text-secondary">
          {formatActionLabel(proposal.action)}
        </span>

        {hasExpiry && state !== 'confirmed' && state !== 'rejected' && (
          <span
            className={`inline-flex items-center gap-1 font-mono text-[11px] tabular-nums ${
              isExpired
                ? 'text-danger'
                : isExpiringSoon
                  ? 'text-warning'
                  : 'text-text-muted'
            }`}
          >
            <Clock3 className="w-3 h-3 shrink-0" aria-hidden="true" />
            {isExpired
              ? 'Expired'
              : isExpiringSoon
                ? `Expires soon (${formatRemaining(remainingMs)})`
                : `Expires in ${formatRemaining(remainingMs)}`}
          </span>
        )}
      </div>

      {previewEntries.length > 0 && (
        <dl className="space-y-1 font-body text-body-sm text-on-surface">
          {previewEntries.map(([key, value]) => (
            <div key={key} className="grid grid-cols-[minmax(0,110px)_1fr] gap-x-2">
              <dt className="font-label text-[11px] text-text-muted capitalize truncate">
                {formatFieldLabel(key)}
              </dt>
              <dd className="break-words whitespace-pre-wrap text-on-surface">
                {formatPreviewValue(value)}
              </dd>
            </div>
          ))}
        </dl>
      )}

      {state === 'confirmed' && (
        <div
          role="status"
          className="flex items-center gap-1.5 text-label-sm text-success font-label"
        >
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{resultMessage || 'Confirmed.'}</span>
        </div>
      )}

      {state === 'rejected' && (
        <div
          role="status"
          className="flex items-center gap-1.5 text-label-sm text-text-secondary font-label"
        >
          <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{resultMessage || 'Cancelled.'}</span>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-1.5 text-label-sm text-danger font-label"
        >
          <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      {!terminal && (
        <div className="flex items-center gap-2 pt-0.5">
          <button
            type="button"
            disabled={!canConfirm}
            onClick={() => void handleConfirm()}
            className="h-8 px-3 rounded bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-50 font-label text-label-sm"
          >
            {state === 'confirming' ? 'Confirming...' : 'Confirm'}
          </button>
          <button
            type="button"
            disabled={!canCancel}
            onClick={() => void handleReject()}
            className="h-8 px-3 rounded border border-border-strong bg-surface text-on-surface hover:bg-surface-subtle disabled:opacity-50 font-label text-label-sm"
          >
            {state === 'rejecting' ? 'Cancelling...' : 'Cancel'}
          </button>
        </div>
      )}
    </div>
  );
}
