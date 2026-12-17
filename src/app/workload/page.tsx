'use client';

import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Circle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { ForbiddenState } from '@/components/feedback/ForbiddenState';
import { AppShell } from '@/components/layout/AppShell';
import { AvatarCircle } from '@/components/ui/Badges';
import { ApiClientError } from '@/lib/api/client';
import { orgApi } from '@/lib/api/org';
import { queryKeys } from '@/lib/api/queryKeys';
import { getActiveAssignees, getUserInitials, tasksApi } from '@/lib/api/tasks';
import { usersApi } from '@/lib/api/users';
import { canViewTeamWorkload } from '@/lib/auth/permissions';
import { useAuthSession } from '@/lib/auth/tokenStore';

export default function TeamWorkloadPage() {
  const permissions = useAuthSession((s) => s.permissions);
  const canViewWorkload = canViewTeamWorkload(permissions);

  const [teamFilter, setTeamFilter] = useState('ALL');

  const usersQuery = useQuery({
    queryKey: queryKeys.users({ page: 1, pageSize: 100, status: 'ACTIVE' }),
    queryFn: () => usersApi.list({ page: 1, pageSize: 100, status: 'ACTIVE' }),
    enabled: canViewWorkload,
  });

  const teamsQuery = useQuery({
    queryKey: queryKeys.teams({ page: 1, pageSize: 100 }),
    queryFn: () => orgApi.listTeams({ page: 1, pageSize: 100 }),
    enabled: canViewWorkload,
  });

  const teams = useMemo(() => teamsQuery.data?.items ?? [], [teamsQuery.data]);
  const singleTeamId = teams.length === 1 ? teams[0]?.id ?? 'ALL' : null;
  const effectiveTeamFilter = singleTeamId ?? teamFilter;

  const teamMembersQuery = useQuery({
    queryKey: queryKeys.unitMembers('teams', effectiveTeamFilter),
    queryFn: () => orgApi.listUnitMembers('teams', effectiveTeamFilter),
    enabled: canViewWorkload && effectiveTeamFilter !== 'ALL',
  });

  const tasksQuery = useQuery({
    queryKey: queryKeys.tasks({ page: 1, pageSize: 100 }),
    queryFn: () => tasksApi.list({ page: 1, pageSize: 100 }),
    enabled: canViewWorkload,
  });

  const users = useMemo(() => usersQuery.data?.items ?? [], [usersQuery.data]);
  const tasks = useMemo(
    () => (tasksQuery.data?.items ?? []).filter((t) => !t.archivedAt && t.status !== 'DONE'),
    [tasksQuery.data]
  );

  const teamMemberIds = useMemo(() => {
    if (effectiveTeamFilter === 'ALL') return null;
    return new Set((teamMembersQuery.data?.items ?? []).map((m) => m.userId).filter(Boolean));
  }, [effectiveTeamFilter, teamMembersQuery.data]);

  const members = useMemo(() => {
    return users
      .filter((u) => {
        if (!u.id) return false;
        if (teamMemberIds && !teamMemberIds.has(u.id)) return false;
        return true;
      })
      .map((u) => {
        const assignedHours = tasks.reduce((sum, t) => {
          const isAssigned = getActiveAssignees(t).some((a) => a.userId === u.id);
          return isAssigned ? sum + (t.estimateHours ?? 0) : sum;
        }, 0);
        const capacity = 40;
        return {
          ...u,
          assignedHours: Number(assignedHours.toFixed(1)),
          capacity,
        };
      });
  }, [users, tasks, teamMemberIds]);

  const chartData = useMemo(
    () =>
      members.map((m) => ({
        name: (m.fullName || m.email || 'User').split(' ')[0],
        assigned: m.assignedHours,
        capacity: m.capacity,
      })),
    [members]
  );

  const isLoading =
    usersQuery.isLoading ||
    tasksQuery.isLoading ||
    (effectiveTeamFilter !== 'ALL' && teamMembersQuery.isLoading);

  if (permissions && !canViewWorkload) {
    return (
      <AppShell breadcrumb={['Team Workload']}>
        <ForbiddenState />
      </AppShell>
    );
  }

  return (
    <AppShell breadcrumb={['Team Workload']}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Team Workload</h1>
          <p className="font-body text-body-sm text-text-secondary mt-0.5">
            Active task estimate hours per member compared against weekly capacity.
          </p>
        </div>
        <select
          aria-label="Filter by team"
          value={effectiveTeamFilter}
          disabled={teams.length <= 1}
          onChange={(e) => setTeamFilter(e.target.value)}
          className="h-9 px-3 rounded border border-border-strong bg-surface text-body-sm disabled:opacity-80"
        >
          {teams.length > 1 && <option value="ALL">All teams</option>}
          {teams.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </div>

      {isLoading ? (
        <LoadingState message="Loading team workload..." />
      ) : usersQuery.isError ? (
        <EmptyState
          title="Could not load team workload"
          description={
            usersQuery.error instanceof ApiClientError
              ? usersQuery.error.title
              : 'An error occurred while loading team capacity.'
          }
        />
      ) : members.length === 0 ? (
        <EmptyState
          title="No members in this view"
          description="Select another team or add active users to inspect workload capacity."
        />
      ) : (
        <>
          <section className="bg-surface border border-border rounded-md p-gutter-md">
            <h2 className="font-title text-title-sm text-on-surface mb-3">
              Assigned Estimate Hours vs Weekly Capacity
            </h2>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7E9EE" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#606775' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#606775' }} />
                  <Tooltip />
                  <Bar dataKey="assigned" name="Assigned (h)" fill="#5146D8" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="capacity" name="Capacity (h)" fill="#E7E9EE" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="bg-surface border border-border rounded-md overflow-x-auto">
            <table className="w-full min-w-[680px] text-left border-collapse">
              <thead className="bg-surface-subtle border-b border-border">
                <tr>
                  <th className="px-4 py-2.5 font-label text-label-sm text-text-secondary uppercase">Member</th>
                  <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Title</th>
                  <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">
                    Assigned / Capacity
                  </th>
                  <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Utilization</th>
                  <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-body-sm">
                {members.map((m) => {
                  const pct = m.capacity > 0 ? Math.round((m.assignedHours / m.capacity) * 100) : 0;
                  const status =
                    pct > 100
                      ? { label: `Overloaded (${pct}%)`, cls: 'bg-danger-tint text-on-danger-tint', Icon: AlertTriangle }
                      : pct >= 75
                        ? { label: `Optimal (${pct}%)`, cls: 'bg-success-tint text-on-success-tint', Icon: CheckCircle2 }
                        : { label: `Available (${pct}%)`, cls: 'bg-surface-subtle text-text-secondary', Icon: Circle };
                  const StatusIcon = status.Icon;
                  return (
                    <tr key={m.id}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <AvatarCircle initials={getUserInitials(m.fullName)} size="sm" />
                          <span className="font-title text-title-sm text-on-surface">
                            {m.fullName || m.email}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-text-secondary">{m.jobTitle || 'Team Member'}</td>
                      <td className="px-3 py-3 font-mono text-mono-sm tabular-nums">
                        {m.assignedHours}h / {m.capacity}h
                      </td>
                      <td className="px-3 py-3 w-44">
                        <div className="w-full h-2 rounded-full bg-surface-subtle overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              pct > 100 ? 'bg-danger' : pct >= 75 ? 'bg-primary' : 'bg-success'
                            }`}
                            style={{ width: `${Math.min(100, pct)}%` }}
                          />
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-label text-label-sm ${status.cls}`}>
                          <StatusIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          {status.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        </>
      )}
    </AppShell>
  );
}
