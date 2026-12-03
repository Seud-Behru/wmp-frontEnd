'use client';

import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Ban,
  CheckCircle2,
  Circle,
  Clock,
  Eye,
  Flame,
  Minus,
} from 'lucide-react';
import type { ProjectHealth, TaskPriority, WorkflowCategory } from '@/lib/types/wmp';

export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  if (priority === 'CRITICAL') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-critical-tint text-on-critical-tint font-label text-label-md whitespace-nowrap">
        <Flame className="w-3 h-3 shrink-0" aria-hidden="true" />
        Critical
      </span>
    );
  }
  if (priority === 'HIGH') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-warning-tint text-on-warning-tint font-label text-label-md whitespace-nowrap">
        <ArrowUp className="w-3 h-3 shrink-0" aria-hidden="true" />
        High
      </span>
    );
  }
  if (priority === 'MEDIUM') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-surface-subtle text-on-surface-subtle font-label text-label-md whitespace-nowrap">
        <Minus className="w-3 h-3 shrink-0" aria-hidden="true" />
        Medium
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-surface-subtle text-text-secondary font-label text-label-md whitespace-nowrap">
      <ArrowDown className="w-3 h-3 shrink-0" aria-hidden="true" />
      Low
    </span>
  );
}

export function StatusBadge({
  label,
  category,
}: {
  label: string;
  category: WorkflowCategory;
}) {
  if (category === 'DONE') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-success-tint text-on-success-tint font-label text-label-md whitespace-nowrap">
        <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
        {label}
      </span>
    );
  }
  if (category === 'BLOCKED') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-danger-tint text-on-danger-tint font-label text-label-md whitespace-nowrap">
        <Ban className="w-3 h-3 shrink-0" aria-hidden="true" />
        {label}
      </span>
    );
  }
  if (category === 'IN_REVIEW') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-warning-tint text-on-warning-tint font-label text-label-md whitespace-nowrap">
        <Eye className="w-3 h-3 shrink-0" aria-hidden="true" />
        {label}
      </span>
    );
  }
  if (category === 'IN_PROGRESS') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary-tint text-on-primary-tint font-label text-label-md whitespace-nowrap">
        <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
        {label}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-surface-subtle text-on-surface-subtle font-label text-label-md whitespace-nowrap">
      <Circle className="w-3 h-3 shrink-0" aria-hidden="true" />
      {label}
    </span>
  );
}

export function HealthBadge({ health }: { health: ProjectHealth }) {
  if (health === 'ON_TRACK') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-success-tint text-on-success-tint font-label text-label-sm whitespace-nowrap">
        <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
        On Track
      </span>
    );
  }
  if (health === 'AT_RISK') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-warning-tint text-on-warning-tint font-label text-label-sm whitespace-nowrap">
        <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
        At Risk
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-danger-tint text-on-danger-tint font-label text-label-sm whitespace-nowrap">
      <AlertCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
      Off Track
    </span>
  );
}

export function AvatarCircle({
  initials,
  highlight = false,
  size = 'md',
}: {
  initials: string;
  highlight?: boolean;
  size?: 'sm' | 'md' | 'lg';
}) {
  const sizeClass =
    size === 'sm' ? 'w-6 h-6 text-label-sm' : size === 'lg' ? 'w-10 h-10 text-title-sm' : 'w-8 h-8 text-label-md';
  return (
    <div
      className={`${sizeClass} rounded-full flex items-center justify-center font-label shrink-0 ${
        highlight ? 'bg-primary-tint text-on-primary-tint' : 'bg-surface-subtle text-on-surface-subtle border border-border'
      }`}
    >
      {initials}
    </div>
  );
}
