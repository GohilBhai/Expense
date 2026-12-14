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
