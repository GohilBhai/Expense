/** Calendar accuracy across two centuries, and speed with a large history. */
import { monthGrid } from '../src/domain/calendar';
import { dayName } from '../src/domain/dates';
import { applyFilters, emptyFilters } from '../src/domain/filters';
import { accountBalances, budgetStatus, series, totals } from '../src/domain/calc';
import { buildReport } from '../src/domain/report';
import type { Txn } from '../src/db/types';

const NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
// Sakamoto's algorithm: independent of JavaScript's Date.
function weekday(y: number, m: number, d: number) {
  const t = [0, 3, 2, 5, 0, 3, 5, 1, 4, 6, 2, 4];
  if (m < 3) y -= 1;
  return (y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) + t[m - 1] + d) % 7;
}

test('every date from 1900 to 2100 sits under its correct weekday', () => {
  let wrong = 0, checked = 0;
  for (let year = 1900; year <= 2100; year++)
    for (let month = 0; month < 12; month++)
      monthGrid(year, month).forEach((iso, i) => {
        const [y, m, d] = iso.split('-').map(Number);
        const expected = weekday(y, m, d);
        checked++;
        // Columns run Monday to Sunday.
        if ((i % 7) !== (expected + 6) % 7 || dayName(iso) !== NAMES[expected]) wrong++;
      });
  expect(checked).toBe(201 * 12 * 42);
  expect(wrong).toBe(0);
  expect(dayName('2026-12-14')).toBe('Monday');
});

test('20,000 entries are summarised quickly and exactly', () => {
  const txns: Txn[] = Array.from({ length: 20000 }, (_, i) => ({ id: `${i}`, type: i % 10 ? 'expense' : 'income', amount: 101, categoryId: i % 10 ? 'food' : 'salary', accountId: 'cash', toAccountId: null, description: `entry ${i}`, notes: '', paymentMethod: 'UPI', date: `202${i % 7}-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}`, time: '10:00', recurringId: null, createdAt: '', updatedAt: '' }));
  const cats = [{ id: 'food', name: 'Food', type: 'expense' as const, icon: '', color: '#000000', archived: 0 }];
  const accounts = [{ id: 'cash', name: 'Cash', kind: 'cash' as const, openingBalance: 0, archived: 0 }];
  const time = (label: string, fn: () => void) => { const s = Date.now(); fn(); const ms = Date.now() - s; process.stdout.write(`${label}: ${ms} ms\n`); expect(ms).toBeLessThan(2000); };
  time('search', () => { applyFilters(txns, cats, { ...emptyFilters, query: 'entry 19999' }); });
  time('home', () => { totals(txns); accountBalances(accounts, txns); budgetStatus({ id: 'b', period: 'monthly', categoryId: null, amount: 1, startDate: null, endDate: null }, txns, '2026-12-14', 1); });
  time('chart', () => { series(txns, 'expense', 'month', '2026-12-14', 1); });
  time('report', () => { buildReport({ txns, categories: cats, accounts, budgets: [], startDay: 1 }, { from: '2026-01-01', to: '2026-12-31' }); });
  expect(totals(txns).expense).toBe(18000 * 101);
});
