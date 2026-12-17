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
  XCircle,
} from 'lucide-react';
import type { ProjectHealth } from '@/lib/types/wmp';

export const TASK_STATUS_LABELS: Record<string, string> = {
  TODO: 'To Do',
  TO_DO: 'To Do',
  NOT_STARTED: 'Not Started',
  IN_PROGRESS: 'In Progress',
  IN_REVIEW: 'In Review',
  BLOCKED: 'Blocked',
  DONE: 'Done',
  WITHDRAWN: 'Withdrawn',
};

export function PriorityBadge({ priority }: { priority?: string }) {
  const p = (priority ?? 'MEDIUM').toUpperCase();
  if (p === 'CRITICAL') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-critical-tint text-on-critical-tint font-label text-label-md whitespace-nowrap">
        <Flame className="w-3 h-3 shrink-0" aria-hidden="true" />
        Critical
      </span>
    );
  }
  if (p === 'HIGH') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-warning-tint text-on-warning-tint font-label text-label-md whitespace-nowrap">
        <ArrowUp className="w-3 h-3 shrink-0" aria-hidden="true" />
        High
      </span>
    );
  }
  if (p === 'LOW') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-surface-subtle text-text-secondary font-label text-label-md whitespace-nowrap">
        <ArrowDown className="w-3 h-3 shrink-0" aria-hidden="true" />
        Low
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-surface-subtle text-on-surface-subtle font-label text-label-md whitespace-nowrap">
      <Minus className="w-3 h-3 shrink-0" aria-hidden="true" />
      Medium
    </span>
  );
}

export function StatusBadge({
  label,
  category,
}: {
  label?: string;
  category?: string;
}) {
  const key = (category ?? label ?? 'TODO').toUpperCase();
  const display = label && !TASK_STATUS_LABELS[label] ? label : TASK_STATUS_LABELS[key] ?? label ?? 'To Do';

  if (key === 'DONE') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-success-tint text-on-success-tint font-label text-label-md whitespace-nowrap">
        <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
        {display}
      </span>
    );
  }
  if (key === 'BLOCKED') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-danger-tint text-on-danger-tint font-label text-label-md whitespace-nowrap">
        <Ban className="w-3 h-3 shrink-0" aria-hidden="true" />
        {display}
      </span>
    );
  }
  if (key === 'IN_REVIEW') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-warning-tint text-on-warning-tint font-label text-label-md whitespace-nowrap">
        <Eye className="w-3 h-3 shrink-0" aria-hidden="true" />
        {display}
      </span>
    );
  }
  if (key === 'IN_PROGRESS') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary-tint text-on-primary-tint font-label text-label-md whitespace-nowrap">
        <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
        {display}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-surface-subtle text-on-surface-subtle font-label text-label-md whitespace-nowrap">
      <Circle className="w-3 h-3 shrink-0" aria-hidden="true" />
      {display}
    </span>
  );
}

export function OverdueBadge() {
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-danger-tint text-on-danger-tint font-label text-label-sm whitespace-nowrap">
      <AlertCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
      Overdue
    </span>
  );
}

export function CompletedLateBadge() {
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-warning-tint text-on-warning-tint font-label text-label-sm whitespace-nowrap">
      <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
      Completed late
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

export function PenaltyStatusBadge({ status }: { status?: string }) {
  const s = (status ?? 'PROPOSED').toUpperCase();
  if (s === 'APPLIED') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-danger-tint text-on-danger-tint font-label text-label-sm whitespace-nowrap">
        <AlertCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
        Applied
      </span>
    );
  }
  if (s === 'WAIVED') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-success-tint text-on-success-tint font-label text-label-sm whitespace-nowrap">
        <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
        Waived
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-warning-tint text-on-warning-tint font-label text-label-sm whitespace-nowrap">
      <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
      Proposed
    </span>
  );
}

export function WorkLogApprovalBadge({ approvalStatus }: { approvalStatus?: string }) {
  const s = (approvalStatus ?? 'APPROVED').toUpperCase();
  if (s === 'PENDING_REVIEW') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-warning-tint text-on-warning-tint font-label text-label-sm whitespace-nowrap">
        <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
        Pending review
      </span>
    );
  }
  if (s === 'REJECTED') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-danger-tint text-on-danger-tint font-label text-label-sm whitespace-nowrap">
        <XCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
        Rejected
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-success-tint text-on-success-tint font-label text-label-sm whitespace-nowrap">
      <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
      Approved
    </span>
  );
}

const ROLE_BADGE_LABELS: Record<string, string> = {
  OWNER: 'Owner',
  ADMIN: 'Admin',
  MANAGER: 'Manager',
  DEPARTMENT_HEAD: 'Department Head',
  TEAM_LEADER: 'Team Leader',
  TEAM_LEAD: 'Team Leader',
  EMPLOYEE: 'Employee',
  MEMBER: 'Employee',
  INTERN: 'Intern',
  GUEST: 'Guest',
  VIEWER: 'Viewer',
};

export function RoleBadge({ role }: { role?: string | null }) {
  const normalized = (role ?? 'EMPLOYEE').trim().toUpperCase().replace(/[\s-]+/g, '_');
  const label = ROLE_BADGE_LABELS[normalized] ?? role ?? 'Employee';

  let toneClass = 'bg-surface-subtle text-on-surface border border-border';
  if (normalized === 'OWNER' || normalized === 'ADMIN') {
    toneClass = 'bg-primary-tint text-on-primary-tint';
  } else if (normalized === 'DEPARTMENT_HEAD' || normalized === 'MANAGER' || normalized === 'TEAM_LEADER' || normalized === 'TEAM_LEAD') {
    toneClass = 'bg-surface-subtle text-on-surface border border-border-strong';
  } else if (normalized === 'INTERN') {
    toneClass = 'bg-warning-tint text-on-warning-tint';
  } else if (normalized === 'EMPLOYEE' || normalized === 'MEMBER') {
    toneClass = 'bg-success-tint text-on-success-tint';
  } else if (normalized === 'GUEST' || normalized === 'VIEWER') {
    toneClass = 'bg-surface-muted text-text-secondary';
  }

  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full font-label text-label-sm whitespace-nowrap ${toneClass}`}>
      {label}
    </span>
  );
}
