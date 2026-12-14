import type { Account, Budget, Txn } from '../db/types';
import { addDays, addMonths, monthRange, monthShort, Range, shortDate, weekRange, yearRange } from './dates';

/** Transfers are neither income nor expense. */
export function totals(txns: Txn[], range?: Range) {
  let income = 0, expense = 0;
  for (const t of txns) {
    if (range && (t.date < range.from || t.date > range.to)) continue;
    if (t.type === 'income') income += t.amount;
    else if (t.type === 'expense') expense += t.amount;
  }
  return { income, expense, savings: income - expense };
}

export function accountBalances(accounts: Account[], txns: Txn[], upTo?: string): Record<string, number> {
  const out: Record<string, number> = Object.fromEntries(accounts.map((a) => [a.id, a.openingBalance]));
  for (const t of txns) {
    if (upTo && t.date > upTo) continue;
    out[t.accountId] = (out[t.accountId] ?? 0) + (t.type === 'income' ? t.amount : -t.amount);
    if (t.toAccountId) out[t.toAccountId] = (out[t.toAccountId] ?? 0) + t.amount;
  }
  return out;
}

export function byCategory(txns: Txn[], range: Range, type: 'expense' | 'income' = 'expense') {
  const sums = new Map<string, number>();
  for (const t of txns)
    if (t.type === type && t.date >= range.from && t.date <= range.to)
      sums.set(t.categoryId!, (sums.get(t.categoryId!) ?? 0) + t.amount);
  return [...sums].map(([categoryId, total]) => ({ categoryId, total })).sort((a, b) => b.total - a.total);
}

export function budgetRange(b: Budget, date: string, startDay: number): Range {
  if (b.period === 'weekly') return weekRange(date);
  if (b.period === 'custom') return { from: b.startDate!, to: b.endDate! };
  return monthRange(date, startDay);
}

export function budgetStatus(b: Budget, txns: Txn[], date: string, startDay: number) {
  const range = budgetRange(b, date, startDay);
  let spent = 0;
  for (const t of txns)
    if (t.type === 'expense' && t.date >= range.from && t.date <= range.to && (!b.categoryId || t.categoryId === b.categoryId))
      spent += t.amount;
  return { range, spent, remaining: b.amount - spent, percent: Math.floor((spent * 100) / b.amount) };
}

export const THRESHOLDS = [50, 75, 90, 100];
/** Highest enabled threshold reached, or null. */
export const crossed = (percent: number, enabled: number[] = THRESHOLDS) =>
  [...enabled].sort((a, b) => b - a).find((t) => percent >= t) ?? null;

export type Span = 'week' | 'month' | 'year';
/** Buckets for charts: 7 days, the days of a financial month, or 12 months. */
export function series(txns: Txn[], type: 'expense' | 'income', span: Span, date: string, startDay: number) {
  const buckets: { label: string; range: Range; total: number }[] = [];
  if (span === 'year') {
    const { from } = yearRange(date);
    for (let i = 0; i < 12; i++) {
      const start = addMonths(from, i);
      buckets.push({ label: monthShort(start), range: { from: start, to: addDays(addMonths(start, 1), -1) }, total: 0 });
    }
  } else {
    const r = span === 'week' ? weekRange(date) : monthRange(date, startDay);
    for (let d = r.from; d <= r.to; d = addDays(d, 1)) buckets.push({ label: shortDate(d), range: { from: d, to: d }, total: 0 });
  }
  for (const b of buckets) b.total = totals(txns, b.range)[type];
  return buckets;
}
