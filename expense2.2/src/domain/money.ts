/** All money is an integer number of minor units (paise, cents). */
export const CURRENCIES = {
  INR: { symbol: '₹', indian: true },
  USD: { symbol: '$', indian: false },
  EUR: { symbol: '€', indian: false },
  GBP: { symbol: '£', indian: false },
  AED: { symbol: 'AED ', indian: false },
} as const;
export type Currency = keyof typeof CURRENCIES;

const MAX_MINOR = 99_999_999_999;

/** "1,234.5" -> 123450. Returns null for anything that is not a plain non-negative amount. */
export function parseAmount(input: string): number | null {
  const s = input.replace(/[,\s]/g, '');
  const m = /^(\d*)(?:\.(\d{0,2}))?$/.exec(s);
  if (!m || (!m[1] && !m[2])) return null;
  const minor = Number(m[1] || '0') * 100 + Number((m[2] ?? '').padEnd(2, '0'));
  return Number.isSafeInteger(minor) && minor <= MAX_MINOR ? minor : null;
}

function group(digits: string, indian: boolean): string {
  if (digits.length <= 3) return digits;
  const head = digits.slice(0, -3);
  const re = indian ? /\B(?=(\d{2})+(?!\d))/g : /\B(?=(\d{3})+(?!\d))/g;
  return `${head.replace(re, ',')},${digits.slice(-3)}`;
}

export function formatMoney(minor: number, currency: Currency = 'INR'): string {
  const { symbol, indian } = CURRENCIES[currency];
  const abs = Math.abs(Math.trunc(minor));
  const whole = Math.trunc(abs / 100);
  const frac = String(abs % 100).padStart(2, '0');
  return `${minor < 0 ? '-' : ''}${symbol}${group(String(whole), indian)}.${frac}`;
}

/** Plain decimal text for inputs and CSV. */
export function toDecimal(minor: number): string {
  const abs = Math.abs(minor);
  return `${minor < 0 ? '-' : ''}${Math.trunc(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}
