'use client';

import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AppShell } from '@/components/layout/AppShell';
import { AvatarCircle } from '@/components/ui/Badges';
import { useWmpStore } from '@/lib/store/wmpStore';

export default function TeamWorkloadPage() {
  const users = useWmpStore((s) => s.users);
  const teams = useWmpStore((s) => s.teams);
  const [teamFilter, setTeamFilter] = useState('ALL');

  const members = users.filter(
    (u) =>
      u.status === 'ACTIVE' &&
      u.role !== 'GUEST' &&
      u.role !== 'VIEWER' &&
      (teamFilter === 'ALL' || u.teamIds.includes(teamFilter))
  );

  const chartData = members.map((m) => ({
    name: m.fullName.split(' ')[0],
    assigned: m.assignedHoursThisWeek,
    capacity: m.weeklyCapacityHours,
  }));

  return (
    <AppShell breadcrumb={['Team Workload']}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Team Workload</h1>
          <p className="font-body text-body-sm text-text-secondary mt-0.5">
            Assigned effort per person per week against capacity (FR-VEW-07).
          </p>
        </div>
        <select
          value={teamFilter}
          onChange={(e) => setTeamFilter(e.target.value)}
          className="h-9 px-3 rounded border border-border-strong bg-surface text-body-sm"
        >
          <option value="ALL">All teams</option>
          {teams.map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </select>
      </div>

      <section className="bg-surface border border-border rounded-md p-gutter-md">
        <h2 className="font-title text-title-sm text-on-surface mb-3">Assigned Hours vs Weekly Capacity</h2>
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
              <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Role</th>
              <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Assigned / Capacity</th>
              <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Utilization</th>
              <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border text-body-sm">
            {members.map((m) => {
              const pct = m.weeklyCapacityHours > 0 ? Math.round((m.assignedHoursThisWeek / m.weeklyCapacityHours) * 100) : 0;
              const status =
                pct > 100
                  ? { label: `Overloaded (${pct}%)`, cls: 'bg-danger-tint text-on-danger-tint' }
                  : pct >= 75
                  ? { label: `Optimal (${pct}%)`, cls: 'bg-success-tint text-on-success-tint' }
                  : { label: `Available (${pct}%)`, cls: 'bg-surface-subtle text-text-secondary' };
              return (
                <tr key={m.id}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <AvatarCircle initials={m.initials} size="sm" />
                      <span className="font-title text-title-sm text-on-surface">{m.fullName}</span>
                    </div>
                  </td>
                  <td className="px-3 py-3 text-text-secondary">{m.jobTitle}</td>
                  <td className="px-3 py-3 font-mono text-mono-sm tabular-nums">
                    {m.assignedHoursThisWeek}h / {m.weeklyCapacityHours}h
                  </td>
                  <td className="px-3 py-3 w-44">
                    <div className="w-full h-2 rounded-full bg-surface-subtle overflow-hidden">
                      <div
                        className={`h-full rounded-full ${pct > 100 ? 'bg-danger' : pct >= 75 ? 'bg-primary' : 'bg-success'}`}
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <span className={`px-2 py-0.5 rounded font-label text-label-sm ${status.cls}`}>
                      {status.label}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </AppShell>
  );
}
