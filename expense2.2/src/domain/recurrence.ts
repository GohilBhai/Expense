import { addDays, addMonths, fromISO } from './dates';

export type Frequency = 'daily' | 'weekly' | 'monthly' | 'yearly';
export interface Schedule { frequency: Frequency; interval: number; startDate: string }

/** n-th occurrence (0-based), always derived from the start date so month-end days do not drift. */
export function occurrence({ frequency, interval, startDate }: Schedule, n: number): string {
  const step = Math.max(1, Math.trunc(interval)) * n;
  if (frequency === 'daily') return addDays(startDate, step);
  if (frequency === 'weekly') return addDays(startDate, step * 7);
  return addMonths(startDate, frequency === 'yearly' ? step * 12 : step, fromISO(startDate).getDate());
}

export interface Rule extends Schedule { count: number; active: number; endDate?: string | null }
export type RuleStatus = 'active' | 'paused' | 'ended';

/** The date the next entry will be recorded. */
export const nextDue = (r: Rule) => occurrence(r, r.count);

export function statusOf(r: Rule): RuleStatus {
  if (r.endDate && nextDue(r) > r.endDate) return 'ended';
  return r.active ? 'active' : 'paused';
}

/** The next few dates, stopping at the end date. */
export function upcoming(r: Rule, n: number): string[] {
  const out: string[] = [];
  for (let i = r.count; out.length < n; i++) {
    const d = occurrence(r, i);
    if (r.endDate && d > r.endDate) break;
    out.push(d);
  }
  return out;
}

/** After a pause, skip the dates that passed so they are not recorded all at once. */
export function resumeCount(r: Rule, date: string): number {
  let n = r.count;
  while (occurrence(r, n) < date && n < r.count + 20000) n++;
  return n;
}

/** Keeps the original schedule when nothing about it changed, so month-end dates do not drift. */
export function reschedule(r: Rule, next: { frequency: Frequency; interval: number; nextDate: string }): Pick<Rule, 'frequency' | 'interval' | 'startDate' | 'count'> {
  const same = next.frequency === r.frequency && next.interval === r.interval && next.nextDate === nextDue(r);
  return same ? { frequency: r.frequency, interval: r.interval, startDate: r.startDate, count: r.count }
    : { frequency: next.frequency, interval: next.interval, startDate: next.nextDate, count: 0 };
}

/** Roughly what a rule costs or brings in each month (for the summary card). */
export function perMonth(r: Pick<Rule, 'frequency' | 'interval'> & { amount: number }): number {
  const per = { daily: 365 / 12, weekly: 52 / 12, monthly: 1, yearly: 1 / 12 }[r.frequency];
  return Math.round((r.amount * per) / Math.max(1, r.interval));
}
