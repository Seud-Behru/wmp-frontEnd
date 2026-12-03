'use client';

import Link from 'next/link';
import { useState } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { useWmpStore } from '@/lib/store/wmpStore';

export default function RubricAssessmentPage() {
  const assessments = useWmpStore((s) => s.rubricAssessments);
  const users = useWmpStore((s) => s.users);
  const assessment = assessments[0];
  const [selectedParticipantId, setSelectedParticipantId] = useState(assessment.participants[0].userId);
  const [localScores, setLocalScores] = useState<Record<string, number>>(
    assessment.participants[0].scoresByCriterion
  );

  const participant =
    assessment.participants.find((p) => p.userId === selectedParticipantId) ?? assessment.participants[0];
  const totalScore = assessment.criteria.reduce((sum, c) => sum + (localScores[c.id] ?? 0), 0);

  return (
    <AppShell breadcrumb={['Evaluation', 'Rubric Assessments']}>
      <nav aria-label="Evaluation sections" className="flex items-center gap-1 border-b border-border overflow-x-auto">
        <Link href="/evaluation" className="px-3 py-2 font-label text-label-md text-text-secondary hover:text-on-surface">Scoring Grid</Link>
        <Link href="/evaluation/models" className="px-3 py-2 font-label text-label-md text-text-secondary hover:text-on-surface">Scoring Models</Link>
        <Link href="/evaluation/rubrics" className="px-3 py-2 font-label text-label-md text-primary border-b-2 border-primary">Rubric Assessments</Link>
        <Link href="/evaluation/reports" className="px-3 py-2 font-label text-label-md text-text-secondary hover:text-on-surface">Reports &amp; Skill Analytics</Link>
      </nav>

      <div>
        <h1 className="font-headline text-headline-lg text-on-surface">{assessment.title}</h1>
        <p className="font-body text-body-sm text-text-secondary mt-0.5">
          Weighted criteria totalling 100 points with business item draw (FR-EVL-07, Appendix A).
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <section className="lg:col-span-4 bg-surface border border-border rounded-md p-4 flex flex-col gap-2">
          <h2 className="font-title text-title-sm text-on-surface">Participants</h2>
          {assessment.participants.map((p) => {
            const u = users.find((x) => x.id === p.userId);
            const sum = Object.values(p.scoresByCriterion).reduce((a, b) => a + b, 0);
            return (
              <button
                key={p.userId}
                type="button"
                onClick={() => {
                  setSelectedParticipantId(p.userId);
                  setLocalScores(p.scoresByCriterion);
                }}
                className={`p-3 rounded border text-left ${
                  p.userId === participant.userId ? 'border-primary bg-primary-tint/30' : 'border-border hover:bg-surface-subtle'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-title text-title-sm text-on-surface">{u?.fullName}</span>
                  <span className="font-mono text-mono-sm text-primary">{sum}/100</span>
                </div>
                <div className="font-body text-body-sm text-text-secondary mt-0.5">{p.drawnItem}</div>
              </button>
            );
          })}
        </section>

        <section className="lg:col-span-8 bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-4">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div>
              <h2 className="font-title text-title-md text-on-surface">
                Weighted Rubric Criteria — {users.find((u) => u.id === participant.userId)?.fullName}
              </h2>
              <span className="font-label text-label-sm text-text-secondary">Item Drawn: {participant.drawnItem}</span>
            </div>
            <span className="font-headline text-headline-lg text-primary tabular-nums">{totalScore} / 100</span>
          </div>

          <div className="divide-y divide-border">
            {assessment.criteria.map((c) => (
              <div key={c.id} className="py-2.5 flex items-center justify-between gap-4">
                <div>
                  <div className="font-title text-title-sm text-on-surface">{c.name}</div>
                  <div className="font-label text-label-sm text-text-secondary">Max {c.maxPoints} pts ({c.weightPercent}%)</div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    max={c.maxPoints}
                    value={localScores[c.id] ?? 0}
                    onChange={(e) => {
                      const val = Math.max(0, Math.min(c.maxPoints, Number(e.target.value) || 0));
                      setLocalScores((prev) => ({ ...prev, [c.id]: val }));
                    }}
                    className="w-20 h-9 px-2.5 rounded border border-border-strong font-mono text-mono-sm tabular-nums"
                  />
                  <span className="font-label text-label-sm text-text-muted">/ {c.maxPoints}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
