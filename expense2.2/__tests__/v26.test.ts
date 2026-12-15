import { buildReport, MAX_PERIODS, monthRanges, ReportInput, splitRange } from '../src/domain/report';
import { multiReportHtml, reportHtml } from '../src/services/report';
import { cleanEmoji, EMOJI_PALETTE, ICON_LIBRARY, isEmojiIcon } from '../src/domain/icons';
import type { Txn } from '../src/db/types';

const glyphs = require('@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/Ionicons.json');
const tx = (id: string, p: Partial<Txn>): Txn => ({ id, type: 'expense', amount: 100, categoryId: 'food', accountId: 'cash', toAccountId: null, description: '', notes: '', paymentMethod: 'UPI', date: '2026-12-05', time: '10:00', recurringId: null, createdAt: id, updatedAt: id, ...p });
const dates = ['2026-09-03', '2026-09-30', '2026-10-01', '2026-11-15', '2026-11-30', '2026-12-01', '2026-12-31', '2027-01-02'];
const input: ReportInput = {
  startDay: 1, ownerName: "Anil O'Brien & <Sons> नमस्ते",
  categories: [{ id: 'food', name: 'Food', type: 'expense', icon: '🍕', color: '#F97316', archived: 0 }, { id: 'sal', name: 'Salary', type: 'income', icon: 'cash', color: '#16A34A', archived: 0 }],
  accounts: [{ id: 'cash', name: 'Cash', kind: 'cash', openingBalance: 0, archived: 0 }], budgets: [],
  txns: dates.flatMap((d, i) => [tx(`e${i}`, { date: d, amount: 1000 + i, description: `Spend ${i}` }), tx(`i${i}`, { date: d, type: 'income', categoryId: 'sal', amount: 50000 })]),
};

test('every built-in icon exists in Ionicons and emoji are recognised', () => {
  for (const i of ICON_LIBRARY) expect(glyphs[i]).toBeDefined();
  expect(new Set(ICON_LIBRARY).size).toBe(ICON_LIBRARY.length);
  expect(ICON_LIBRARY.some(isEmojiIcon)).toBe(false);
  for (const e of EMOJI_PALETTE) expect(cleanEmoji(e)).toBe(e);
});
test('emoji input keeps the first emoji only, never letters or digits', () => {
  expect(cleanEmoji(' 🙂 ')).toBe('🙂');
  expect(cleanEmoji('abc🍕x')).toBe('🍕');
  expect(cleanEmoji('🍕🍔')).toBe('🍕');
  expect(cleanEmoji('👨‍👩‍👧')).toBe('👨‍👩‍👧');
  expect(cleanEmoji('👍🏽')).toBe('👍🏽');
  expect(cleanEmoji('🇮🇳🇺🇸')).toBe('🇮🇳');
  expect(cleanEmoji('')).toBe('');
  expect(cleanEmoji('abc 123')).toBe('');
});
test('months are sorted, de-duplicated, and a range splits without losing a day', () => {
  expect(monthRanges(['2026-12-01', '2026-10-01', '2026-12-15'], 1).map((r) => r.from)).toEqual(['2026-10-01', '2026-12-01']);
  const parts = splitRange({ from: '2026-09-15', to: '2026-12-10' }, 1);
  expect(parts.map((p) => [p.from, p.to])).toEqual([['2026-09-15', '2026-09-30'], ['2026-10-01', '2026-10-31'], ['2026-11-01', '2026-11-30'], ['2026-12-01', '2026-12-10']]);
  expect(splitRange({ from: '2026-01-05', to: '2026-12-31' }, 5).at(-1)!.to).toBe('2026-12-31');
  expect(splitRange({ from: '2000-01-01', to: '2026-12-31' }, 1).length).toBeGreaterThan(MAX_PERIODS);
});
test('multi-month PDF includes every record, month by month, with exact totals', () => {
  const months = monthRanges(['2026-09-01', '2026-10-01', '2026-11-01', '2026-12-01'], 1);
  const reports = months.map((m) => buildReport(input, m));
  const html = multiReportHtml(reports, 'INR', new Date(2026, 11, 15));
  const inMonths = input.txns.filter((t) => t.date >= '2026-09-01' && t.date <= '2026-12-31');
  expect(reports.reduce((n, r) => n + r.rows.length, 0)).toBe(inMonths.length);
  for (const t of inMonths.filter((x) => x.type === 'expense')) expect(html).toContain(t.description);
  expect(html).not.toContain('Spend 7');
  for (const label of ['Sep 2026', 'Oct 2026', 'Nov 2026', 'Dec 2026']) expect(html).toContain(label);
  expect(html.match(/class="month"/g)).toHaveLength(4);
  expect(html).toContain('4-month');
  const income = inMonths.filter((t) => t.type === 'income').reduce((n, t) => n + t.amount, 0);
  expect(reports.reduce((n, r) => n + r.summary.income, 0)).toBe(income);
});
test('PDF shows the name exactly as entered, escaped but unchanged', () => {
  const r = buildReport(input, { from: '2026-12-01', to: '2026-12-31' });
  const html = reportHtml(r, 'INR');
  const shown = html.match(/Prepared for <b>(.*?)<\/b>/)![1];
  const decoded = shown.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
  expect(decoded).toBe(input.ownerName);
  expect(reportHtml(buildReport({ ...input, ownerName: '' }, { from: '2026-12-01', to: '2026-12-31' }), 'INR')).not.toContain('Prepared for');
  expect(multiReportHtml([r], 'INR')).toContain('Prepared for');
});
test('an empty month in the selection still gets its own section', () => {
  const html = multiReportHtml([buildReport(input, { from: '2025-01-01', to: '2025-01-31' }), buildReport(input, { from: '2026-12-01', to: '2026-12-31' })], 'INR');
  expect(html).toContain('No transactions were recorded');
  expect(html.match(/class="month"/g)).toHaveLength(2);
});
