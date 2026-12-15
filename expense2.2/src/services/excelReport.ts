import { CURRENCIES, Currency } from '../domain/money';
import { longDate } from '../domain/dates';
import type { Report } from '../domain/report';
import { buildXlsx, Cell, serial, Sheet, Style } from './xlsx';

const text = (v: string, s: Style = 'text'): Cell => ({ v, s });
const money = (minor: number, s: Style = 'money'): Cell => ({ v: minor / 100, s });
const date = (iso: string): Cell => ({ v: serial(iso), s: 'date' });
const head = (...names: string[]) => names.map((n) => text(n, 'header'));
const total = (col: string, first: number, last: number, minor: number): Cell =>
  ({ v: minor / 100, s: 'totalMoney', f: last >= first ? `SUBTOTAL(9,${col}${first}:${col}${last})` : '0' });
const label = (v: string) => text(v, 'totalLabel');

export function excelReport(r: Report, currency: Currency): Uint8Array {
  const n = r.rows.length, end = n + 1;
  const transactions: Sheet = {
    name: 'Transactions', freeze: 1, landscape: true, widths: [14, 8, 10, 16, 18, 18, 18, 16, 36, 36, 18], filter: n ? `A1:K${end}` : undefined,
    rows: [
      head('Date', 'Time', 'Type', 'Amount', 'Category', 'Account', 'To account', 'Payment method', 'Description', 'Notes', 'Family member'),
      ...r.rows.map((t) => [date(t.date), text(t.time), text(t.type), money(t.amount), text(t.category), text(t.account), text(t.toAccount), text(t.method), text(t.description), text(t.notes), text(t.member)]),
    ],
  };
  // Summary figures are live formulas over the Transactions sheet.
  const sum = (type: 'income' | 'expense', minor: number): Cell =>
    ({ v: minor / 100, s: 'money', f: n ? `SUMIFS(Transactions!D2:D${end},Transactions!C2:C${end},"${type}")` : '0' });
  const summary: Sheet = {
    name: 'Summary', widths: [28, 22],
    rows: [
      [text(`ExpenseFlow report: ${r.scopeName}`, 'title')],
      [text(`${longDate(r.range.from)} to ${longDate(r.range.to)} · ${currency}`, 'muted')],
      [],
      head('Measure', 'Value'),
      [text('Total income'), sum('income', r.summary.income)],
      [text('Total expenses'), sum('expense', r.summary.expense)],
      [label('Net savings'), { v: r.summary.savings / 100, s: 'totalMoney', f: 'B5-B6' }],
      [text('Savings rate'), r.savingsRate === null ? text('No income') : { v: r.savingsRate, s: 'percent', f: 'IF(B5=0,0,B7/B5)' }],
      [text('Average daily spending'), { v: r.averageDaily / 100, s: 'money', f: `ROUND(B6/${r.days},2)` }],
      [text('Highest spending day'), r.peak ? date(r.peak.date) : text('None')],
      [text('Amount on that day'), money(r.peak?.expense ?? 0)],
      [text('Transactions'), { v: n, s: 'integer' }],
      [text('Days covered'), { v: r.days, s: 'integer' }],
    ],
  };
  const categoryRows: Cell[][] = [head('Type', 'Category', 'Entries', 'Amount', 'Share of type')];
  for (const [type, list, sumType] of [['Expense', r.expenses, r.summary.expense], ['Income', r.incomes, r.summary.income]] as const) {
    if (!list.length) continue;
    const first = categoryRows.length + 1;
    for (const c of list) categoryRows.push([text(type), text(c.name), { v: c.count, s: 'integer' }, money(c.total), { v: c.share, s: 'percent' }]);
    categoryRows.push([label(`${type} total`), label(''), label(''), total('D', first, categoryRows.length, sumType), label('')], []);
  }
  const d = r.daily.length + 1;
  const daily: Sheet = {
    name: 'Daily', freeze: 1, widths: [16, 18, 18, 18],
    rows: [
      head('Date', 'Income', 'Expenses', 'Net'),
      ...r.daily.map((x, i) => [date(x.date), money(x.income), money(x.expense), { v: (x.income - x.expense) / 100, s: 'money', f: `B${i + 2}-C${i + 2}` } as Cell]),
      [label('Total'), total('B', 2, d, r.summary.income), total('C', 2, d, r.summary.expense), total('D', 2, d, r.summary.savings)],
    ],
  };
  const accounts: Sheet = {
    name: 'Accounts', freeze: 1, widths: [24, 18, 18, 18, 18],
    rows: [
      head('Account', 'Opening', 'Money in', 'Money out', 'Closing'),
      ...r.accounts.map((a, i) => [text(a.name), money(a.opening), money(a.moneyIn), money(a.moneyOut), { v: a.closing / 100, s: 'money', f: `B${i + 2}+C${i + 2}-D${i + 2}` } as Cell]),
      [text('Money in and out include transfers between your accounts.', 'muted')],
    ],
  };
  const budgets: Sheet = {
    name: 'Budgets', widths: [24, 18, 18, 18, 14],
    rows: [
      head('Budget', 'Limit', 'Spent', 'Remaining', 'Used'),
      ...r.budgets.map((b, i) => [text(b.name), money(b.limit), money(b.spent), { v: b.remaining / 100, s: 'money', f: `B${i + 2}-C${i + 2}` } as Cell, { v: b.used, s: 'percent', f: `C${i + 2}/B${i + 2}` } as Cell]),
      ...(r.budgets.length ? [] : [[text('No monthly budget applies to this period.', 'muted')]]),
    ],
  };
  const family: Sheet = {
    name: 'Family', freeze: 1, widths: [24, 18, 18, 18, 18, 18, 10],
    rows: [
      head('Member', 'Group', 'Income', 'Expenses', 'Net', 'Balance to date', 'Entries'),
      ...r.family.map((m, i) => [text(m.name), text(m.group), money(m.income), money(m.expense), { v: m.savings / 100, s: 'money', f: `C${i + 2}-D${i + 2}` } as Cell, money(m.balance), { v: m.count, s: 'integer' } as Cell]),
    ],
  };
  return buildXlsx([summary, transactions, { name: 'Categories', freeze: 1, widths: [18, 24, 10, 18, 16], rows: categoryRows }, daily,
    ...(r.family.length ? [family] : []), ...(r.personal ? [] : [accounts, budgets])], CURRENCIES[currency].symbol.trim());
}
