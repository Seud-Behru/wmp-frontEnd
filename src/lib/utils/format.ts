import type { ProjectHealth, Task, WorkflowCategory } from '@/lib/types/wmp';

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const TODAY_ISO = '2026-11-30';

/**
 * Formats an ISO date string (YYYY-MM-DD or timestamp) to DD-MMM-YYYY per NFR-LOC-01.
 */
export function formatWmpDate(
  isoDate?: string,
  calendarMode: 'gregorian' | 'ethiopian' = 'gregorian'
): string {
  if (!isoDate) return '—';
  const datePart = isoDate.slice(0, 10);
  const parts = datePart.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const [year, month, day] = parts;

  if (calendarMode === 'ethiopian') {
    // Approximate Ethiopian calendar offset (~7/8 years behind, Pagume/Meskerem offset)
    const ethMonths = [
      'Tahsas', 'Tir', 'Yekatit', 'Megabit', 'Miazia', 'Ginbot',
      'Sene', 'Hamle', 'Nehase', 'Meskerem', 'Tikimt', 'Hidar',
    ];
    const ethYear = month >= 9 && (month > 9 || day >= 11) ? year - 7 : year - 8;
    const ethDay = Math.max(1, ((day + 20) % 30) || 30);
    const ethMonth = ethMonths[(month - 1) % 12];
    return `${String(ethDay).padStart(2, '0')}-${ethMonth}-${ethYear} EC`;
  }

  return `${String(day).padStart(2, '0')}-${MONTHS_SHORT[month - 1] ?? 'Jan'}-${year}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function isTaskOverdue(task: Pick<Task, 'dueDate' | 'statusCategory'>, todayIso = TODAY_ISO): boolean {
  if (!task.dueDate || task.statusCategory === 'DONE') return false;
  return task.dueDate < todayIso;
}

export function isTaskDueSoon(task: Pick<Task, 'dueDate' | 'statusCategory'>, todayIso = TODAY_ISO): boolean {
  if (!task.dueDate || task.statusCategory === 'DONE') return false;
  if (task.dueDate < todayIso) return false;
  const due = new Date(task.dueDate).getTime();
  const today = new Date(todayIso).getTime();
  const diffDays = (due - today) / (1000 * 60 * 60 * 24);
  return diffDays >= 0 && diffDays <= 3;
}

export function computeTaskProgress(task: Task, allTasks: Task[]): number {
  const children = allTasks.filter((t) => t.parentId === task.id && !t.archived);
  if (children.length > 0) {
    const weighted = children.reduce(
      (acc, c) => {
        const w = c.estimateHours && c.estimateHours > 0 ? c.estimateHours : 1;
        return { sum: acc.sum + computeTaskProgress(c, allTasks) * w, weight: acc.weight + w };
      },
      { sum: 0, weight: 0 }
    );
    return weighted.weight > 0 ? Math.round(weighted.sum / weighted.weight) : 0;
  }
  const activeAssignees = task.assignees.filter((a) => a.status !== 'WITHDRAWN');
  if (activeAssignees.length === 0) {
    return task.statusCategory === 'DONE' ? 100 : 0;
  }
  const total = activeAssignees.reduce((s, a) => s + a.progress, 0);
  return Math.round(total / activeAssignees.length);
}

export function computeProjectHealth(
  projectTasks: Task[],
  healthOverride?: ProjectHealth
): ProjectHealth {
  if (healthOverride) return healthOverride;
  const openTasks = projectTasks.filter((t) => t.statusCategory !== 'DONE' && !t.archived);
  if (openTasks.length === 0) return 'ON_TRACK';
  const overdueCount = openTasks.filter((t) => isTaskOverdue(t)).length;
  const blockedCount = openTasks.filter((t) => t.statusCategory === 'BLOCKED').length;
  const overdueRatio = overdueCount / openTasks.length;
  if (overdueRatio > 0.25) return 'OFF_TRACK';
  if (overdueRatio > 0.1 || blockedCount > 0) return 'AT_RISK';
  return 'ON_TRACK';
}

export function statusCategoryFromName(name: string): WorkflowCategory {
  const n = name.toLowerCase();
  if (n.includes('done') || n.includes('complete')) return 'DONE';
  if (n.includes('block')) return 'BLOCKED';
  if (n.includes('review')) return 'IN_REVIEW';
  if (n.includes('progress')) return 'IN_PROGRESS';
  return 'TO_DO';
}
