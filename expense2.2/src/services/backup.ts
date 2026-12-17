import { z } from 'zod';
import type { Account, Category, Db, Txn } from '../db/types';
import { listAccounts, listBudgets, listMembers, listCategories, listRecurring, listTxns, Table, txnSchema, upsert, getSettings } from '../db/repo';
import { toDecimal } from '../domain/money';
import { isValidDate } from '../domain/dates';
import { seed } from '../db/schema';

const id = z.string().min(1).max(200);
const int = z.number().int().safe();
const flag = z.union([z.literal(0), z.literal(1)]);
const day = z.string().refine(isValidDate);
const type = z.enum(['expense', 'income', 'transfer']);

const backupSchema = z.object({
  app: z.literal('ExpenseFlow'),
  version: z.literal(1),
  members: z.array(z.object({ id, name: z.string().min(1), groupName: z.string(), color: z.string().regex(/^#[0-9a-fA-F]{6}$/), archived: flag })).default([]),
  accounts: z.array(z.object({ id, name: z.string().min(1), kind: z.enum(['cash', 'bank', 'savings', 'credit', 'debit', 'wallet']), openingBalance: int, archived: flag })),
  categories: z.array(z.object({ id, name: z.string().min(1), type: z.enum(['expense', 'income']), icon: z.string(), color: z.string().regex(/^#[0-9a-fA-F]{6}$/), archived: flag })),
  recurring: z.array(z.object({ id, type, amount: int.positive(), categoryId: id.nullable(), accountId: id, toAccountId: id.nullable(), description: z.string(), paymentMethod: z.string(), frequency: z.enum(['daily', 'weekly', 'monthly', 'yearly']), interval: int.positive(), startDate: day, count: int.min(0), active: flag, memberId: id.nullable().default(null), endDate: day.nullable().default(null) })),
  transactions: z.array(txnSchema),
  budgets: z.array(z.object({ id, period: z.enum(['monthly', 'weekly', 'custom']), categoryId: id.nullable(), amount: int.positive(), startDate: day.nullable(), endDate: day.nullable() })
    .refine((b) => b.period !== 'custom' || (!!b.startDate && !!b.endDate && b.startDate <= b.endDate))),
  settings: z.record(z.string(), z.string()),
});

export async function createBackup(db: Db): Promise<string> {
  return JSON.stringify({
    app: 'ExpenseFlow', version: 1,
    members: await listMembers(db), accounts: await listAccounts(db), categories: await listCategories(db), recurring: await listRecurring(db),
    transactions: await listTxns(db), budgets: await listBudgets(db), settings: await getSettings(db),
  });
}

export function parseBackup(json: string) {
  let raw: unknown;
  try { raw = JSON.parse(json); } catch { throw new Error('This file is not valid JSON'); }
  const r = backupSchema.safeParse(raw);
  if (!r.success) throw new Error('This is not a valid ExpenseFlow backup. Nothing was changed.');
  return r.data;
}

/** merge keeps existing records (matched by id); replace swaps everything. Atomic either way. */
export async function restoreBackup(db: Db, json: string, mode: 'merge' | 'replace') {
  const data = parseBackup(json);
  await db.transaction(async () => {
    if (mode === 'replace')
      for (const t of ['transactions', 'recurring', 'budgets', 'categories', 'accounts', 'members', 'settings', 'notifications'])
        await db.run(`DELETE FROM ${t}`);
    const tables: [Table, object[]][] = [
      ['members', data.members], ['accounts', data.accounts], ['categories', data.categories], ['recurring', data.recurring],
      ['transactions', data.transactions], ['budgets', data.budgets],
      ['settings', Object.entries(data.settings).map(([key, value]) => ({ key, value }))],
    ];
    for (const [table, rows] of tables) for (const row of rows) await upsert(db, table, row, mode === 'merge');
    await seed(db);
  });
}

/** Quotes every cell and neutralises spreadsheet formula injection. */
const cell = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;

export function toCsv(txns: Txn[], categories: Category[], accounts: Account[], members: { id: string; name: string }[] = []): string {
  const name = (list: { id: string; name: string }[], i: string | null) => list.find((x) => x.id === i)?.name ?? '';
  const head = 'Date,Time,Type,Amount,Category,Account,To account,Payment method,Description,Notes,Family member';
  const rows = txns.map((t) => [t.date, t.time, t.type].map(cell).concat(toDecimal(t.amount),
    [name(categories, t.categoryId), name(accounts, t.accountId), name(accounts, t.toAccountId), t.paymentMethod, t.description, t.notes, name(members, t.memberId ?? null) || 'Myself'].map(cell)).join(','));
  return [head, ...rows].join('\n');
}
