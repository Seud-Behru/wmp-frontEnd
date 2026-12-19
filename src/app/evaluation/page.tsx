'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Ban, CheckCircle2, Lock } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { ForbiddenState } from '@/components/feedback/ForbiddenState';
import { AppShell } from '@/components/layout/AppShell';
import { evaluationsApi } from '@/lib/api/evaluations';
import { orgApi } from '@/lib/api/org';
import { projectsApi } from '@/lib/api/projects';
import { queryKeys } from '@/lib/api/queryKeys';
import { tasksApi } from '@/lib/api/tasks';
import { worklogsApi } from '@/lib/api/worklogs';
import { hasScopedPermission } from '@/lib/auth/permissions';
import { useAuthSession } from '@/lib/auth/tokenStore';
import type { PeriodStatus } from '@/lib/types/wmp';
import { getTodayAddisIso } from '@/lib/utils/dates';

type EvaluationScope = 'PROJECT' | 'TEAM' | 'INDIVIDUAL';

export default function EvaluationScoringGridPage() {
  const queryClient = useQueryClient();
  const permissions = useAuthSession((s) => s.permissions);
  const canView =
    !permissions ||
    hasScopedPermission(permissions, 'evaluations', 'read', 'DEPARTMENT') ||
    hasScopedPermission(permissions, 'evaluations', 'create', 'TEAM');
  const canEdit =
    Boolean(permissions) &&
    (hasScopedPermission(permissions, 'evaluations', 'create', 'TEAM') ||
      hasScopedPermission(permissions, 'evaluations', 'update', 'DEPARTMENT'));

  const [scoreDate, setScoreDate] = useState(getTodayAddisIso());
  const [projectId, setProjectId] = useState('');
  const [modelId, setModelId] = useState('');
  const [scope, setScope] = useState<EvaluationScope>('PROJECT');
  const [teamId, setTeamId] = useState('');
  const [userId, setUserId] = useState('');
  const [workLogPreview, setWorkLogPreview] = useState<{ person: string; taskKey: string; text: string } | null>(null);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const [reopenModal, setReopenModal] = useState(false);
  const [reopenReason, setReopenReason] = useState('');

  const projectsQuery = useQuery({
    queryKey: queryKeys.projects({ page: 1, pageSize: 100 }),
    queryFn: () => projectsApi.list({ page: 1, pageSize: 100 }),
    enabled: canView,
  });
  const projects = (projectsQuery.data?.items ?? []).filter(
    (project): project is typeof project & { id: string } => Boolean(project.id)
  );
  const activeProject = projects.find((project) => project.id === projectId);

  useEffect(() => {
    if (!projects.some((project) => project.id === projectId)) {
      setProjectId(projects[0]?.id ?? '');
    }
  }, [projects, projectId]);

  useEffect(() => {
    setScope('PROJECT');
    setTeamId('');
    setUserId('');
  }, [projectId]);

  const tasksQuery = useQuery({
    queryKey: queryKeys.tasks({ projectId, page: 1, pageSize: 200 }),
    queryFn: () => tasksApi.list({ projectId, page: 1, pageSize: 200 }),
    enabled: canView && Boolean(projectId),
  });
  const projectMembersQuery = useQuery({
    queryKey: queryKeys.projectMembers(projectId),
    queryFn: () => projectsApi.listMembers(projectId),
    enabled: canView && Boolean(projectId),
  });
  const teamsQuery = useQuery({
    queryKey: queryKeys.teams({
      departmentId: activeProject?.departmentId,
      page: 1,
      pageSize: 100,
    }),
    queryFn: () =>
      orgApi.listTeams({
        departmentId: activeProject?.departmentId,
        page: 1,
        pageSize: 100,
      }),
    enabled: canView && Boolean(projectId),
  });
  const teams = (teamsQuery.data?.items ?? []).filter(
    (team): team is typeof team & { id: string } =>
      Boolean(
        team.id &&
          (activeProject?.teamId
            ? team.id === activeProject.teamId
            : activeProject?.departmentId && team.departmentId === activeProject.departmentId)
      )
  );

  useEffect(() => {
    if (!teams.some((team) => team.id === teamId)) {
      setTeamId(teams[0]?.id ?? '');
    }
  }, [teams, teamId]);

  const teamMembersQuery = useQuery({
    queryKey: queryKeys.unitMembers('teams', teamId),
    queryFn: () => orgApi.listUnitMembers('teams', teamId),
    enabled: canView && scope === 'TEAM' && Boolean(teamId),
  });
  const tasks = tasksQuery.data?.items ?? [];
  const projectPeople = useMemo(() => {
    const peopleById = new Map<string, { id: string; fullName: string }>();

    for (const member of projectMembersQuery.data?.items ?? []) {
      if (member.userId) {
        peopleById.set(member.userId, {
          id: member.userId,
          fullName: member.fullName ?? member.email ?? member.userId,
        });
      }
    }
    for (const task of tasks) {
      for (const assignee of task.assignees ?? []) {
        if (assignee.userId && !peopleById.has(assignee.userId)) {
          peopleById.set(assignee.userId, {
            id: assignee.userId,
            fullName: assignee.fullName ?? assignee.email ?? assignee.userId,
          });
        }
      }
    }

    return [...peopleById.values()].sort((a, b) => a.fullName.localeCompare(b.fullName));
  }, [projectMembersQuery.data, tasks]);
  const teamMemberIds = new Set((teamMembersQuery.data?.items ?? []).map((member) => member.userId).filter(Boolean));
  const scopePeople =
    scope === 'TEAM' ? projectPeople.filter((person) => teamMemberIds.has(person.id)) : projectPeople;
  const evalPeople =
    scope === 'INDIVIDUAL' ? scopePeople.filter((person) => person.id === userId) : scopePeople;

  useEffect(() => {
    if (scopePeople.length && !scopePeople.some((person) => person.id === userId)) {
      setUserId(scopePeople[0].id);
    }
  }, [scopePeople, userId]);

  const scoresQuery = useQuery({
    queryKey: queryKeys.evaluationScores({ projectId, scoreDate }),
    queryFn: () => evaluationsApi.getScores({ projectId, scoreDate }),
    enabled: canView && Boolean(projectId),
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
  const workLogsQuery = useQuery({
    queryKey: queryKeys.workLogs({ from: scoreDate, to: scoreDate, page: 1, pageSize: 200 }),
    queryFn: () => worklogsApi.list({ from: scoreDate, to: scoreDate, page: 1, pageSize: 200 }),
    enabled: canView && Boolean(projectId),
  });

  const scoringModels = modelsQuery.data?.items ?? [];
  const scores = scoresQuery.data?.items ?? [];
  const workLogs = workLogsQuery.data?.items ?? [];
  const periodStatus = (periodQuery.data?.status ?? 'OPEN') as PeriodStatus;
  const activeModel = scoringModels.find((model) => model.id === modelId) ?? scoringModels[0];

  useEffect(() => {
    if (scoringModels.length && !scoringModels.some((model) => model.id === modelId)) {
      setModelId(scoringModels[0].id);
    }
  }, [scoringModels, modelId]);

  const upsertMutation = useMutation({
    mutationFn: (input: { modelId: string; taskId: string; userId: string; scoreDate: string; score: number; remark?: string }) =>
      evaluationsApi.upsertScore(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['evaluations'] });
      setBanner({ type: 'ok', msg: 'Score saved and audited.' });
    },
    onError: (error) => {
      setBanner({
        type: 'err',
        msg: error instanceof Error ? `Could not save score: ${error.message}` : 'Could not save score.',
      });
    },
  });

  const periodMutation = useMutation({
    mutationFn: (input: { status: 'OPEN' | 'IN_REVIEW' | 'FINALIZED'; reopenReason?: string }) =>
      evaluationsApi.setPeriodStatus(input.status, input.reopenReason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['evaluations'] });
    },
    onError: (error) => {
      setBanner({
        type: 'err',
        msg: error instanceof Error ? `Could not update evaluation period: ${error.message}` : 'Could not update evaluation period.',
      });
    },
  });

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

  const queryError =
    projectsQuery.error ??
    modelsQuery.error ??
    periodQuery.error ??
    tasksQuery.error ??
    projectMembersQuery.error ??
    teamsQuery.error ??
    teamMembersQuery.error ??
    scoresQuery.error ??
    workLogsQuery.error;
  const isLoading =
    projectsQuery.isLoading ||
    modelsQuery.isLoading ||
    periodQuery.isLoading ||
    (Boolean(projectId) &&
      (tasksQuery.isLoading ||
        projectMembersQuery.isLoading ||
        scoresQuery.isLoading ||
        workLogsQuery.isLoading ||
        (scope === 'TEAM' && Boolean(teamId) && teamMembersQuery.isLoading)));

  if (queryError) {
    return (
      <AppShell breadcrumb={['Evaluation & Scoring']}>
        <div role="alert" className="rounded-md border border-danger bg-danger-tint p-4 text-on-danger-tint">
          Could not load Evaluation data from the backend:{' '}
          {queryError instanceof Error ? queryError.message : 'Request failed.'}
        </div>
      </AppShell>
    );
  }
  if (isLoading || (!projectId && projects.length > 0)) {
    return (
      <AppShell breadcrumb={['Evaluation & Scoring']}>
        <p role="status" className="p-4 text-text-secondary">Loading Evaluation data from the backend…</p>
      </AppShell>
    );
  }
  if (projects.length === 0) {
    return (
      <AppShell breadcrumb={['Evaluation & Scoring']}>
        <p className="rounded-md border border-border bg-surface p-4 text-text-secondary">
          No projects are assigned to your account.
        </p>
      </AppShell>
    );
  }
  if (!activeModel) {
    return (
      <AppShell breadcrumb={['Evaluation & Scoring']}>
        <p className="rounded-md border border-border bg-surface p-4 text-text-secondary">
          No scoring models are available from the backend.
        </p>
      </AppShell>
    );
  }

  const gridTasks = tasks.filter(
    (task): task is typeof task & { id: string } =>
      Boolean(task.id && task.projectId === projectId && !task.archivedAt && !task.parentId)
  ).slice(0, 100);
  const dailyTotals = evalPeople.map((person) => {
    const dayScores = scores.filter(
      (score) =>
        score.modelId === activeModel.id &&
        score.userId === person.id &&
        score.scoreDate === scoreDate
    );
    const raw = dayScores.reduce((sum, score) => sum + score.score, 0);
    const capped = Math.min(activeModel.capPerDay, raw);
    return { person, raw, capped };
  });
  const cappedWarnings = dailyTotals.filter((total) => total.raw > activeModel.capPerDay);

  const handleScoreChange = (taskId: string, personId: string, value: string, remark?: string) => {
    setBanner(null);
    const score = Number(value);
    if (!Number.isFinite(score) || score < activeModel.min || score > activeModel.max) {
      setBanner({
        type: 'err',
        msg: `Enter a score between ${activeModel.min} and ${activeModel.max}.`,
      });
      return;
    }
    upsertMutation.mutate({
      modelId: activeModel.id,
      taskId,
      userId: personId,
      scoreDate,
      score,
      remark,
    });
  };

  const handleSetPeriodStatus = (status: PeriodStatus, reason?: string) => {
    periodMutation.mutate({ status, reopenReason: reason });
  };

  return (
    <AppShell breadcrumb={['Evaluation & Scoring']}>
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
                  onChange={(event) => handleSetPeriodStatus(event.target.value as PeriodStatus)}
                  className="h-9 px-2.5 rounded border border-border-strong bg-surface text-label-sm"
                >
                  <option value="OPEN">Status: Open</option>
                  <option value="IN_REVIEW">Status: In Review</option>
                  <option value="FINALIZED">Status: Finalized (Lock)</option>
                </select>
              )}
            </>
          )}
          {upsertMutation.isPending && <span role="status" className="text-label-sm text-text-secondary">Saving score…</span>}
        </div>
      </div>

      <div className="bg-surface border border-border rounded-md p-3 flex flex-wrap items-center gap-2.5">
        <input
          type="date"
          value={scoreDate}
          onChange={(event) => setScoreDate(event.target.value)}
          aria-label="Evaluation date"
          className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm tabular-nums"
        />
        <select
          aria-label="Evaluation project"
          value={projectId}
          onChange={(event) => setProjectId(event.target.value)}
          className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
        >
          {projects.map((project) => (
            <option key={project.id} value={project.id}>Project: {project.name ?? project.id}</option>
          ))}
        </select>
        <select
          aria-label="Evaluation scope"
          value={scope}
          onChange={(event) => setScope(event.target.value as EvaluationScope)}
          className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
        >
          <option value="PROJECT">All project members</option>
          <option value="TEAM">Team</option>
          <option value="INDIVIDUAL">Individual</option>
        </select>
        {scope === 'TEAM' && (
          <select
            aria-label="Evaluation team"
            value={teamId}
            onChange={(event) => setTeamId(event.target.value)}
            disabled={teams.length === 0}
            className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm disabled:opacity-60"
          >
            {teams.length === 0 && <option value="">No project team available</option>}
            {teams.map((team) => <option key={team.id} value={team.id}>{team.name ?? team.id}</option>)}
          </select>
        )}
        {scope === 'INDIVIDUAL' && (
          <select
            aria-label="Evaluation individual"
            value={userId}
            onChange={(event) => setUserId(event.target.value)}
            disabled={projectPeople.length === 0}
            className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm disabled:opacity-60"
          >
            {projectPeople.length === 0 && <option value="">No project members available</option>}
            {projectPeople.map((person) => <option key={person.id} value={person.id}>{person.fullName}</option>)}
          </select>
        )}
        <select
          aria-label="Scoring model"
          value={activeModel.id}
          onChange={(event) => setModelId(event.target.value)}
          className="h-9 px-2.5 rounded border border-primary bg-primary-tint/30 font-label text-label-md text-on-primary-tint"
        >
          {scoringModels.map((model) => <option key={model.id} value={model.id}>Model: {model.name}</option>)}
        </select>
      </div>

      {cappedWarnings.map(({ person, raw, capped }) => (
        <div key={person.id} role="alert" className="rounded-md border border-warning bg-warning-tint px-gutter-md py-2.5 flex items-center justify-between gap-3 text-on-warning-tint">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span className="font-label text-label-md">
              Daily cap applied for <strong>{person.fullName}</strong>: raw daily total is <strong>{raw}</strong>, capped to{' '}
              <strong>{capped}</strong> per {activeModel.name} (AT-05).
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
          {banner.type === 'err' ? <AlertTriangle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
          <span>{banner.msg}</span>
        </div>
      )}

      {scope === 'TEAM' && teamId && teamMembersQuery.isLoading ? (
        <p role="status" className="text-text-secondary">Loading team members…</p>
      ) : evalPeople.length === 0 ? (
        <p className="rounded-md border border-border bg-surface p-4 text-text-secondary">
          {scope === 'TEAM'
            ? 'No members of this team are assigned to the selected project.'
            : 'No project members or task assignees are available to evaluate.'}
        </p>
      ) : (
        <section className="bg-surface border border-border rounded-md overflow-x-auto">
          <table className="w-full min-w-[920px] text-left border-collapse">
            <thead className="bg-surface-subtle border-b border-border">
              <tr>
                <th className="px-gutter-md py-3 font-label text-label-sm text-text-secondary uppercase w-64">Task</th>
                {dailyTotals.map(({ person, raw, capped }) => {
                  const hours = workLogs
                    .filter((workLog) => workLog.userId === person.id && workLog.logDate === scoreDate)
                    .reduce((sum, workLog) => sum + (workLog.hours ?? 0), 0);
                  return (
                    <th key={person.id} className="px-3 py-3 font-label text-label-sm text-on-surface">
                      <div>{person.fullName}</div>
                      <div className="font-body text-body-sm text-text-secondary font-normal tabular-nums">
                        {hours}h logged · Day: <strong>{capped}</strong>
                        {raw > capped ? ` (raw ${raw})` : ''}
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-body-sm">
              {gridTasks.map((task) => {
                const taskKey = task.key ?? task.id;
                return (
                  <tr key={task.id}>
                    <td className="px-gutter-md py-3 align-top">
                      <Link href={`/tasks/${task.id}`} className="font-mono text-mono-sm text-primary hover:underline mr-1">
                        {taskKey}
                      </Link>
                      <span className="font-title text-title-sm text-on-surface block">{task.title}</span>
                      <span className="font-label text-label-sm text-text-secondary">{task.status}</span>
                    </td>
                    {evalPeople.map((person) => {
                      const isAssigned = (task.assignees ?? []).some(
                        (assignee) => assignee.userId === person.id && assignee.status !== 'WITHDRAWN'
                      );
                      if (!isAssigned) {
                        return (
                          <td key={person.id} className="px-3 py-3 bg-surface-subtle/70 align-middle" title="Not assigned to this task (BR-05 / AT-04).">
                            <span className="inline-flex items-center gap-1 font-label text-label-sm text-text-secondary">
                              <Ban className="w-3.5 h-3.5" /> Not assigned
                            </span>
                          </td>
                        );
                      }

                      const entry = scores.find(
                        (score) =>
                          score.modelId === activeModel.id &&
                          score.taskId === task.id &&
                          score.userId === person.id &&
                          score.scoreDate === scoreDate
                      );
                      const log = workLogs.find(
                        (workLog) => workLog.taskId === task.id && workLog.userId === person.id && workLog.logDate === scoreDate
                      );

                      return (
                        <td key={person.id} className="px-3 py-3 align-top">
                          <div className="flex items-center gap-1.5 mb-1.5">
                            <input
                              key={`${entry?.id ?? 'new'}-${entry?.updatedAt ?? entry?.score ?? 'empty'}`}
                              type="number"
                              min={activeModel.min}
                              max={activeModel.max}
                              disabled={periodStatus === 'FINALIZED' || !canEdit}
                              defaultValue={entry?.score ?? ''}
                              onBlur={(event) => {
                                if (event.target.value !== '') {
                                  handleScoreChange(task.id, person.id, event.target.value, entry?.remark);
                                }
                              }}
                              aria-label={`Score for ${person.fullName} on ${taskKey}`}
                              className="w-16 h-9 px-2 rounded border border-border-strong bg-surface font-mono text-mono-sm tabular-nums disabled:bg-surface-subtle"
                            />
                            <span className="font-label text-label-sm text-text-secondary">/ {activeModel.max}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setWorkLogPreview({
                                  person: person.fullName,
                                  taskKey,
                                  text: log ? `${log.hours ?? 0}h logged: ${log.activity ?? ''}` : 'No work log submitted for this date yet.',
                                })
                              }
                              className="text-primary font-label text-label-sm hover:underline ml-auto"
                            >
                              Log
                            </button>
                          </div>
                          <input
                            key={`${entry?.id ?? 'new'}-remark-${entry?.updatedAt ?? entry?.remark ?? 'empty'}`}
                            type="text"
                            disabled={periodStatus === 'FINALIZED' || !canEdit}
                            defaultValue={entry?.remark ?? ''}
                            placeholder="Optional remark..."
                            onBlur={(event) => {
                              if (entry) {
                                handleScoreChange(task.id, person.id, String(entry.score), event.target.value);
                              }
                            }}
                            aria-label={`Remark for ${person.fullName} on ${taskKey}`}
                            className="w-full h-8 px-2 rounded border border-border bg-background text-body-sm disabled:bg-surface-subtle"
                          />
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
          {gridTasks.length === 0 && (
            <p className="p-4 text-text-secondary">No active tasks are available for this project.</p>
          )}
        </section>
      )}

      {workLogPreview && (
        <div className="fixed inset-0 z-50 bg-on-background/30 flex items-center justify-center p-4" onClick={() => setWorkLogPreview(null)}>
          <div className="w-full max-w-md bg-surface border border-border rounded-lg p-gutter-lg" onClick={(event) => event.stopPropagation()}>
            <h3 className="font-title text-title-md text-on-surface">Work Log — {workLogPreview.person} ({workLogPreview.taskKey})</h3>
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
              onChange={(event) => setReopenReason(event.target.value)}
              placeholder="Document reason for reopening this finalized evaluation period..."
              className="w-full p-2.5 rounded border border-border-strong bg-surface text-body-sm"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReopenModal(false)} className="h-9 px-3 rounded border border-border-strong">
                Cancel
              </button>
              <button
                type="button"
                disabled={reopenReason.trim().length < 5 || periodMutation.isPending}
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
