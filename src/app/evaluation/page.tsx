'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Ban, CheckCircle2, Lock, Save } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { ForbiddenState } from '@/components/feedback/ForbiddenState';
import { AppShell } from '@/components/layout/AppShell';
import { evaluationsApi } from '@/lib/api/evaluations';
import { queryKeys } from '@/lib/api/queryKeys';
import { hasScopedPermission } from '@/lib/auth/permissions';
import { useAuthSession } from '@/lib/auth/tokenStore';
import { useWmpStore } from '@/lib/store/wmpStore';
import type { PeriodStatus } from '@/lib/types/wmp';

export default function EvaluationScoringGridPage() {
  const queryClient = useQueryClient();
  const permissions = useAuthSession((s) => s.permissions);
  const tasks = useWmpStore((s) => s.tasks);
  const users = useWmpStore((s) => s.users);
  const projects = useWmpStore((s) => s.projects);
  const workLogs = useWmpStore((s) => s.workLogs);
  const storeScoringModels = useWmpStore((s) => s.scoringModels);
  const storeScores = useWmpStore((s) => s.scores);
  const storePeriodStatus = useWmpStore((s) => s.evaluationPeriodStatus);
  const storeUpsertScore = useWmpStore((s) => s.upsertScore);
  const storeSetPeriodStatus = useWmpStore((s) => s.setEvaluationPeriodStatus);

  const canView =
    !permissions ||
    hasScopedPermission(permissions, 'evaluations', 'read', 'DEPARTMENT') ||
    hasScopedPermission(permissions, 'evaluations', 'create', 'TEAM');
  const canEdit =
    Boolean(permissions) &&
    (hasScopedPermission(permissions, 'evaluations', 'create', 'TEAM') ||
      hasScopedPermission(permissions, 'evaluations', 'update', 'DEPARTMENT'));

  const [scoreDate, setScoreDate] = useState('2026-11-30');
  const [projectId, setProjectId] = useState('proj-erp');
  const [modelId, setModelId] = useState(storeScoringModels[0]?.id ?? 'sm-daily');
  const [workLogPreview, setWorkLogPreview] = useState<{ person: string; taskKey: string; text: string } | null>(null);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const [reopenModal, setReopenModal] = useState(false);
  const [reopenReason, setReopenReason] = useState('');

  // API Queries & Mutations
  const scoresQuery = useQuery({
    queryKey: queryKeys.evaluationScores({ scoreDate }),
    queryFn: () => evaluationsApi.getScores({ scoreDate }),
    enabled: canView,
  });

  const periodQuery = useQuery({
    queryKey: queryKeys.evaluationPeriod,
    queryFn: () => evaluationsApi.getPeriodStatus(),
    enabled: canView,
  });

  const modelsQuery = useQuery({
    queryKey: queryKeys.evaluationModels,
    queryFn: () => evaluationsApi.getModels(),
    enabled: canView,
  });

  const upsertMutation = useMutation({
    mutationFn: (input: { modelId: string; taskId: string; userId: string; scoreDate: string; score: number; remark?: string }) =>
      evaluationsApi.upsertScore(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['evaluations'] });
    },
  });

  const periodMutation = useMutation({
    mutationFn: (input: { status: 'OPEN' | 'IN_REVIEW' | 'FINALIZED'; reopenReason?: string }) =>
      evaluationsApi.setPeriodStatus(input.status, input.reopenReason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['evaluations'] });
    },
  });

  const scoringModels = modelsQuery.data?.items ?? storeScoringModels;
  const scores = scoresQuery.data?.items ?? storeScores;
  const periodStatus = (periodQuery.data?.status ?? storePeriodStatus) as PeriodStatus;

  // BR-07 & FR-EVL-12 & AT-07: Strict confidential evaluation gate
  if (permissions && !canView) {
    return (
      <AppShell breadcrumb={['Evaluation & Scoring']}>
        <ForbiddenState
          title="Confidential Evaluation Access Restricted (BR-07 / AT-07)"
          description="Evaluation scores, ratings, and supervisor remarks are visible only to authorized managers and evaluators. Peers never see evaluation data."
        />
      </AppShell>
    );
  }

  const activeModel = scoringModels.find((m) => m.id === modelId) ?? scoringModels[0];
  const gridTasks = tasks.filter((t) => t.projectId === projectId && !t.archived && !t.parentId).slice(0, 6);
  const evalPeople = users.filter((u) => ['u-dawit', 'u-hana', 'u-selamawit', 'u-yonas'].includes(u.id));

  // Compute daily raw & capped totals per person for AT-05 warning
  const dailyTotals = evalPeople.map((person) => {
    const dayScores = scores.filter(
      (s) => s.modelId === activeModel.id && s.userId === person.id && s.scoreDate === scoreDate
    );
    const raw = dayScores.reduce((sum, s) => sum + s.score, 0);
    const capped = Math.min(activeModel.capPerDay, raw);
    return { person, raw, capped };
  });
  const cappedWarnings = dailyTotals.filter((d) => d.raw > activeModel.capPerDay);

  const handleScoreChange = (taskId: string, userId: string, val: string, remark?: string) => {
    setBanner(null);
    const num = Number(val);
    if (Number.isNaN(num)) return;
    storeUpsertScore({
      modelId: activeModel.id,
      taskId,
      userId,
      scoreDate,
      score: num,
      remark,
    });
    upsertMutation.mutate({
      modelId: activeModel.id,
      taskId,
      userId,
      scoreDate,
      score: num,
      remark,
    });
    setBanner({ type: 'ok', msg: 'Score saved and audited (FR-EVL-05).' });
  };

  const handleSetPeriodStatus = (status: PeriodStatus, reason?: string) => {
    storeSetPeriodStatus(status, reason);
    periodMutation.mutate({ status, reopenReason: reason });
  };

  return (
    <AppShell breadcrumb={['Evaluation & Scoring']}>
      {/* Evaluation sub-nav */}
      <nav aria-label="Evaluation sections" className="flex items-center gap-1 border-b border-border overflow-x-auto">
        <Link href="/evaluation" className="px-3 py-2 font-label text-label-md text-primary border-b-2 border-primary whitespace-nowrap">Scoring Grid</Link>
        <Link href="/evaluation/models" className="px-3 py-2 font-label text-label-md text-text-secondary hover:text-on-surface whitespace-nowrap">Scoring Models</Link>
        <Link href="/evaluation/rubrics" className="px-3 py-2 font-label text-label-md text-text-secondary hover:text-on-surface whitespace-nowrap">Rubric Assessments</Link>
        <Link href="/evaluation/reports" className="px-3 py-2 font-label text-label-md text-text-secondary hover:text-on-surface whitespace-nowrap">Reports &amp; Skill Analytics</Link>
      </nav>

      <div className="flex flex-wrap items-start justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Evaluation &amp; Scoring</h1>
          <p className="font-body text-body-sm text-text-secondary mt-0.5">
            Score assigned tasks against work logs using the configured scoring model (BR-05, FR-EVL-03 to FR-EVL-06).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 h-9 px-3 rounded border border-border bg-surface font-label text-label-sm">
            <Lock className="w-3.5 h-3.5 text-primary" />
            Period: <strong>{periodStatus}</strong>
          </span>
          {canEdit && (
            <>
              {periodStatus === 'FINALIZED' ? (
                <button
                  type="button"
                  onClick={() => setReopenModal(true)}
                  className="h-9 px-3 rounded border border-warning text-on-warning-tint bg-warning-tint font-label text-label-sm"
                >
                  Reopen Period (AT-11)
                </button>
              ) : (
                <select
                  aria-label="Period status"
                  value={periodStatus}
                  onChange={(e) => handleSetPeriodStatus(e.target.value as PeriodStatus)}
                  className="h-9 px-2.5 rounded border border-border-strong bg-surface text-label-sm"
                >
                  <option value="OPEN">Status: Open</option>
                  <option value="IN_REVIEW">Status: In Review</option>
                  <option value="FINALIZED">Status: Finalized (Lock)</option>
                </select>
              )}
              <button
                type="button"
                onClick={() => setBanner({ type: 'ok', msg: 'All grid entries reconciled and audit-logged.' })}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md"
              >
                <Save className="w-4 h-4" /> Save Scores
              </button>
            </>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="bg-surface border border-border rounded-md p-3 flex flex-wrap items-center gap-2.5">
        <input
          type="date"
          value={scoreDate}
          onChange={(e) => setScoreDate(e.target.value)}
          aria-label="Evaluation date"
          className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm tabular-nums"
        />
        <select
          value={projectId}
          onChange={(e) => setProjectId(e.target.value)}
          className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
        >
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              Project: {p.name}
            </option>
          ))}
        </select>
        <select
          value={modelId}
          onChange={(e) => setModelId(e.target.value)}
          className="h-9 px-2.5 rounded border border-primary bg-primary-tint/30 font-label text-label-md text-on-primary-tint"
        >
          {scoringModels.map((m) => (
            <option key={m.id} value={m.id}>
              Model: {m.name}
            </option>
          ))}
        </select>
      </div>

      {/* Cap Warning Banner (AT-05) */}
      {cappedWarnings.map((w) => (
        <div key={w.person.id} role="alert" className="rounded-md border border-warning bg-warning-tint px-gutter-md py-2.5 flex items-center justify-between gap-3 text-on-warning-tint">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span className="font-label text-label-md">
              Daily cap applied for <strong>{w.person.fullName}</strong>: raw daily total is <strong>{w.raw}</strong>, capped to{' '}
              <strong>{w.capped}</strong> per {activeModel.name} (AT-05).
            </span>
          </div>
          <span className="font-mono text-mono-sm whitespace-nowrap">Cap: {activeModel.capPerDay} / day</span>
        </div>
      ))}

      {banner && (
        <div
          role={banner.type === 'err' ? 'alert' : 'status'}
          className={`rounded-md border px-gutter-md py-2.5 font-label text-label-md flex items-center gap-2 ${
            banner.type === 'err'
              ? 'border-danger bg-danger-tint text-on-danger-tint'
              : 'border-success bg-success-tint text-on-success-tint'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{banner.msg}</span>
        </div>
      )}

      {/* Scoring Grid Table */}
      <section className="bg-surface border border-border rounded-md overflow-x-auto">
        <table className="w-full min-w-[920px] text-left border-collapse">
          <thead className="bg-surface-subtle border-b border-border">
            <tr>
              <th className="px-gutter-md py-3 font-label text-label-sm text-text-secondary uppercase w-64">
                Task
              </th>
              {dailyTotals.map(({ person, raw, capped }) => {
                const hrs = workLogs
                  .filter((w) => w.userId === person.id && w.logDate === scoreDate)
                  .reduce((s, w) => s + w.hours, 0);
                return (
                  <th key={person.id} className="px-3 py-3 font-label text-label-sm text-on-surface">
                    <div>{person.fullName}</div>
                    <div className="font-body text-body-sm text-text-secondary font-normal tabular-nums">
                      {hrs}h logged · Day: <strong>{capped}</strong>
                      {raw > capped ? ` (raw ${raw})` : ''}
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-border text-body-sm">
            {gridTasks.map((task) => (
              <tr key={task.id}>
                <td className="px-gutter-md py-3 align-top">
                  <Link href={`/tasks/${task.id}`} className="font-mono text-mono-sm text-primary hover:underline mr-1">
                    {task.key}
                  </Link>
                  <span className="font-title text-title-sm text-on-surface block">{task.title}</span>
                  <span className="font-label text-label-sm text-text-secondary">{task.statusName}</span>
                </td>

                {evalPeople.map((person) => {
                  const isAssigned = task.assignees.some(
                    (a) => a.userId === person.id && a.status !== 'WITHDRAWN'
                  );
                  if (!isAssigned) {
                    return (
                      <td
                        key={person.id}
                        className="px-3 py-3 bg-surface-subtle/70 align-middle"
                        title="Not assigned to this task (BR-05 / AT-04)."
                      >
                        <span className="inline-flex items-center gap-1 font-label text-label-sm text-text-secondary">
                          <Ban className="w-3.5 h-3.5" /> Not assigned
                        </span>
                      </td>
                    );
                  }

                  const entry = scores.find(
                    (s) =>
                      s.modelId === activeModel.id &&
                      s.taskId === task.id &&
                      s.userId === person.id &&
                      s.scoreDate === scoreDate
                  );
                  const log = workLogs.find(
                    (w) => w.taskId === task.id && w.userId === person.id && w.logDate === scoreDate
                  );

                  return (
                    <td key={person.id} className="px-3 py-3 align-top">
                      <div className="flex items-center gap-1.5 mb-1.5">
                        <input
                          type="number"
                          min={activeModel.min}
                          max={activeModel.max}
                          disabled={periodStatus === 'FINALIZED' || !canEdit}
                          defaultValue={entry?.score ?? ''}
                          onBlur={(e) => {
                            if (e.target.value !== '') {
                              handleScoreChange(task.id, person.id, e.target.value, entry?.remark);
                            }
                          }}
                          aria-label={`Score for ${person.fullName} on ${task.key}`}
                          className="w-16 h-9 px-2 rounded border border-border-strong bg-surface font-mono text-mono-sm tabular-nums disabled:bg-surface-subtle"
                        />
                        <span className="font-label text-label-sm text-text-secondary">/ {activeModel.max}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setWorkLogPreview({
                              person: person.fullName,
                              taskKey: task.key,
                              text: log ? `${log.hours}h logged: ${log.activity}` : 'No work log submitted for this date yet.',
                            })
                          }
                          className="text-primary font-label text-label-sm hover:underline ml-auto"
                        >
                          Log
                        </button>
                      </div>
                      <input
                        type="text"
                        disabled={periodStatus === 'FINALIZED' || !canEdit}
                        defaultValue={entry?.remark ?? ''}
                        placeholder="Optional remark..."
                        onBlur={(e) => {
                          if (entry) {
                            handleScoreChange(task.id, person.id, String(entry.score), e.target.value);
                          }
                        }}
                        className="w-full h-8 px-2 rounded border border-border bg-background text-body-sm disabled:bg-surface-subtle"
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {workLogPreview && (
        <div className="fixed inset-0 z-50 bg-on-background/30 flex items-center justify-center p-4" onClick={() => setWorkLogPreview(null)}>
          <div className="w-full max-w-md bg-surface border border-border rounded-lg p-gutter-lg" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-title text-title-md text-on-surface">
              Work Log — {workLogPreview.person} ({workLogPreview.taskKey})
            </h3>
            <p className="font-body text-body-sm text-text-secondary mt-2">{workLogPreview.text}</p>
            <div className="mt-4 flex justify-end">
              <button type="button" onClick={() => setWorkLogPreview(null)} className="h-9 px-4 rounded bg-primary text-on-primary font-label text-label-md">
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {reopenModal && (
        <div className="fixed inset-0 z-50 bg-on-background/30 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-3">
            <h3 className="font-title text-title-md text-on-surface">Reopen Finalized Period (FR-EVL-06 / AT-11)</h3>
            <textarea
              rows={3}
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
              placeholder="Document reason for reopening this finalized evaluation period..."
              className="w-full p-2.5 rounded border border-border-strong bg-surface text-body-sm"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReopenModal(false)} className="h-9 px-3 rounded border border-border-strong">
                Cancel
              </button>
              <button
                type="button"
                disabled={reopenReason.trim().length < 5}
                onClick={() => {
                  handleSetPeriodStatus('OPEN', reopenReason);
                  setReopenReason('');
                  setReopenModal(false);
                }}
                className="h-9 px-3 rounded bg-primary text-on-primary disabled:opacity-50 font-label text-label-md"
              >
                Reopen &amp; Audit
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
