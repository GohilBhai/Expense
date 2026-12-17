import { z } from 'zod';
import type { Account, Budget, Category, Db, Member, Param, Recurring, Txn } from './types';
import { isValidDate, isValidTime, Range } from '../domain/dates';
import { occurrence, resumeCount } from '../domain/recurrence';
import { seed } from './schema';

export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

const amount = z.number().int().positive('Amount must be greater than zero').max(99_999_999_999);
const date = z.string().refine(isValidDate, 'Enter a valid date (YYYY-MM-DD)');
const text = z.string().max(500);

export const txnSchema = z.object({
  id: z.string().min(1), type: z.enum(['expense', 'income', 'transfer']), amount,
  categoryId: z.string().nullable(), accountId: z.string().min(1, 'Choose an account'), toAccountId: z.string().nullable(),
  description: text, notes: text, paymentMethod: text, date,
  time: z.string().refine(isValidTime, 'Enter a valid time (HH:MM)'),
  recurringId: z.string().nullable(), createdAt: z.string(), updatedAt: z.string(),
  memberId: z.string().nullable().default(null),
}).superRefine((t, ctx) => {
  if (t.type === 'transfer') {
    if (!t.toAccountId) ctx.addIssue({ code: 'custom', message: 'Choose a destination account' });
    else if (t.toAccountId === t.accountId) ctx.addIssue({ code: 'custom', message: 'Choose two different accounts' });
  } else if (!t.categoryId) ctx.addIssue({ code: 'custom', message: 'Category is required' });
});

const COLUMNS = {
  members: ['id', 'name', 'groupName', 'color', 'archived'],
  accounts: ['id', 'name', 'kind', 'openingBalance', 'archived'],
  categories: ['id', 'name', 'type', 'icon', 'color', 'archived'],
  recurring: ['id', 'type', 'amount', 'categoryId', 'accountId', 'toAccountId', 'description', 'paymentMethod', 'frequency', 'interval', 'startDate', 'count', 'active', 'memberId', 'endDate'],
  transactions: ['id', 'type', 'amount', 'categoryId', 'accountId', 'toAccountId', 'description', 'notes', 'paymentMethod', 'date', 'time', 'recurringId', 'createdAt', 'updatedAt', 'memberId'],
  budgets: ['id', 'period', 'categoryId', 'amount', 'startDate', 'endDate'],
  settings: ['key', 'value'],
} as const;
export type Table = keyof typeof COLUMNS;

/** Insert or update by primary key. (REPLACE is avoided: it deletes rows and breaks foreign keys.) */
export async function upsert(db: Db, table: Table, row: object, ignore = false) {
  const cols: readonly string[] = COLUMNS[table];
  const key = cols[0];
  const conflict = ignore ? 'DO NOTHING' : `(${key}) DO UPDATE SET ${cols.slice(1).map((c) => `${c}=excluded.${c}`).join(',')}`;
  await db.run(
    `INSERT INTO ${table} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')}) ON CONFLICT ${conflict}`,
    cols.map((c) => ((row as Record<string, Param>)[c] ?? null)),
  );
}

export async function saveTxn(db: Db, t: Txn) {
  const parsed = txnSchema.safeParse(t);
  if (!parsed.success) throw new Error(parsed.error.issues[0].message);
  await upsert(db, 'transactions', parsed.data);
}
export const deleteTxn = (db: Db, id: string) => db.run('DELETE FROM transactions WHERE id=?', [id]);

export const listTxns = (db: Db) => db.all<Txn>('SELECT * FROM transactions ORDER BY date DESC, time DESC, createdAt DESC');
export const listCategories = (db: Db) => db.all<Category>('SELECT * FROM categories ORDER BY name');
export const listAccounts = (db: Db) => db.all<Account>('SELECT * FROM accounts ORDER BY rowid');
export const listMembers = (db: Db) => db.all<Member>('SELECT * FROM members ORDER BY groupName, name');
/** Archived so their history stays; their recurring entries stop. */
export async function archiveMember(db: Db, id: string) {
  await db.transaction(async () => {
    await db.run('UPDATE members SET archived=1 WHERE id=?', [id]);
    await db.run('UPDATE recurring SET active=0 WHERE memberId=?', [id]);
  });
}
export const listBudgets = (db: Db) => db.all<Budget>('SELECT * FROM budgets ORDER BY rowid');
export const listRecurring = (db: Db) => db.all<Recurring>('SELECT * FROM recurring ORDER BY rowid');

/** Categories and accounts are archived, never deleted, so history stays intact. Their budgets are removed. */
export async function archiveCategory(db: Db, id: string) {
  await db.transaction(async () => {
    await db.run('UPDATE categories SET archived=1 WHERE id=?', [id]);
    await db.run('DELETE FROM budgets WHERE categoryId=?', [id]);
    await db.run('UPDATE recurring SET active=0 WHERE categoryId=?', [id]);
  });
}
export async function archiveAccount(db: Db, id: string) {
  await db.transaction(async () => {
    const [{ n }] = await db.all<{ n: number }>('SELECT COUNT(*) n FROM accounts WHERE archived=0');
    if (n <= 1) throw new Error('Keep at least one account');
    await db.run('UPDATE accounts SET archived=1 WHERE id=?', [id]);
    await db.run('UPDATE recurring SET active=0 WHERE accountId=? OR toAccountId=?', [id, id]);
  });
}

/** Creates every due occurrence once. Safe to call on each launch. */
export async function processRecurring(db: Db, upTo: string): Promise<number> {
  let made = 0;
  await db.transaction(async () => {
    for (const r of await db.all<Recurring>('SELECT * FROM recurring WHERE active=1')) {
      let n = r.count;
      for (let d = occurrence(r, n); d <= upTo && (!r.endDate || d <= r.endDate) && n - r.count < 1000; d = occurrence(r, ++n)) {
        const stamp = new Date().toISOString();
        await upsert(db, 'transactions', {
          ...r, id: `${r.id}@${d}`, notes: '', date: d, time: '09:00', recurringId: r.id, createdAt: stamp, updatedAt: stamp,
        }, true);
        made++;
      }
      if (n !== r.count) await db.run('UPDATE recurring SET count=? WHERE id=?', [n, r.id]);
    }
  });
  return made;
}

export const recurringSchema = z.object({
  id: z.string().min(1), type: z.enum(['expense', 'income', 'transfer']), amount,
  categoryId: z.string().nullable(), accountId: z.string().min(1, 'Choose an account'), toAccountId: z.string().nullable(),
  description: text, paymentMethod: text, frequency: z.enum(['daily', 'weekly', 'monthly', 'yearly']),
  interval: z.number().int().min(1).max(365), startDate: date, count: z.number().int().min(0), active: z.number(),
  memberId: z.string().nullable().default(null), endDate: date.nullable().default(null),
}).superRefine((r, ctx) => {
  if (r.type === 'transfer') {
    if (!r.toAccountId) ctx.addIssue({ code: 'custom', message: 'Choose a destination account' });
    else if (r.toAccountId === r.accountId) ctx.addIssue({ code: 'custom', message: 'Choose two different accounts' });
  } else if (!r.categoryId) ctx.addIssue({ code: 'custom', message: 'Category is required' });
});

/** Saves a repeating entry, then records anything already due. Edits only affect entries not yet recorded. */
export async function saveRecurring(db: Db, r: Recurring, upTo: string) {
  const parsed = recurringSchema.safeParse(r);
  if (!parsed.success) throw new Error(parsed.error.issues[0].message);
  const rule = parsed.data;
  if (rule.endDate && rule.endDate < occurrence(rule, rule.count)) throw new Error('The end date must be on or after the next date.');
  await upsert(db, 'recurring', rule);
  await processRecurring(db, upTo);
}
export async function setRecurringActive(db: Db, id: string, active: boolean, today: string) {
  const r = (await db.all<Recurring>('SELECT * FROM recurring WHERE id=?', [id]))[0];
  if (!r) return;
  await db.run('UPDATE recurring SET active=?, count=? WHERE id=?', [active ? 1 : 0, active ? resumeCount(r, today) : r.count, id]);
}
export const skipRecurring = (db: Db, id: string) => db.run('UPDATE recurring SET count=count+1 WHERE id=?', [id]);
/** Removes the rule only. Entries it already recorded stay, as ordinary transactions. */
export async function deleteRecurring(db: Db, id: string) {
  await db.transaction(async () => {
    await db.run('UPDATE transactions SET recurringId=NULL WHERE recurringId=?', [id]);
    await db.run('DELETE FROM recurring WHERE id=?', [id]);
  });
}

export async function getSettings(db: Db): Promise<Record<string, string>> {
  const rows = await db.all<{ key: string; value: string }>('SELECT * FROM settings');
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}
export const setSetting = (db: Db, key: string, value: string) => upsert(db, 'settings', { key, value });

export async function wipe(db: Db) {
  await db.transaction(async () => {
    for (const t of ['transactions', 'recurring', 'budgets', 'categories', 'accounts', 'members', 'settings', 'notifications'])
      await db.run(`DELETE FROM ${t}`);
    await seed(db);
  });
}

export const inRange = (t: Txn, r: Range) => t.date >= r.from && t.date <= r.to;
