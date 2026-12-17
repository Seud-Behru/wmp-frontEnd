const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const WMP_TIMEZONE = 'Africa/Addis_Ababa';

/**
 * Returns today's calendar date YYYY-MM-DD in Africa/Addis_Ababa without local browser TZ shifts.
 */
export function getTodayAddisIso(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: WMP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

/**
 * Formats a plain calendar date YYYY-MM-DD cleanly without calling new Date("YYYY-MM-DD")
 * so there is never an off-by-one-day timezone shift.
 */
export function formatCalendarDate(dateStr?: string | null): string {
  if (!dateStr) return '—';
  const datePart = dateStr.slice(0, 10);
  const parts = datePart.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const [year, month, day] = parts;
  return `${String(day).padStart(2, '0')}-${MONTHS_SHORT[month - 1] ?? 'Jan'}-${year}`;
}

/**
 * Formats a UTC ISO timestamp in Africa/Addis_Ababa (EAT, UTC+3).
 */
export function formatTimestampAddis(isoTimestamp?: string | null): string {
  if (!isoTimestamp) return '—';
  const d = new Date(isoTimestamp);
  if (Number.isNaN(d.getTime())) return isoTimestamp;
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: WMP_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
}

/**
 * Converts a UTC timestamp to its calendar date YYYY-MM-DD in Africa/Addis_Ababa.
 */
export function timestampToAddisDate(isoTimestamp?: string | null): string | null {
  if (!isoTimestamp) return null;
  const d = new Date(isoTimestamp);
  if (Number.isNaN(d.getTime())) return null;
  return getTodayAddisIso(d);
}

function parseIsoParts(isoDate: string): [number, number, number] {
  const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number);
  return [y || 2026, m || 1, d || 1];
}

/**
 * Adds deltaDays to a plain YYYY-MM-DD calendar date without local timezone shifts.
 */
export function addDaysToIso(isoDate: string, deltaDays: number): string {
  const [y, m, d] = parseIsoParts(isoDate);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

/**
 * Returns whole calendar days (toIso - fromIso).
 */
export function diffIsoDays(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = parseIsoParts(fromIso);
  const [ty, tm, td] = parseIsoParts(toIso);
  const fromMs = Date.UTC(fy, fm - 1, fd);
  const toMs = Date.UTC(ty, tm - 1, td);
  return Math.round((toMs - fromMs) / 86_400_000);
}

/**
 * Returns the Monday (YYYY-MM-DD) of the week containing isoDate.
 */
export function getWeekStartMondayIso(isoDate: string): string {
  const [y, m, d] = parseIsoParts(isoDate);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Sun..6=Sat
  const offset = dow === 0 ? -6 : 1 - dow;
  return addDaysToIso(isoDate, offset);
}

const ADDIS_OFFSET_MS = 3 * 3_600_000;

export function formatAddisDateTimeInputs(date: Date = new Date()): { date: string; time: string } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: WMP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const hourRaw = get('hour');
  const hour = hourRaw === '24' ? '00' : hourRaw.padStart(2, '0');
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    time: `${hour}:${get('minute').padStart(2, '0')}`,
  };
}

export function addisDateTimeToUtcIso(dateIso: string, timeHm: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso) || !/^\d{2}:\d{2}$/.test(timeHm)) {
    return null;
  }
  const [y, m, d] = dateIso.split('-').map(Number);
  const [hh, mm] = timeHm.split(':').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31 || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    return null;
  }
  const utcMs = Date.UTC(y, m - 1, d, hh, mm, 0, 0) - ADDIS_OFFSET_MS;
  const parsed = new Date(utcMs);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

export function isAddisDateTimeInPast(dateIso: string, timeHm: string, now: Date = new Date()): boolean {
  const utcIso = addisDateTimeToUtcIso(dateIso, timeHm);
  if (!utcIso) return true;
  return new Date(utcIso).getTime() <= now.getTime();
}

export function getDefaultInviteExpiryAddis(daysAhead = 7, now: Date = new Date()): { date: string; time: string } {
  const target = new Date(now.getTime() + daysAhead * 86_400_000);
  return formatAddisDateTimeInputs(target);
}

export function getDefaultStartAddis(now: Date = new Date()): { date: string; time: string } {
  const stepMs = 15 * 60_000;
  const roundedMs = Math.ceil(now.getTime() / stepMs) * stepMs;
  return formatAddisDateTimeInputs(new Date(roundedMs));
}

export function getDefaultEndOfWorkdayAddis(
  startDateIso: string,
  startTimeHm: string
): { date: string; time: string } {
  const WORKDAY_END = '17:00';
  if (startTimeHm < WORKDAY_END) {
    return { date: startDateIso, time: WORKDAY_END };
  }
  return { date: addDaysToIso(startDateIso, 1), time: WORKDAY_END };
}

export function utcIsoToAddisDateTimeInputs(
  isoTimestamp?: string | null,
  fallbackDate?: string | null,
  fallbackTime = '09:00'
): { date: string; time: string } {
  if (isoTimestamp) {
    const parsed = new Date(isoTimestamp);
    if (!Number.isNaN(parsed.getTime())) {
      return formatAddisDateTimeInputs(parsed);
    }
  }
  if (fallbackDate && /^\d{4}-\d{2}-\d{2}/.test(fallbackDate)) {
    return { date: fallbackDate.slice(0, 10), time: fallbackTime };
  }
  return { date: '', time: '' };
}

export function formatScheduleDateTimeAddis(
  isoTimestamp?: string | null,
  fallbackDate?: string | null
): string {
  if (isoTimestamp) {
    const parsed = new Date(isoTimestamp);
    if (!Number.isNaN(parsed.getTime())) {
      return `${formatTimestampAddis(isoTimestamp)} EAT`;
    }
  }
  if (fallbackDate) {
    return formatCalendarDate(fallbackDate);
  }
  return '—';
}
