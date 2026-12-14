import { buildReport, ReportInput } from '../src/domain/report';
import { excelReport } from '../src/services/excelReport';
import { reportHtml } from '../src/services/report';
import { colName, serial } from '../src/services/xlsx';
import { toBase64 } from '../src/services/base64';
import { strFromU8, unzipSync } from 'fflate';
import type { Txn } from '../src/db/types';

const tx = (id: string, p: Partial<Txn>): Txn => ({ id, type: 'expense', amount: 100, categoryId: 'food', accountId: 'cash', toAccountId: null, description: '', notes: '', paymentMethod: 'UPI', date: '2026-12-05', time: '10:00', recurringId: null, createdAt: id, updatedAt: id, ...p });
const input: ReportInput = {
  startDay: 1,
  categories: [{ id: 'food', name: 'Food', type: 'expense', icon: '', color: '#F97316', archived: 0 }, { id: 'rent', name: 'Rent', type: 'expense', icon: '', color: '#B45309', archived: 0 }, { id: 'salary', name: 'Salary', type: 'income', icon: '', color: '#16A34A', archived: 0 }],
  accounts: [{ id: 'cash', name: 'Cash', kind: 'cash', openingBalance: 100000, archived: 0 }, { id: 'bank', name: 'Bank', kind: 'bank', openingBalance: 0, archived: 0 }],
  budgets: [{ id: 'b', period: 'monthly', categoryId: null, amount: 3000000, startDate: null, endDate: null }],
  txns: [
    tx('1', { amount: 500000, type: 'income', categoryId: 'salary', date: '2026-11-30', accountId: 'bank' }),
    tx('2', { amount: 6500000, type: 'income', categoryId: 'salary', date: '2026-12-01', accountId: 'bank' }),
    tx('3', { amount: 1250000, categoryId: 'rent', date: '2026-12-02', accountId: 'bank', description: 'House rent' }),
    tx('4', { amount: 86010, date: '2026-12-31', description: '=1+1 <b>&"x"', notes: 'नमस्ते' }),
    tx('5', { amount: 200000, type: 'transfer', categoryId: null, accountId: 'bank', toAccountId: 'cash' }),
    tx('6', { amount: 999, date: '2027-01-01' }),
  ],
};
const dec = { from: '2026-12-01', to: '2026-12-31' };

test('report figures are exact and limited to the period', () => {
  const r = buildReport(input, dec);
  expect(r.summary).toEqual({ income: 6500000, expense: 1336010, savings: 5163990 });
  expect(r.rows).toHaveLength(4);
  expect(r.daily).toHaveLength(31);
  expect(r.expenses.map((c) => [c.name, c.total, c.count])).toEqual([['Rent', 1250000, 1], ['Food', 86010, 1]]);
  expect(r.accounts).toEqual([
    { name: 'Cash', archived: false, opening: 100000, moneyIn: 200000, moneyOut: 86010, closing: 213990 },
    { name: 'Bank', archived: false, opening: 500000, moneyIn: 6500000, moneyOut: 1450000, closing: 5550000 },
  ]);
  expect(r.budgets[0]).toMatchObject({ spent: 1336010, remaining: 1663990 });
  expect(buildReport(input, { from: '2026-12-01', to: '2026-12-15' }).budgets).toHaveLength(0);
  expect(() => buildReport(input, { from: '2026-12-02', to: '2026-12-01' })).toThrow('start date');
});
test('PDF layout contains the data and escapes user text', () => {
  const html = reportHtml(buildReport(input, dec), 'INR');
  expect(html).toContain('₹51,639.90');
  expect(html).toContain('=1+1 &#60;b&#62;');
  expect(html).not.toContain('<b>&"x"');
  expect(reportHtml(buildReport(input, { from: '2025-01-01', to: '2025-01-31' }), 'INR')).toContain('No transactions');
});
test('Excel file has six sheets and never turns user text into formulas', () => {
  const files = unzipSync(excelReport(buildReport(input, dec), 'INR'));
  expect(Object.keys(files).filter((f) => f.startsWith('xl/worksheets/'))).toHaveLength(6);
  const rows = strFromU8(files['xl/worksheets/sheet2.xml']);
  expect(rows).toContain('t="inlineStr"><is><t xml:space="preserve">=1+1 &lt;b&gt;');
  expect(rows).not.toContain('<f>');
  expect([colName(0), colName(25), colName(26), serial('2026-12-01')]).toEqual(['A', 'Z', 'AA', 46357]);
});
test('base64 matches the standard encoding', () => {
  for (let n = 0; n < 40; n++) {
    const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 97 + n) % 256);
    expect(toBase64(bytes)).toBe(Buffer.from(bytes).toString('base64'));
  }
});
// Writes samples for checking with outside tools.
test('write sample files', () => {
  const dir = process.env.SAMPLE_DIR;
  if (!dir) return;
  const fs = require('node:fs');
  const names = ['Food', 'Groceries', 'Transport', 'Shopping', 'Rent', 'Utilities', 'Travel'];
  const categories = [...names.map((n, i) => ({ id: n, name: n, type: 'expense' as const, icon: '', color: ['#F97316', '#16A34A', '#0EA5E9', '#EC4899', '#B45309', '#EAB308', '#06B6D4'][i], archived: 0 })), input.categories[2]];
  const txns = [tx('s', { type: 'income', categoryId: 'salary', amount: 8500000, date: '2026-12-01', accountId: 'bank', description: 'December salary' }), tx('r', { categoryId: 'Rent', amount: 1800000, date: '2026-12-02', accountId: 'bank', description: 'House rent' }),
    ...Array.from({ length: 70 }, (_, i) => { const c = names[i % 4 === 0 ? 0 : i % 7]; return tx(`t${i}`, { categoryId: c, amount: 15000 + ((i * 7919) % 180000), date: `2026-12-${String((i % 28) + 1).padStart(2, '0')}`, description: `${c} purchase ${i + 1}`, accountId: i % 3 ? 'bank' : 'cash' }); })];
  const r = buildReport({ ...input, categories, txns }, dec);
  fs.writeFileSync(`${dir}/sample.xlsx`, excelReport(r, 'INR'));
  fs.writeFileSync(`${dir}/sample.html`, reportHtml(r, 'INR', new Date(2026, 11, 14)));
  fs.writeFileSync(`${dir}/expected.json`, JSON.stringify({ ...r.summary, n: r.rows.length, closing: r.accounts.map((a) => a.closing) }));
});
