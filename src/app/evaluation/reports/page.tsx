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
import { useWmpStore } from '@/lib/store/wmpStore';

const DEFAULT_SKILL_DATA = [
  { category: 'Odoo', avgPercent: 86 },
  { category: 'Full Stack', avgPercent: 82 },
  { category: 'Golang', avgPercent: 78 },
  { category: 'Flutter', avgPercent: 74 },
  { category: 'Node.js', avgPercent: 80 },
];

export default function EvaluationReportsPage() {
  const permissions = useAuthSession((s) => s.permissions);
  const users = useWmpStore((s) => s.users);
  const scores = useWmpStore((s) => s.scores);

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

  // Fallback cohort summary
  const storeCohortMembers = users
    .filter((u) => ['u-dawit', 'u-hana', 'u-selamawit', 'u-yonas'].includes(u.id))
    .sort((a, b) => a.fullName.localeCompare(b.fullName))
    .map((m) => {
      const est = scores.find((s) => s.userId === m.id && s.isEstimated);
      const dayRaw = scores
        .filter((s) => s.userId === m.id && s.scoreDate === '2026-11-30')
        .reduce((sum, s) => sum + s.score, 0);
      const dayCapped = Math.min(20, dayRaw);
      return {
        userId: m.id,
        fullName: m.fullName,
        week1Score: est ? est.score * 5 : undefined,
        week1Estimated: Boolean(est),
        dayCappedScore: dayCapped,
        dayRawScore: dayRaw,
        strongestCategory: m.skills[0]?.name ?? 'Odoo',
      };
    });

  const cohortMembers = reportsQuery.data?.cohortMembers ?? storeCohortMembers;
  const skillAnalytics = reportsQuery.data?.skillAnalytics ?? DEFAULT_SKILL_DATA;
  const groupAverage = reportsQuery.data?.groupAverage ?? 75.0;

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
          <span className="font-mono text-mono-sm text-primary">Week 1 Group Avg: {groupAverage.toFixed(1)} (AT-22)</span>
        </div>
        <table className="w-full min-w-[680px] text-left border-collapse">
          <thead className="bg-surface-subtle border-b border-border">
            <tr>
              <th className="px-4 py-2.5 font-label text-label-sm text-text-secondary uppercase">Participant</th>
              <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Week 1 (Est.)</th>
              <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">30-Nov Capped Day</th>
              <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Strongest Category</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border text-body-sm">
            {cohortMembers.map((m) => (
              <tr key={m.userId}>
                <td className="px-4 py-3 font-title text-title-sm text-on-surface">{m.fullName}</td>
                <td className="px-3 py-3 font-mono text-mono-sm">
                  {m.week1Score !== undefined ? (
                    <span className="inline-flex items-center gap-1.5">
                      <span>{m.week1Score} / 100</span>
                      {m.week1Estimated && (
                        <span className="px-1.5 py-0.5 rounded bg-warning-tint text-on-warning-tint text-label-sm">Estimated</span>
                      )}
                    </span>
                  ) : (
                    '—'
                  )}
                </td>
                <td className="px-3 py-3 font-mono text-mono-sm tabular-nums">
                  {m.dayCappedScore} / 20 {m.dayRawScore > m.dayCappedScore ? `(raw ${m.dayRawScore})` : ''}
                </td>
                <td className="px-3 py-3 text-on-surface">{m.strongestCategory}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="bg-surface border border-border rounded-md p-gutter-lg">
        <h2 className="font-title text-title-md text-on-surface mb-3">Skill Analytics by Project Category (FR-EVL-10)</h2>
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
      </section>
    </AppShell>
  );
}
