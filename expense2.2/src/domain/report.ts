/** One source of truth for both the PDF and the Excel report. All amounts are integer minor units. */
import type { Account, Budget, Category, Member, Txn } from '../db/types';
import { accountBalances, byCategory, totals } from './calc';
import { everyone, inScope, memberSummaries, SELF } from './family';
import { addDays, daysIn, isValidDate, monthRange, Range } from './dates';

export interface ReportInput { txns: Txn[]; categories: Category[]; accounts: Account[]; budgets: Budget[]; startDay: number; members?: Member[]; ownerName?: string; scope?: string; accountName?: string }

export const MAX_PERIODS = 36;

/** Financial months for the chosen month starts: sorted, no repeats. */
export function monthRanges(starts: string[], startDay: number): Range[] {
  const seen = new Set<string>();
  const out: Range[] = [];
  for (const s of [...starts].sort()) {
    const r = monthRange(s, startDay);
    if (!seen.has(r.from)) { seen.add(r.from); out.push(r); }
  }
  return out.sort((a, b) => a.from.localeCompare(b.from));
}

/** Cuts a date range into financial months, clipped to the range so no day is repeated or lost. */
export function splitRange(range: Range, startDay: number): Range[] {
  const out: Range[] = [];
  let cur = range.from;
  while (cur <= range.to && out.length <= MAX_PERIODS) {
    const to = monthRange(cur, startDay).to;
    const seg = { from: cur, to: to < range.to ? to : range.to };
    out.push(seg);
    cur = addDays(seg.to, 1);
  }
  return out;
}

export function buildReport(input: ReportInput, range: Range) {
  const { categories, startDay, members = [], scope = '' } = input;
  const people = everyone(members, input.ownerName);
  // 'family' is the household report organised by member.
  const personal = scope !== '' && scope !== 'family';
  const txns = personal ? inScope(input.txns, scope, people) : input.txns;
  // Accounts and budgets belong to the household, so a single person's report omits them.
  const accounts = personal ? [] : input.accounts;
  const budgets = personal ? [] : input.budgets;
  const person = new Map(people.map((m) => [m.id, m.name]));
  const scopeName = !scope ? 'Overall' : scope === 'family' ? 'Family' : scope.startsWith('group:') ? scope.slice(6) : person.get(scope) ?? 'Member';
  if (!isValidDate(range.from) || !isValidDate(range.to) || range.from > range.to) throw new Error('Choose a start date on or before the end date.');
  if (daysIn(range) > 3660) throw new Error('Choose a period of ten years or less.');
  const cat = new Map(categories.map((c) => [c.id, c]));
  const acc = new Map(accounts.map((a) => [a.id, a.name]));
  const inside = txns.filter((t) => t.date >= range.from && t.date <= range.to)
    .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time) || a.createdAt.localeCompare(b.createdAt));
  const summary = totals(inside);

  const group = (type: 'expense' | 'income') => byCategory(inside, range, type).map((c) => ({
    name: cat.get(c.categoryId)?.name ?? 'Unknown', color: cat.get(c.categoryId)?.color ?? '#64748B',
    total: c.total, count: inside.filter((t) => t.type === type && t.categoryId === c.categoryId).length,
    share: c.total / summary[type],
  }));

  const byDay = new Map<string, { income: number; expense: number }>();
  for (const t of inside) {
    if (t.type === 'transfer') continue;
    const d = byDay.get(t.date) ?? { income: 0, expense: 0 };
    d[t.type] += t.amount;
    byDay.set(t.date, d);
  }
  const days = daysIn(range);
  const daily = Array.from({ length: days }, (_, i) => {
    const date = addDays(range.from, i);
    return { date, ...(byDay.get(date) ?? { income: 0, expense: 0 }) };
  });

  const opening = accountBalances(accounts, txns, addDays(range.from, -1));
  const closing = accountBalances(accounts, txns, range.to);
  const accountRows = accounts.map((a) => {
    let moneyIn = 0, moneyOut = 0;
    for (const t of inside) {
      if (t.accountId === a.id) { if (t.type === 'income') moneyIn += t.amount; else moneyOut += t.amount; }
      if (t.toAccountId === a.id) moneyIn += t.amount;
    }
    return { name: a.name, archived: !!a.archived, opening: opening[a.id], moneyIn, moneyOut, closing: closing[a.id] };
  }).filter((a) => !a.archived || a.moneyIn || a.moneyOut || a.closing);

  // A budget is only comparable when the report covers exactly its period.
  const month = monthRange(range.from, startDay);
  const isMonth = month.from === range.from && month.to === range.to;
  const budgetRows = budgets.filter((b) => (b.period === 'monthly' && isMonth) || (b.period === 'custom' && b.startDate === range.from && b.endDate === range.to))
    .map((b) => {
      const spent = inside.reduce((n, t) => (t.type === 'expense' && (!b.categoryId || t.categoryId === b.categoryId) ? n + t.amount : n), 0);
      return { name: b.categoryId ? cat.get(b.categoryId)?.name ?? 'Unknown' : 'Overall', limit: b.amount, spent, remaining: b.amount - spent, used: spent / b.amount };
    });

  const rows = inside.map((t) => ({
    date: t.date, time: t.time, type: t.type, amount: t.amount,
    category: t.categoryId ? cat.get(t.categoryId)?.name ?? 'Unknown' : '',
    account: acc.get(t.accountId) ?? '', toAccount: t.toAccountId ? acc.get(t.toAccountId) ?? '' : '',
    member: person.get(t.memberId ?? SELF) ?? 'Unknown',
    method: t.type === 'transfer' ? '' : t.paymentMethod, description: t.description, notes: t.notes,
  }));

  const family = members.length && (!personal || scope.startsWith('group:'))
    ? memberSummaries(txns, scope.startsWith('group:') ? people.filter((m) => m.groupName === scope.slice(6)) : people, range).map((x) => ({
      name: x.member.name, group: x.member.groupName, income: x.income, expense: x.expense, savings: x.savings, balance: x.balance, count: x.count,
      categories: byCategory(inside.filter((t) => (t.memberId ?? SELF) === x.member.id), range).map((c) => ({ name: cat.get(c.categoryId)?.name ?? 'Unknown', total: c.total })),
    }))
    : [];

  const spendingDays = daily.filter((d) => d.expense > 0);
  return {
    owner: input.ownerName ?? '', accountName: input.accountName ?? '', scope, scopeName, personal, family, range, days, summary, rows, daily, accounts: accountRows, budgets: budgetRows,
    expenses: group('expense'), incomes: group('income'),
    averageDaily: Math.round(summary.expense / days),
    savingsRate: summary.income ? summary.savings / summary.income : null,
    peak: spendingDays.length ? spendingDays.reduce((a, b) => (b.expense > a.expense ? b : a)) : null,
  };
}
export type Report = ReturnType<typeof buildReport>;
