import { addDays, fromISO, toISO } from './dates';

export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

/** Six Monday-first weeks covering the month, so the calendar never changes height. */
export function monthGrid(year: number, month: number): string[] {
  const first = toISO(new Date(year, month, 1, 12));
  const start = addDays(first, -((fromISO(first).getDay() + 6) % 7));
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

export function to12h(time: string) {
  const [h, m] = time.split(':').map(Number);
  return { hour: h % 12 || 12, minute: m, pm: h >= 12 };
}
export const from12h = (hour: number, minute: number, pm: boolean) =>
  `${String((hour % 12) + (pm ? 12 : 0)).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
export const prettyTime = (time: string) => {
  const { hour, minute, pm } = to12h(time);
  return `${hour}:${String(minute).padStart(2, '0')} ${pm ? 'PM' : 'AM'}`;
};
