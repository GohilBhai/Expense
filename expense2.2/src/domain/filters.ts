import type { Category, Txn, TxType } from '../db/types';
import { parseAmount, toDecimal } from './money';
import { SELF } from './family';

export interface Filters {
  query: string; type: TxType | ''; from: string; to: string; categoryId: string; accountId: string;
  method: string; memberId: string; min: string; max: string; sort: 'new' | 'old' | 'high' | 'low';
}
export const emptyFilters: Filters = { query: '', type: '', from: '', to: '', categoryId: '', accountId: '', method: '', memberId: '', min: '', max: '', sort: 'new' };

/** Input must be newest-first (as the repository returns it). */
export function applyFilters(txns: Txn[], categories: Category[], f: Filters): Txn[] {
  const q = f.query.trim().toLowerCase();
  const names = new Map(categories.map((c) => [c.id, c.name.toLowerCase()]));
  const min = parseAmount(f.min), max = parseAmount(f.max);
  const out = txns.filter((t) =>
    (!f.type || t.type === f.type) &&
    (!f.from || t.date >= f.from) && (!f.to || t.date <= f.to) &&
    (!f.categoryId || t.categoryId === f.categoryId) &&
    (!f.accountId || t.accountId === f.accountId || t.toAccountId === f.accountId) &&
    (!f.method || t.paymentMethod === f.method) &&
    (!f.memberId || (t.memberId ?? SELF) === f.memberId) &&
    (min === null || t.amount >= min) && (max === null || t.amount <= max) &&
    (!q || t.description.toLowerCase().includes(q) || t.notes.toLowerCase().includes(q) ||
      (names.get(t.categoryId ?? '') ?? '').includes(q) || toDecimal(t.amount).includes(q.replace(/,/g, ''))));
  if (f.sort === 'old') return out.reverse();
  if (f.sort === 'high') return out.sort((a, b) => b.amount - a.amount);
  if (f.sort === 'low') return out.sort((a, b) => a.amount - b.amount);
  return out;
}
