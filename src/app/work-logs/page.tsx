'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Download,
  Edit3,
  Lock,
  Play,
  Plus,
  RefreshCw,
  Square,
  Trash2,
  Unlock,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { AppShell } from '@/components/layout/AppShell';
import { StatusBadge, TASK_STATUS_LABELS, WorkLogApprovalBadge } from '@/components/ui/Badges';
import { QuickWorkLogModal } from '@/components/worklogs/QuickWorkLogModal';
import { ApiClientError } from '@/lib/api/client';
import { queryKeys } from '@/lib/api/queryKeys';
import { tasksApi } from '@/lib/api/tasks';
import { usersApi } from '@/lib/api/users';
import { type ApiWorkLog, type ApiWorkPeriod, worklogsApi } from '@/lib/api/worklogs';
import {
  canManageWorkPeriods,
  canReviewWorkLogs,
  hasPermission,
  hasScopedPermission,
  requiresWorkLogApproval,
} from '@/lib/auth/permissions';
import { useAuthSession } from '@/lib/auth/tokenStore';
import { useFeedbackStore } from '@/lib/feedback/feedbackStore';
import {
  addDaysToIso,
  formatCalendarDate,
  formatTimestampAddis,
  getTodayAddisIso,
  getWeekStartMondayIso,
} from '@/lib/utils/dates';

function sanitizeCsvCell(val: string): string {
  const neutralized = /^[=+\-@\t\r]/.test(val) ? `'${val}` : val;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

function formatDurationSeconds(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function WorkLogsPage() {
  const queryClient = useQueryClient();
  const authUser = useAuthSession((s) => s.user);
  const permissions = useAuthSession((s) => s.permissions);
  const pushToast = useFeedbackStore((s) => s.pushToast);

  const canCreateLog = hasPermission(permissions, 'work_logs', 'create');
  const canReview = canReviewWorkLogs(permissions);
  const canViewTeamLogs =
    canReview ||
    hasScopedPermission(permissions, 'work_logs', 'read', 'TEAM') ||
    hasScopedPermission(permissions, 'work_logs', 'read', 'DEPARTMENT') ||
    hasScopedPermission(permissions, 'work_logs', 'read', 'ORGANIZATION');
  const canManagePeriods = canManageWorkPeriods(permissions);
  const requiresApproval = requiresWorkLogApproval(permissions);

  const todayIso = getTodayAddisIso();
  const [weekStart, setWeekStart] = useState(() => getWeekStartMondayIso(todayIso));
  const weekDates = useMemo(
    () => Array.from({ length: 5 }, (_, idx) => addDaysToIso(weekStart, idx)),
    [weekStart]
  );
  const weekEnd = weekDates[4];

  const [scopeMode, setScopeMode] = useState<'MY' | 'TEAM'>('MY');
  const [scopeUserId, setScopeUserId] = useState('ALL');
  const [page, setPage] = useState(1);

  const [logModalOpen, setLogModalOpen] = useState(false);
  const [prefillDate, setPrefillDate] = useState<string | undefined>(undefined);
  const [prefillTaskId, setPrefillTaskId] = useState<string | undefined>(undefined);

  // Server-backed timer state
  const [timerTaskId, setTimerTaskId] = useState('');
  const [timerNote, setTimerNote] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Edit & Delete work log state
  const [editingLog, setEditingLog] = useState<ApiWorkLog | null>(null);
  const [editHours, setEditHours] = useState('1');
  const [editStatus, setEditStatus] = useState('IN_PROGRESS');
  const [editActivity, setEditActivity] = useState('');
  const [editBlockers, setEditBlockers] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [editConflict, setEditConflict] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ApiWorkLog | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteConflict, setDeleteConflict] = useState(false);

  // Work period modals
  const [reopenTarget, setReopenTarget] = useState<ApiWorkPeriod | null>(null);
  const [reopenReason, setReopenReason] = useState('');
  const [newPeriodOpen, setNewPeriodOpen] = useState(false);
  const [periodName, setPeriodName] = useState('');
  const [periodStart, setPeriodStart] = useState(weekStart);
  const [periodEnd, setPeriodEnd] = useState(weekEnd);

  const myTasksQuery = useQuery({
    queryKey: queryKeys.myTasks({ view: 'all', page: 1, pageSize: 100 }),
    queryFn: () => tasksApi.listMyTasks({ view: 'all', page: 1, pageSize: 100 }),
  });

  const usersQuery = useQuery({
    queryKey: queryKeys.users({ page: 1, pageSize: 100 }),
    queryFn: () => usersApi.list({ page: 1, pageSize: 100 }),
    enabled: canViewTeamLogs && scopeMode === 'TEAM',
  });

  const myLogsQuery = useQuery({
    queryKey: queryKeys.myWorkLogs({ from: weekStart, to: weekEnd, page, pageSize: 20 }),
    queryFn: () =>
      worklogsApi.listMine({
        from: weekStart,
        to: weekEnd,
        page,
        pageSize: 20,
      }),
    enabled: scopeMode === 'MY',
  });

  const teamLogsQuery = useQuery({
    queryKey: queryKeys.workLogs({
      userId: scopeUserId !== 'ALL' ? scopeUserId : undefined,
      from: weekStart,
      to: weekEnd,
      page,
      pageSize: 20,
    }),
    queryFn: () =>
      worklogsApi.list({
        userId: scopeUserId !== 'ALL' ? scopeUserId : undefined,
        from: weekStart,
        to: weekEnd,
        page,
        pageSize: 20,
      }),
    enabled: scopeMode === 'TEAM' && canViewTeamLogs,
  });

  const missingLogsQuery = useQuery({
    queryKey: queryKeys.missingLogs({ from: weekStart, to: weekEnd }),
    queryFn: () => worklogsApi.listMissing({ from: weekStart, to: weekEnd }),
  });

  const timeEntriesQuery = useQuery({
    queryKey: queryKeys.timeEntries({ page: 1, pageSize: 10 }),
    queryFn: () => worklogsApi.listTimeEntries({ page: 1, pageSize: 10 }),
  });

  const workPeriodsQuery = useQuery({
    queryKey: queryKeys.workPeriods({ page: 1, pageSize: 10 }),
    queryFn: () => worklogsApi.listWorkPeriods(1, 10),
  });

  const assignedTasks = useMemo(
    () => (myTasksQuery.data?.items ?? []).filter((t) => !t.archivedAt),
    [myTasksQuery.data]
  );

  useEffect(() => {
    if (!timerTaskId && assignedTasks[0]?.id) {
      setTimerTaskId(assignedTasks[0].id);
    }
  }, [assignedTasks, timerTaskId]);

  const timeEntries = useMemo(() => timeEntriesQuery.data?.items ?? [], [timeEntriesQuery.data]);
  const runningEntry = useMemo(
    () => timeEntries.find((e) => !e.endedAt && e.userId === authUser?.id) ?? timeEntries.find((e) => !e.endedAt),
    [timeEntries, authUser?.id]
  );

  useEffect(() => {
    if (!runningEntry) return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [runningEntry]);

  const activeLogsQuery = scopeMode === 'MY' ? myLogsQuery : teamLogsQuery;
  const visibleLogs = useMemo(() => activeLogsQuery.data?.items ?? [], [activeLogsQuery.data]);
  const totalLogs = activeLogsQuery.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalLogs / 20));

  const missingDays = missingLogsQuery.data?.days ?? [];
  const workPeriods = workPeriodsQuery.data?.items ?? [];
  const currentPeriod = workPeriods[0];

  const startTimerMutation = useMutation({
    mutationFn: () =>
      worklogsApi.startTimer({
        taskId: timerTaskId,
        note: timerNote.trim() || undefined,
      }),
    onSuccess: () => {
      setTimerNote('');
      queryClient.invalidateQueries({ queryKey: ['time-entries'] });
      pushToast({ kind: 'success', title: 'Timer started' });
    },
    onError: (err) => {
      pushToast({
        kind: 'error',
        title: err instanceof ApiClientError ? err.title : 'Could not start timer.',
      });
    },
  });

  const stopTimerMutation = useMutation({
    mutationFn: (entry: { id: string; version?: number }) =>
      worklogsApi.updateTimeEntry(entry.id, {
        stop: true,
        version: entry.version,
      }),
    onSuccess: (stopped) => {
      queryClient.invalidateQueries({ queryKey: ['time-entries'] });
      pushToast({
        kind: 'success',
        title: `Timer stopped (${stopped.durationMinutes ?? 0} min recorded)`,
      });
    },
    onError: (err) => {
      pushToast({
        kind: 'error',
        title: err instanceof ApiClientError ? err.title : 'Could not stop timer.',
      });
    },
  });

  const updateLogMutation = useMutation({
    mutationFn: () => {
      if (!editingLog?.id) throw new Error('No work log selected');
      return worklogsApi.update(editingLog.id, {
        hours: Number(editHours),
        status: editStatus,
        activity: editActivity.trim(),
        blockers: editBlockers.trim() || undefined,
        version: editingLog.version,
      });
    },
    onSuccess: () => {
      setEditingLog(null);
      setEditError(null);
      setEditConflict(false);
      queryClient.invalidateQueries({ queryKey: ['work-logs'] });
      queryClient.invalidateQueries({ queryKey: ['me', 'work-logs'] });
      queryClient.invalidateQueries({ queryKey: ['me', 'missing-logs'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboardMe });
      pushToast({ kind: 'success', title: 'Work log updated' });
    },
    onError: (err) => {
      if (err instanceof ApiClientError && err.status === 409) {
        setEditConflict(true);
        setEditError('This was changed by someone else. Reload?');
      } else {
        setEditError(err instanceof ApiClientError ? err.title : 'Could not update work log.');
      }
    },
  });

  const deleteLogMutation = useMutation({
    mutationFn: (log: ApiWorkLog) => {
      if (!log.id) throw new Error('No work log selected');
      return worklogsApi.delete(log.id, log.version ?? 1);
    },
    onSuccess: () => {
      setDeleteTarget(null);
      setDeleteError(null);
      setDeleteConflict(false);
      queryClient.invalidateQueries({ queryKey: ['work-logs'] });
      queryClient.invalidateQueries({ queryKey: ['me', 'work-logs'] });
      queryClient.invalidateQueries({ queryKey: ['me', 'missing-logs'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboardMe });
      pushToast({ kind: 'success', title: 'Work log deleted' });
    },
    onError: (err) => {
      if (err instanceof ApiClientError && err.status === 409) {
        setDeleteConflict(true);
        setDeleteError('This was changed by someone else. Reload?');
      } else {
        setDeleteError(err instanceof ApiClientError ? err.title : 'Could not delete work log.');
      }
    },
  });

  const createPeriodMutation = useMutation({
    mutationFn: () =>
      worklogsApi.createWorkPeriod({
        name: periodName.trim(),
        startDate: periodStart,
        endDate: periodEnd,
      }),
    onSuccess: () => {
      setNewPeriodOpen(false);
      setPeriodName('');
      queryClient.invalidateQueries({ queryKey: ['work-periods'] });
      pushToast({ kind: 'success', title: 'Work period created' });
    },
    onError: (err) => {
      pushToast({
        kind: 'error',
        title: err instanceof ApiClientError ? err.title : 'Could not create work period.',
      });
    },
  });

  const transitionPeriodMutation = useMutation({
    mutationFn: (payload: { period: ApiWorkPeriod; status: string; reopenReason?: string }) => {
      if (!payload.period.id) throw new Error('Missing period id');
      return worklogsApi.updateWorkPeriod(payload.period.id, {
        status: payload.status,
        reopenReason: payload.reopenReason,
        version: payload.period.version,
      });
    },
    onSuccess: () => {
      setReopenTarget(null);
      setReopenReason('');
      queryClient.invalidateQueries({ queryKey: ['work-periods'] });
      pushToast({ kind: 'success', title: 'Work period status updated' });
    },
    onError: (err) => {
      pushToast({
        kind: 'error',
        title: err instanceof ApiClientError ? err.title : 'Could not update work period.',
      });
    },
  });

  const elapsedSec = runningEntry?.startedAt
    ? Math.max(0, Math.floor((nowMs - new Date(runningEntry.startedAt).getTime()) / 1000))
    : 0;

  const openEditModal = (log: ApiWorkLog) => {
    setEditingLog(log);
    setEditHours(String(log.hours ?? 1));
    setEditStatus(log.status ?? 'IN_PROGRESS');
    setEditActivity(log.activity ?? '');
    setEditBlockers(log.blockers ?? '');
    setEditError(null);
    setEditConflict(false);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    setEditError(null);
    const hrs = Number(editHours);
    if (Number.isNaN(hrs) || hrs < 0.25 || hrs > 24 || Math.round(hrs * 4) !== hrs * 4) {
      setEditError('Hours must be between 0.25 and 24 in 0.25 increments.');
      return;
    }
    if (editActivity.trim().length < 20) {
      setEditError('Please enter at least 20 characters describing your work.');
      return;
    }
    if (updateLogMutation.isPending) return;
    updateLogMutation.mutate();
  };

  const exportCsv = () => {
    const rows = [
      ['Date', 'User', 'Task', 'Hours', 'Status', 'Approval', 'Reviewer Note', 'Activity', 'Blockers'].map(sanitizeCsvCell),
      ...visibleLogs.map((w) => [
        sanitizeCsvCell(w.logDate ?? ''),
        sanitizeCsvCell(w.userName ?? w.userId ?? ''),
        sanitizeCsvCell(w.taskKey ?? w.taskId ?? ''),
        sanitizeCsvCell(String(w.hours ?? 0)),
        sanitizeCsvCell(w.status ?? ''),
        sanitizeCsvCell(w.approvalStatus ?? 'APPROVED'),
        sanitizeCsvCell(w.reviewNote ?? ''),
        sanitizeCsvCell(w.activity ?? ''),
        sanitizeCsvCell(w.blockers ?? ''),
      ]),
    ];
    const blob = new Blob([rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wmp_work_logs_${weekStart}_${weekEnd}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const editingReadOnly = Boolean(
    editingLog && requiresApproval && (editingLog.approvalStatus ?? 'APPROVED').toUpperCase() === 'APPROVED'
  );

  return (
    <AppShell breadcrumb={['Work Logs']}>
      <div className="flex flex-wrap items-start justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Work Logs &amp; Time Tracking</h1>
          <p className="font-body text-body-sm text-text-secondary mt-0.5">
            Daily work logs (0.25h steps, 24h max/day, assignees only) · Current Period:{' '}
            <strong>{currentPeriod ? `${currentPeriod.name} (${currentPeriod.status})` : 'Open'}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canReview && (
            <Link
              href="/work-logs/review"
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-md text-on-surface"
            >
              <ClipboardCheck className="w-4 h-4 text-primary" /> Review Queue
            </Link>
          )}

          <button
            type="button"
            onClick={exportCsv}
            disabled={visibleLogs.length === 0}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-md disabled:opacity-50"
          >
            <Download className="w-4 h-4" /> Export CSV
          </button>

          {canCreateLog && (
            <button
              type="button"
              onClick={() => {
                setPrefillDate(undefined);
                setPrefillTaskId(undefined);
                setLogModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md"
            >
              <Plus className="w-4 h-4" /> Log work
            </button>
          )}
        </div>
      </div>

      {/* Missing Logs Alert */}
      {missingDays.length > 0 && (
        <div
          role="status"
          className="rounded-md border border-warning bg-warning-tint px-gutter-md py-3 flex flex-wrap items-center justify-between gap-3 text-on-warning-tint"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <span className="font-label text-label-md block">
                Missing daily work logs detected for {missingDays.length} working day(s):{' '}
                {missingDays.map((d) => formatCalendarDate(d.date)).join(', ')}
              </span>
              {missingDays[0]?.assignedTasks?.[0] && (
                <span className="font-body text-body-sm">
                  Assigned task due: {missingDays[0].assignedTasks[0].taskKey} — {missingDays[0].assignedTasks[0].taskTitle}
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setPrefillDate(missingDays[0]?.date);
              setPrefillTaskId(missingDays[0]?.assignedTasks?.[0]?.taskId);
              setLogModalOpen(true);
            }}
            className="h-8 px-3 rounded bg-surface border border-border-strong font-label text-label-sm text-on-surface hover:bg-surface-subtle"
          >
            Fill missing log
          </button>
        </div>
      )}

      {/* Server Timer Bar (/time-entries) */}
      <section className="bg-surface border border-border rounded-md p-gutter-md flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="inline-flex items-center gap-2 px-3 h-9 rounded border border-border-strong bg-surface-subtle">
            <Clock className="w-4 h-4 text-primary" />
            <span className="font-mono text-mono-sm tabular-nums text-on-surface">
              {formatDurationSeconds(elapsedSec)}
            </span>
          </div>

          {runningEntry ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-label text-label-md text-on-surface">
                Running on <strong className="font-mono text-primary">{runningEntry.taskKey ?? 'Task'}</strong>
                {runningEntry.note ? ` · ${runningEntry.note}` : ''}
              </span>
              <button
                type="button"
                disabled={stopTimerMutation.isPending}
                onClick={() =>
                  runningEntry.id &&
                  stopTimerMutation.mutate({ id: runningEntry.id, version: runningEntry.version })
                }
                className="h-9 px-3 rounded bg-danger text-on-danger font-label text-label-sm inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                <Square className="w-3.5 h-3.5" />
                {stopTimerMutation.isPending ? 'Stopping...' : 'Stop timer'}
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <select
                aria-label="Task for timer"
                value={timerTaskId}
                onChange={(e) => setTimerTaskId(e.target.value)}
                disabled={assignedTasks.length === 0}
                className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm max-w-xs"
              >
                {assignedTasks.length === 0 ? (
                  <option value="">No assigned tasks</option>
                ) : (
                  assignedTasks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.key} — {t.title}
                    </option>
                  ))
                )}
              </select>
              <input
                type="text"
                value={timerNote}
                onChange={(e) => setTimerNote(e.target.value)}
                placeholder="Optional timer note..."
                className="h-9 px-3 rounded border border-border-strong bg-surface text-body-sm min-w-[180px]"
              />
              <button
                type="button"
                disabled={!timerTaskId || startTimerMutation.isPending}
                onClick={() => startTimerMutation.mutate()}
                className="h-9 px-3.5 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-sm text-primary inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5" />
                {startTimerMutation.isPending ? 'Starting...' : 'Start timer'}
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Week Calendar Strip */}
      <section className="bg-surface border border-border rounded-md p-gutter-md">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-primary" />
            <h2 className="font-title text-title-sm text-on-surface">
              Weekly Coverage ({formatCalendarDate(weekStart)} – {formatCalendarDate(weekEnd)})
            </h2>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setWeekStart(addDaysToIso(weekStart, -7));
                setPage(1);
              }}
              className="h-8 px-2.5 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-sm inline-flex items-center gap-1"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Prev week
            </button>
            <button
              type="button"
              onClick={() => {
                setWeekStart(getWeekStartMondayIso(todayIso));
                setPage(1);
              }}
              className="h-8 px-2.5 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-sm"
            >
              This week
            </button>
            <button
              type="button"
              onClick={() => {
                setWeekStart(addDaysToIso(weekStart, 7));
                setPage(1);
              }}
              className="h-8 px-2.5 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-sm inline-flex items-center gap-1"
            >
              Next week <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          {weekDates.map((d) => {
            const dayLogs = visibleLogs.filter((w) => w.logDate?.slice(0, 10) === d);
            const approvedHrs = dayLogs
              .filter((w) => (w.approvalStatus ?? 'APPROVED').toUpperCase() === 'APPROVED')
              .reduce((sum, w) => sum + (w.hours ?? 0), 0);
            const pendingHrs = dayLogs
              .filter((w) => (w.approvalStatus ?? '').toUpperCase() === 'PENDING_REVIEW')
              .reduce((sum, w) => sum + (w.hours ?? 0), 0);
            const totalDayHrs = dayLogs.reduce((sum, w) => sum + (w.hours ?? 0), 0);
            const isMissing = missingDays.some((m) => m.date?.slice(0, 10) === d);
            return (
              <div key={d} className="p-3 rounded border border-border bg-background">
                <div className="font-mono text-label-sm text-text-secondary tabular-nums">
                  {formatCalendarDate(d)}
                </div>
                <div className="font-headline text-headline-md text-on-surface tabular-nums mt-1">
                  {approvedHrs}h{' '}
                  <span className="font-label text-label-sm text-text-secondary font-normal">approved</span>
                </div>
                {pendingHrs > 0 && (
                  <div className="font-label text-label-sm text-warning tabular-nums">
                    +{pendingHrs}h awaiting review
                  </div>
                )}
                <div
                  className={`font-label text-label-sm mt-0.5 ${
                    totalDayHrs > 0 ? 'text-success' : isMissing ? 'text-warning' : 'text-text-muted'
                  }`}
                >
                  {totalDayHrs > 0 ? `${dayLogs.length} log(s)` : isMissing ? 'Missing log' : 'No entries'}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Scope & Member Filters */}
      {canViewTeamLogs && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded border border-border bg-surface-subtle p-0.5">
            <button
              type="button"
              onClick={() => {
                setScopeMode('MY');
                setPage(1);
              }}
              className={`px-3 py-1 rounded-sm font-label text-label-md ${
                scopeMode === 'MY' ? 'bg-surface text-on-surface shadow-xs' : 'text-text-secondary'
              }`}
            >
              My Logs
            </button>
            <button
              type="button"
              onClick={() => {
                setScopeMode('TEAM');
                setPage(1);
              }}
              className={`px-3 py-1 rounded-sm font-label text-label-md ${
                scopeMode === 'TEAM' ? 'bg-surface text-on-surface shadow-xs' : 'text-text-secondary'
              }`}
            >
              Team / Scoped Logs
            </button>
          </div>

          {scopeMode === 'TEAM' && (
            <div className="flex items-center gap-2">
              <label htmlFor="wl-member-filter" className="font-label text-label-md text-text-secondary">
                Filter member:
              </label>
              <select
                id="wl-member-filter"
                value={scopeUserId}
                onChange={(e) => {
                  setScopeUserId(e.target.value);
                  setPage(1);
                }}
                className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
              >
                <option value="ALL">All accessible members</option>
                {(usersQuery.data?.items ?? []).map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName || u.email}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}

      {/* Logs Table */}
      {activeLogsQuery.isLoading ? (
        <LoadingState message="Loading work logs..." />
      ) : activeLogsQuery.isError ? (
        <EmptyState
          title="Could not load work logs"
          description={
            activeLogsQuery.error instanceof ApiClientError
              ? activeLogsQuery.error.title
              : 'An error occurred while fetching work logs.'
          }
          action={
            <button
              type="button"
              onClick={() => activeLogsQuery.refetch()}
              className="h-9 px-4 rounded bg-primary text-on-primary font-label text-label-md"
            >
              Try again
            </button>
          }
        />
      ) : visibleLogs.length === 0 ? (
        <EmptyState
          title="No work logs for this week"
          description="Record a daily work log on any task you are assigned to."
          action={
            canCreateLog ? (
              <button
                type="button"
                onClick={() => setLogModalOpen(true)}
                className="h-9 px-4 rounded bg-primary text-on-primary font-label text-label-md"
              >
                Log work
              </button>
            ) : undefined
          }
        />
      ) : (
        <section className="bg-surface border border-border rounded-md overflow-x-auto">
          <table className="w-full min-w-[760px] text-left border-collapse">
            <thead className="bg-surface-subtle border-b border-border">
              <tr>
                <th className="px-4 py-2.5 font-label text-label-sm text-text-secondary uppercase">Date</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Person</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Task</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Activity</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Hours</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Status</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Approval</th>
                <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-body-sm">
              {visibleLogs.map((w) => {
                const isOwnLog = !authUser?.id || w.userId === authUser.id;
                const approvalUpper = (w.approvalStatus ?? 'APPROVED').toUpperCase();
                const isApproved = approvalUpper === 'APPROVED';
                const isRejected = approvalUpper === 'REJECTED';
                const canModify = isOwnLog && (!requiresApproval || !isApproved);
                return (
                  <tr key={w.id} className="hover:bg-surface-subtle/50">
                    <td className="px-4 py-3 font-mono text-mono-sm tabular-nums whitespace-nowrap">
                      {formatCalendarDate(w.logDate)}
                    </td>
                    <td className="px-3 py-3 font-title text-title-sm text-on-surface whitespace-nowrap">
                      {w.userName || authUser?.fullName || 'Team Member'}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <Link
                        href={`/tasks/${w.taskId}`}
                        className="font-mono text-mono-sm text-primary hover:underline"
                      >
                        {w.taskKey || 'Task'}
                      </Link>
                    </td>
                    <td className="px-3 py-3 text-on-surface">
                      <p className="whitespace-pre-wrap">{w.activity}</p>
                      {w.blockers && (
                        <span className="inline-flex items-center gap-1 text-label-sm text-danger mt-0.5">
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                          Blocker: {w.blockers}
                        </span>
                      )}
                      {isRejected && w.reviewNote && (
                        <div className="mt-1.5 p-2 rounded border border-danger/40 bg-danger-tint/40 text-on-danger-tint text-label-sm">
                          <strong>Reviewer note:</strong> {w.reviewNote}
                          {w.reviewedAt ? ` · ${formatTimestampAddis(w.reviewedAt)}` : ''}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 font-mono text-mono-sm tabular-nums">{w.hours ?? 0}h</td>
                    <td className="px-3 py-3">
                      <StatusBadge
                        label={TASK_STATUS_LABELS[w.status ?? 'IN_PROGRESS'] ?? w.status}
                        category={w.status}
                      />
                    </td>
                    <td className="px-3 py-3">
                      <WorkLogApprovalBadge approvalStatus={w.approvalStatus} />
                    </td>
                    <td className="px-3 py-3 text-right">
                      {canModify ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(w)}
                            className="h-8 px-2.5 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-sm inline-flex items-center gap-1"
                          >
                            <Edit3 className="w-3.5 h-3.5" /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteTarget(w);
                              setDeleteError(null);
                              setDeleteConflict(false);
                            }}
                            aria-label={`Delete work log on ${formatCalendarDate(w.logDate)}`}
                            className="h-8 px-2 rounded border border-border-strong bg-surface hover:border-danger hover:text-danger font-label text-label-sm inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Delete
                          </button>
                        </div>
                      ) : isOwnLog && requiresApproval && isApproved ? (
                        <span className="inline-flex items-center gap-1 text-label-sm text-text-muted">
                          <Lock className="w-3 h-3" /> Read-only
                        </span>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {totalLogs > 20 && (
            <div className="px-4 py-3 border-t border-border flex items-center justify-between text-label-sm text-text-secondary">
              <span className="tabular-nums">
                Page {page} of {totalPages} ({totalLogs} total)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="h-8 px-2.5 rounded border border-border-strong bg-surface disabled:opacity-50"
                >
                  Prev
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="h-8 px-2.5 rounded border border-border-strong bg-surface disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Recent Time Entries */}
      {timeEntries.length > 0 && (
        <section className="bg-surface border border-border rounded-md overflow-hidden">
          <div className="px-4 py-3 border-b border-border">
            <h2 className="font-title text-title-sm text-on-surface">
              Recent Timer Entries ({timeEntries.length})
            </h2>
          </div>
          <div className="divide-y divide-border">
            {timeEntries.map((te) => (
              <div key={te.id} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-body-sm">
                <div className="flex items-center gap-2 min-w-0">
                  <Link href={`/tasks/${te.taskId}`} className="font-mono text-mono-sm text-primary hover:underline">
                    {te.taskKey || 'Task'}
                  </Link>
                  <span className="text-on-surface truncate">{te.note || 'Timed work session'}</span>
                </div>
                <div className="flex items-center gap-3 font-mono text-label-sm text-text-secondary tabular-nums">
                  <span>{formatTimestampAddis(te.startedAt)}</span>
                  <span>{te.endedAt ? `${te.durationMinutes ?? 0} min` : 'Running'}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Work Periods Management */}
      {(workPeriods.length > 0 || canManagePeriods) && (
        <section className="bg-surface border border-border rounded-md p-gutter-md flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-title text-title-sm text-on-surface">Work Periods</h2>
            {canManagePeriods && (
              <button
                type="button"
                onClick={() => setNewPeriodOpen(true)}
                className="h-8 px-3 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-sm inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> New period
              </button>
            )}
          </div>
          {workPeriods.length === 0 ? (
            <p className="text-body-sm text-text-secondary">No lockable work periods configured yet.</p>
          ) : (
            <div className="divide-y divide-border">
              {workPeriods.map((wp) => (
                <div key={wp.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-label text-label-md text-on-surface">{wp.name}</div>
                    <div className="font-mono text-label-sm text-text-secondary tabular-nums">
                      {formatCalendarDate(wp.startDate)} – {formatCalendarDate(wp.endDate)} · Status:{' '}
                      <strong>{wp.status}</strong>
                    </div>
                  </div>
                  {canManagePeriods && wp.id && (
                    <div className="flex items-center gap-2">
                      {wp.status !== 'FINALIZED' ? (
                        <button
                          type="button"
                          disabled={transitionPeriodMutation.isPending}
                          onClick={() =>
                            transitionPeriodMutation.mutate({ period: wp, status: 'FINALIZED' })
                          }
                          className="h-8 px-3 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-sm inline-flex items-center gap-1"
                        >
                          <Lock className="w-3.5 h-3.5" /> Finalize
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setReopenTarget(wp);
                            setReopenReason('');
                          }}
                          className="h-8 px-3 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-sm inline-flex items-center gap-1"
                        >
                          <Unlock className="w-3.5 h-3.5" /> Reopen
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <QuickWorkLogModal
        open={logModalOpen}
        onClose={() => setLogModalOpen(false)}
        defaultTaskId={prefillTaskId}
        defaultLogDate={prefillDate}
      />

      {/* Edit Work Log Modal */}
      {editingLog && (
        <div
          className="fixed inset-0 z-50 bg-on-background/30 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-lg bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-title text-title-md text-on-surface">
                Edit Work Log ({formatCalendarDate(editingLog.logDate)})
              </h3>
              <WorkLogApprovalBadge approvalStatus={editingLog.approvalStatus} />
            </div>

            {editingLog.approvalStatus?.toUpperCase() === 'REJECTED' && editingLog.reviewNote && (
              <div className="p-2.5 rounded border border-danger/40 bg-danger-tint/40 text-on-danger-tint font-body text-body-sm">
                <strong>Reviewer note:</strong> {editingLog.reviewNote}
              </div>
            )}

            {editingReadOnly && (
              <div className="p-2.5 rounded border border-border bg-surface-subtle text-text-secondary font-label text-label-sm">
                Approved work logs are read-only and cannot be edited.
              </div>
            )}

            {editError && (
              <div
                role="alert"
                className="p-3 rounded border border-danger bg-danger-tint text-on-danger-tint font-label text-label-sm flex flex-wrap items-center justify-between gap-2"
              >
                <span className="inline-flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  {editError}
                </span>
                {editConflict && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingLog(null);
                      activeLogsQuery.refetch();
                    }}
                    className="h-7 px-2.5 rounded bg-surface border border-border-strong text-on-surface inline-flex items-center gap-1"
                  >
                    <RefreshCw className="w-3 h-3" /> Reload
                  </button>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="edit-wl-hours" className="block font-label text-label-sm mb-1">
                  Hours (0.25 steps)
                </label>
                <input
                  id="edit-wl-hours"
                  type="number"
                  step="0.25"
                  min="0.25"
                  max="24"
                  disabled={editingReadOnly}
                  value={editHours}
                  onChange={(e) => setEditHours(e.target.value)}
                  className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface font-mono text-mono-sm disabled:bg-surface-subtle"
                />
              </div>
              <div>
                <label htmlFor="edit-wl-status" className="block font-label text-label-sm mb-1">
                  Status
                </label>
                <select
                  id="edit-wl-status"
                  disabled={editingReadOnly}
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value)}
                  className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm disabled:bg-surface-subtle"
                >
                  <option value="NOT_STARTED">Not Started</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="BLOCKED">Blocked</option>
                  <option value="DONE">Done</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="edit-wl-activity" className="block font-label text-label-sm mb-1">
                Activity (min 20 chars)
              </label>
              <textarea
                id="edit-wl-activity"
                rows={3}
                disabled={editingReadOnly}
                value={editActivity}
                onChange={(e) => setEditActivity(e.target.value)}
                className="w-full p-2.5 rounded border border-border-strong bg-surface text-body-sm disabled:bg-surface-subtle"
              />
            </div>

            <div>
              <label htmlFor="edit-wl-blockers" className="block font-label text-label-sm mb-1">
                Blockers (optional)
              </label>
              <input
                id="edit-wl-blockers"
                type="text"
                disabled={editingReadOnly}
                value={editBlockers}
                onChange={(e) => setEditBlockers(e.target.value)}
                className="w-full h-9 px-3 rounded border border-border-strong bg-surface text-body-sm disabled:bg-surface-subtle"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <button
                type="button"
                onClick={() => setEditingLog(null)}
                className="h-9 px-3 rounded border border-border-strong bg-surface font-label text-label-md"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={editingReadOnly || updateLogMutation.isPending}
                className="h-9 px-4 rounded bg-primary text-on-primary font-label text-label-md disabled:opacity-60"
              >
                {updateLogMutation.isPending ? 'Saving...' : 'Save changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Work Log Confirm Dialog */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-on-background/30 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-3">
            <h3 className="font-title text-title-md text-on-surface">Delete work log?</h3>
            <p className="font-body text-body-sm text-text-secondary">
              Delete your {deleteTarget.hours ?? 0}h work log on{' '}
              <strong>{deleteTarget.taskKey || 'task'}</strong> for{' '}
              <strong>{formatCalendarDate(deleteTarget.logDate)}</strong>?
            </p>
            {deleteError && (
              <div
                role="alert"
                className="p-2.5 rounded border border-danger bg-danger-tint text-on-danger-tint font-label text-label-sm flex flex-wrap items-center justify-between gap-2"
              >
                <span>{deleteError}</span>
                {deleteConflict && (
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteTarget(null);
                      activeLogsQuery.refetch();
                    }}
                    className="h-7 px-2.5 rounded bg-surface border border-border-strong text-on-surface inline-flex items-center gap-1"
                  >
                    <RefreshCw className="w-3 h-3" /> Reload
                  </button>
                )}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deleteLogMutation.isPending}
                onClick={() => setDeleteTarget(null)}
                className="h-9 px-3 rounded border border-border-strong bg-surface font-label text-label-md"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteLogMutation.isPending}
                onClick={() => deleteLogMutation.mutate(deleteTarget)}
                className="h-9 px-4 rounded bg-danger text-on-danger font-label text-label-md disabled:opacity-50"
              >
                {deleteLogMutation.isPending ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reopen Work Period Modal (requires written reason) */}
      {reopenTarget && (
        <div
          className="fixed inset-0 z-50 bg-on-background/30 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-3">
            <h3 className="font-title text-title-md text-on-surface">
              Reopen {reopenTarget.name}?
            </h3>
            <p className="font-body text-body-sm text-text-secondary">
              Reopening a finalized work period requires a written justification.
            </p>
            <textarea
              rows={3}
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
              placeholder="Write the reason for reopening this period..."
              className="w-full p-2.5 rounded border border-border-strong bg-surface text-body-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReopenTarget(null)}
                className="h-9 px-3 rounded border border-border-strong bg-surface font-label text-label-md"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={reopenReason.trim().length < 5 || transitionPeriodMutation.isPending}
                onClick={() =>
                  transitionPeriodMutation.mutate({
                    period: reopenTarget,
                    status: 'OPEN',
                    reopenReason: reopenReason.trim(),
                  })
                }
                className="h-9 px-3 rounded bg-primary text-on-primary font-label text-label-md disabled:opacity-50"
              >
                {transitionPeriodMutation.isPending ? 'Reopening...' : 'Confirm reopen'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Work Period Modal */}
      {newPeriodOpen && (
        <div
          className="fixed inset-0 z-50 bg-on-background/30 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!periodName.trim() || createPeriodMutation.isPending) return;
              createPeriodMutation.mutate();
            }}
            className="w-full max-w-md bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-3"
          >
            <h3 className="font-title text-title-md text-on-surface">Create Work Period</h3>
            <div>
              <label htmlFor="wp-name" className="block font-label text-label-sm mb-1">Name</label>
              <input
                id="wp-name"
                type="text"
                required
                value={periodName}
                onChange={(e) => setPeriodName(e.target.value)}
                placeholder="e.g., Dec 2026 Week 2"
                className="w-full h-9 px-3 rounded border border-border-strong bg-surface text-body-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="wp-start" className="block font-label text-label-sm mb-1">Start Date</label>
                <input
                  id="wp-start"
                  type="date"
                  required
                  value={periodStart}
                  onChange={(e) => setPeriodStart(e.target.value)}
                  className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
                />
              </div>
              <div>
                <label htmlFor="wp-end" className="block font-label text-label-sm mb-1">End Date</label>
                <input
                  id="wp-end"
                  type="date"
                  required
                  value={periodEnd}
                  onChange={(e) => setPeriodEnd(e.target.value)}
                  className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setNewPeriodOpen(false)}
                className="h-9 px-3 rounded border border-border-strong bg-surface font-label text-label-md"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!periodName.trim() || createPeriodMutation.isPending}
                className="h-9 px-4 rounded bg-primary text-on-primary font-label text-label-md disabled:opacity-50"
              >
                {createPeriodMutation.isPending ? 'Creating...' : 'Create'}
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
