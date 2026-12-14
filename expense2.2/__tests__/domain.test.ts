import { formatMoney, parseAmount } from '../src/domain/money';
import { addMonths, isValidDate, monthRange, weekRange } from '../src/domain/dates';
import { occurrence } from '../src/domain/recurrence';
import { budgetStatus, crossed, series, totals } from '../src/domain/calc';
import type { Txn } from '../src/db/types';

const tx = (p: Partial<Txn>): Txn => ({ id: 'x', type: 'expense', amount: 100, categoryId: 'food', accountId: 'cash', toAccountId: null, description: '', notes: '', paymentMethod: '', date: '2026-12-10', time: '10:00', recurringId: null, createdAt: '', updatedAt: '', ...p });

test('money parses without floating point error', () => {
  expect(parseAmount('0.29')).toBe(29);
  expect(parseAmount('1,23,456.7')).toBe(12345670);
  expect(parseAmount('.5')).toBe(50);
  for (const bad of ['', 'abc', '-5', '1.234', '1e5', '.', '999999999999']) expect(parseAmount(bad)).toBeNull();
});
test('money formats Indian and western grouping', () => {
  expect(formatMoney(1234567890, 'INR')).toBe('₹1,23,45,678.90');
  expect(formatMoney(1234567890, 'USD')).toBe('$12,345,678.90');
  expect(formatMoney(-5, 'INR')).toBe('-₹0.05');
});
test('dates handle month ends, custom month start and weeks', () => {
  expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
  expect(monthRange('2026-12-04', 5)).toEqual({ from: '2026-11-05', to: '2026-12-04' });
  expect(weekRange('2026-12-12')).toEqual({ from: '2026-12-07', to: '2026-12-13' });
  expect(isValidDate('2026-02-30')).toBe(false);
});
test('monthly recurrence does not drift after a short month', () => {
  const r = { frequency: 'monthly' as const, interval: 1, startDate: '2027-01-31' };
  expect([1, 2].map((n) => occurrence(r, n))).toEqual(['2027-02-28', '2027-03-31']);
});
test('transfers count as neither income nor expense', () => {
  const list = [tx({ type: 'income', amount: 500 }), tx({ amount: 200 }), tx({ type: 'transfer', amount: 900, toAccountId: 'b', categoryId: null })];
  expect(totals(list)).toEqual({ income: 500, expense: 200, savings: 300 });
});
test('budget progress and thresholds', () => {
  const s = budgetStatus({ id: 'b', period: 'monthly', categoryId: null, amount: 3000000, startDate: null, endDate: null }, [tx({ amount: 1800000 }), tx({ date: '2026-11-30' })], '2026-12-12', 1);
  expect([s.spent, s.remaining, s.percent]).toEqual([1800000, 1200000, 60]);
  expect([crossed(49), crossed(60), crossed(130), crossed(80, [90])]).toEqual([null, 50, 100, null]);
});
test('chart series covers each bucket', () => {
  expect(series([tx({})], 'expense', 'week', '2026-12-10', 1)).toHaveLength(7);
  expect(series([tx({})], 'expense', 'year', '2026-12-10', 1)[11].total).toBe(100);
});
