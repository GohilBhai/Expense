/** Dates are local calendar strings "YYYY-MM-DD", so a timezone change never moves a transaction. */
const pad = (n: number) => String(n).padStart(2, '0');
export const toISO = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => toISO(new Date());
export const nowTime = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export const fromISO = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const isValidDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && toISO(fromISO(s)) === s;
export const isValidTime = (s: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
export const addDays = (s: string, n: number) => { const d = fromISO(s); d.setDate(d.getDate() + n); return toISO(d); };

/** Adds months, clamping to the month end (31 Jan + 1 = 28/29 Feb). */
export function addMonths(s: string, n: number, anchorDay?: number): string {
  const d = fromISO(s);
  const first = new Date(d.getFullYear(), d.getMonth() + n, 1, 12);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  first.setDate(Math.min(anchorDay ?? d.getDate(), last));
  return toISO(first);
}

export interface Range { from: string; to: string }

/** Financial month containing `date`, starting on `startDay` (1-28). */
export function monthRange(date: string, startDay = 1): Range {
  const d = fromISO(date);
  const shift = d.getDate() < startDay ? -1 : 0;
  const from = toISO(new Date(d.getFullYear(), d.getMonth() + shift, startDay, 12));
  return { from, to: addDays(addMonths(from, 1), -1) };
}
export function weekRange(date: string): Range {
  const from = addDays(date, -((fromISO(date).getDay() + 6) % 7));
  return { from, to: addDays(from, 6) };
}
export function yearRange(date: string): Range {
  const y = date.slice(0, 4);
  return { from: `${y}-01-01`, to: `${y}-12-31` };
}
export function daysIn({ from, to }: Range): number {
  return Math.round((fromISO(to).getTime() - fromISO(from).getTime()) / 86_400_000) + 1;
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const shortDate = (s: string) => `${Number(s.slice(8))} ${MONTHS[Number(s.slice(5, 7)) - 1]}`;
export const longDate = (s: string) => `${shortDate(s)} ${s.slice(0, 4)}`;
export const monthLabel = (s: string) => `${MONTHS[Number(s.slice(5, 7)) - 1]} ${s.slice(0, 4)}`;
export const monthShort = (s: string) => MONTHS[Number(s.slice(5, 7)) - 1];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const dayName = (s: string) => DAYS[fromISO(s).getDay()];
