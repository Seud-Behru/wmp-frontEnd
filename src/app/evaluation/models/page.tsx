'use client';

import { CheckCircle2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { useWmpStore } from '@/lib/store/wmpStore';

export default function ScoringModelsPage() {
  const scoringModels = useWmpStore((s) => s.scoringModels);
  const saveScoringModel = useWmpStore((s) => s.saveScoringModel);
  const [selectedId, setSelectedId] = useState(scoringModels[0]?.id ?? 'sm-daily');
  const active = scoringModels.find((m) => m.id === selectedId) ?? scoringModels[0];

  const [capPerDay, setCapPerDay] = useState(String(active.capPerDay));
  const [maxPerPeriod, setMaxPerPeriod] = useState(String(active.maxPerPeriod));
  const [capPolicy, setCapPolicy] = useState<'CAP' | 'REJECT'>(active.capPolicy);
  const [saved, setSaved] = useState(false);

  return (
    <AppShell breadcrumb={['Evaluation', 'Scoring Models']}>
      <nav aria-label="Evaluation sections" className="flex items-center gap-1 border-b border-border overflow-x-auto">
        <Link href="/evaluation" className="px-3 py-2 font-label text-label-md text-text-secondary hover:text-on-surface">Scoring Grid</Link>
        <Link href="/evaluation/models" className="px-3 py-2 font-label text-label-md text-primary border-b-2 border-primary">Scoring Models</Link>
        <Link href="/evaluation/rubrics" className="px-3 py-2 font-label text-label-md text-text-secondary hover:text-on-surface">Rubric Assessments</Link>
        <Link href="/evaluation/reports" className="px-3 py-2 font-label text-label-md text-text-secondary hover:text-on-surface">Reports &amp; Skill Analytics</Link>
      </nav>

      <div>
        <h1 className="font-headline text-headline-lg text-on-surface">Scoring Models</h1>
        <p className="font-body text-body-sm text-text-secondary mt-0.5">
          Configurable scales, period caps, and aggregation rules (FR-EVL-01, FR-EVL-02).
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <div className="lg:col-span-5 flex flex-col gap-2">
          {scoringModels.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setSelectedId(m.id);
                setCapPerDay(String(m.capPerDay));
                setMaxPerPeriod(String(m.maxPerPeriod));
                setCapPolicy(m.capPolicy);
                setSaved(false);
              }}
              className={`p-4 rounded-md border text-left ${
                m.id === active.id ? 'border-primary bg-primary-tint/30' : 'border-border bg-surface hover:bg-surface-subtle'
              }`}
            >
              <div className="font-title text-title-sm text-on-surface">{m.name}</div>
              <p className="font-body text-body-sm text-text-secondary mt-1">{m.description}</p>
            </button>
          ))}
        </div>

        <div className="lg:col-span-7 bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-4">
          <h2 className="font-title text-title-md text-on-surface border-b border-border pb-2">Edit Model — {active.name}</h2>
          {saved && (
            <div className="p-2.5 rounded border border-success bg-success-tint text-on-success-tint font-label text-label-sm flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" /> Scoring model updated.
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-label text-label-md mb-1">Daily Cap</label>
              <input type="number" value={capPerDay} onChange={(e) => setCapPerDay(e.target.value)} className="w-full h-9 px-3 rounded border border-border-strong font-mono text-mono-sm" />
            </div>
            <div>
              <label className="block font-label text-label-md mb-1">Max Per Period</label>
              <input type="number" value={maxPerPeriod} onChange={(e) => setMaxPerPeriod(e.target.value)} className="w-full h-9 px-3 rounded border border-border-strong font-mono text-mono-sm" />
            </div>
            <div>
              <label className="block font-label text-label-md mb-1">Cap Policy</label>
              <select value={capPolicy} onChange={(e) => setCapPolicy(e.target.value as 'CAP' | 'REJECT')} className="w-full h-9 px-2.5 rounded border border-border-strong text-body-sm">
                <option value="CAP">Cap at limit (LEAST)</option>
                <option value="REJECT">Reject entries over cap</option>
              </select>
            </div>
          </div>

          <div className="p-3 rounded border border-border bg-surface-subtle text-body-sm text-text-secondary">
            <strong className="text-on-surface block mb-1">Calculation Preview (Worked Example)</strong>
            If a person receives 18 and 10 on one day, raw sum = 28, daily total = {Math.min(Number(capPerDay) || 20, 28)}. Five days at 20, 19, 19, 20, 18 = 96 / {maxPerPeriod}.
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                saveScoringModel({
                  ...active,
                  capPerDay: Number(capPerDay) || 20,
                  maxPerPeriod: Number(maxPerPeriod) || 100,
                  capPolicy,
                });
                setSaved(true);
              }}
              className="h-9 px-4 rounded bg-primary text-on-primary font-label text-label-md"
            >
              Save Model
            </button>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
