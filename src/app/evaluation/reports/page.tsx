'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ForbiddenState } from '@/components/feedback/ForbiddenState';
import { AppShell } from '@/components/layout/AppShell';
import { evaluationsApi } from '@/lib/api/evaluations';
import { queryKeys } from '@/lib/api/queryKeys';
import { hasScopedPermission } from '@/lib/auth/permissions';
import { useAuthSession } from '@/lib/auth/tokenStore';

export default function EvaluationReportsPage() {
  const permissions = useAuthSession((s) => s.permissions);
  const canView =
    !permissions ||
    hasScopedPermission(permissions, 'evaluations', 'read', 'DEPARTMENT') ||
    hasScopedPermission(permissions, 'evaluations', 'create', 'TEAM');

  const reportsQuery = useQuery({
    queryKey: queryKeys.evaluationReports(),
    queryFn: () => evaluationsApi.getReports(),
    enabled: canView,
  });

  if (permissions && !canView) {
    return (
      <AppShell breadcrumb={['Evaluation', 'Reports']}>
        <ForbiddenState
          title="Evaluation Reports Restricted (FR-EVL-12)"
          description="Evaluation reports and analytics are restricted to authorized managers and evaluators."
          backHref="/evaluation"
          backLabel="Back to Evaluation"
        />
      </AppShell>
    );
  }

  if (reportsQuery.isLoading) {
    return (
      <AppShell breadcrumb={['Evaluation', 'Reports & Skill Analytics']}>
        <p role="status" className="p-4 text-text-secondary">Loading evaluation reports from the backend…</p>
      </AppShell>
    );
  }

  if (reportsQuery.isError) {
    return (
      <AppShell breadcrumb={['Evaluation', 'Reports & Skill Analytics']}>
        <div role="alert" className="rounded-md border border-danger bg-danger-tint p-4 text-on-danger-tint">
          Could not load evaluation reports from the backend:{' '}
          {reportsQuery.error instanceof Error ? reportsQuery.error.message : 'Request failed.'}
          <button
            type="button"
            onClick={() => reportsQuery.refetch()}
            disabled={reportsQuery.isFetching}
            className="ml-3 underline disabled:opacity-60"
          >
            Retry
          </button>
        </div>
      </AppShell>
    );
  }

  const report = reportsQuery.data;
  if (!report) {
    return (
      <AppShell breadcrumb={['Evaluation', 'Reports & Skill Analytics']}>
        <p role="alert" className="rounded-md border border-border bg-surface p-4 text-text-secondary">
          The backend returned no evaluation report data.
        </p>
      </AppShell>
    );
  }

  const cohortMembers = report.cohortMembers ?? [];
  const skillAnalytics = report.skillAnalytics ?? [];

  return (
    <AppShell breadcrumb={['Evaluation', 'Reports & Skill Analytics']}>
      <nav aria-label="Evaluation sections" className="flex items-center gap-1 border-b border-border overflow-x-auto">
        <Link href="/evaluation" className="px-3 py-2 font-label text-label-md text-text-secondary hover:text-on-surface">Scoring Grid</Link>
        <Link href="/evaluation/models" className="px-3 py-2 font-label text-label-md text-text-secondary hover:text-on-surface">Scoring Models</Link>
        <Link href="/evaluation/rubrics" className="px-3 py-2 font-label text-label-md text-text-secondary hover:text-on-surface">Rubric Assessments</Link>
        <Link href="/evaluation/reports" className="px-3 py-2 font-label text-label-md text-primary border-b-2 border-primary">Reports &amp; Skill Analytics</Link>
      </nav>

      <div>
        <h1 className="font-headline text-headline-lg text-on-surface">Evaluation Reports &amp; Skill Analytics</h1>
        <p className="font-body text-body-sm text-text-secondary mt-0.5">
          Period totals, Estimated flags (FR-EVL-14), and non-ranked alphabetical category breakdown (FR-EVL-10, FR-EVL-13).
        </p>
      </div>

      <section className="bg-surface border border-border rounded-md overflow-x-auto">
        <div className="px-gutter-lg py-3 border-b border-border flex items-center justify-between">
          <h2 className="font-title text-title-md text-on-surface">Individual Evaluation Summary (Alphabetical · Non-Ranked)</h2>
          <span className="font-mono text-mono-sm text-primary">
            Week 1 Group Avg: {typeof report.groupAverage === 'number' ? report.groupAverage.toFixed(1) : '—'}
          </span>
        </div>
        <table className="w-full min-w-[680px] text-left border-collapse">
          <thead className="bg-surface-subtle border-b border-border">
            <tr>
              <th className="px-4 py-2.5 font-label text-label-sm text-text-secondary uppercase">Participant</th>
              <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Week 1 (Est.)</th>
              <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Capped Day Score</th>
              <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Strongest Category</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border text-body-sm">
            {cohortMembers.map((member) => (
              <tr key={member.userId}>
                <td className="px-4 py-3 font-title text-title-sm text-on-surface">{member.fullName}</td>
                <td className="px-3 py-3 font-mono text-mono-sm">
                  {member.week1Score !== undefined ? (
                    <span className="inline-flex items-center gap-1.5">
                      <span>{member.week1Score} / 100</span>
                      {member.week1Estimated && (
                        <span className="px-1.5 py-0.5 rounded bg-warning-tint text-on-warning-tint text-label-sm">Estimated</span>
                      )}
                    </span>
                  ) : (
                    '—'
                  )}
                </td>
                <td className="px-3 py-3 font-mono text-mono-sm tabular-nums">
                  {member.dayCappedScore} {member.dayRawScore > member.dayCappedScore ? `(raw ${member.dayRawScore})` : ''}
                </td>
                <td className="px-3 py-3 text-on-surface">{member.strongestCategory}</td>
              </tr>
            ))}
            {cohortMembers.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-text-secondary">
                  The backend returned no individual evaluation results.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>

      <section className="bg-surface border border-border rounded-md p-gutter-lg">
        <h2 className="font-title text-title-md text-on-surface mb-3">Skill Analytics by Project Category (FR-EVL-10)</h2>
        {skillAnalytics.length > 0 ? (
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={skillAnalytics} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E7E9EE" vertical={false} />
                <XAxis dataKey="category" tick={{ fontSize: 12, fill: '#606775' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#606775' }} />
                <Tooltip />
                <Bar dataKey="avgPercent" name="Category Avg %" fill="#5146D8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="py-6 text-center text-text-secondary">
            The backend returned no skill analytics for this report.
          </p>
        )}
      </section>
    </AppShell>
  );
}
