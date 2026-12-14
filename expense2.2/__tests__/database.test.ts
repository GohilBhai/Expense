import { nodeDb } from './nodeDb';
import { migrate } from '../src/db/schema';
import * as repo from '../src/db/repo';
import { createBackup, restoreBackup, toCsv } from '../src/services/backup';
import { accountBalances, totals } from '../src/domain/calc';
import { applyFilters, emptyFilters } from '../src/domain/filters';
import type { Db, Txn } from '../src/db/types';
const fs = require('node:fs');
const os = require('node:os');
import * as path from 'path';

const tx = (p: Partial<Txn> = {}): Txn => ({ id: repo.newId(), type: 'expense', amount: 25000, categoryId: 'food', accountId: 'cash', toAccountId: null, description: 'Lunch', notes: '', paymentMethod: 'UPI', date: '2026-12-01', time: '13:00', recurringId: null, createdAt: 'c', updatedAt: 'u', ...p });
let db: Db;
beforeEach(async () => { db = nodeDb(); await migrate(db); });
const bank = () => repo.upsert(db, 'accounts', { id: 'bank', name: 'Bank', kind: 'bank', openingBalance: 100000, archived: 0 });

test('add, edit and delete expense and income', async () => {
  const e = tx(); const i = tx({ type: 'income', categoryId: 'salary', amount: 900000 });
  await repo.saveTxn(db, e); await repo.saveTxn(db, i);
  await repo.saveTxn(db, { ...e, amount: 30000 });
  await repo.saveTxn(db, { ...i, amount: 950000 });
  expect(totals(await repo.listTxns(db))).toEqual({ income: 950000, expense: 30000, savings: 920000 });
  await repo.deleteTxn(db, e.id); await repo.deleteTxn(db, i.id);
  expect(await repo.listTxns(db)).toHaveLength(0);
});
test('rejects invalid records', async () => {
  await expect(repo.saveTxn(db, tx({ amount: 0 }))).rejects.toThrow('greater than zero');
  await expect(repo.saveTxn(db, tx({ categoryId: null }))).rejects.toThrow('Category');
  await expect(repo.saveTxn(db, tx({ date: '2026-13-01' }))).rejects.toThrow('date');
  await expect(repo.saveTxn(db, tx({ accountId: 'missing' }))).rejects.toThrow();
  await expect(repo.saveTxn(db, tx({ type: 'transfer', categoryId: null, toAccountId: 'cash' }))).rejects.toThrow('different');
});
test('transfer moves balances only', async () => {
  await bank();
  await repo.saveTxn(db, tx({ type: 'transfer', categoryId: null, accountId: 'bank', toAccountId: 'cash', amount: 40000 }));
  const list = await repo.listTxns(db);
  expect(accountBalances(await repo.listAccounts(db), list)).toEqual({ cash: 40000, bank: 60000 });
  expect(totals(list)).toEqual({ income: 0, expense: 0, savings: 0 });
});
test('SQL injection text is stored literally', async () => {
  const evil = "'); DROP TABLE transactions;--";
  await repo.saveTxn(db, tx({ description: evil }));
  expect((await repo.listTxns(db))[0].description).toBe(evil);
});
test('archiving a category keeps history', async () => {
  await repo.saveTxn(db, tx());
  await repo.upsert(db, 'budgets', { id: 'b', period: 'monthly', categoryId: 'food', amount: 100, startDate: null, endDate: null });
  await repo.archiveCategory(db, 'food');
  expect(await repo.listTxns(db)).toHaveLength(1);
  expect(await repo.listBudgets(db)).toHaveLength(0);
});
test('recurring entries are generated once, even after restart or deletion', async () => {
  await repo.upsert(db, 'recurring', { id: 'r', type: 'expense', amount: 1500000, categoryId: 'rent', accountId: 'cash', toAccountId: null, description: 'Rent', paymentMethod: 'UPI', frequency: 'monthly', interval: 1, startDate: '2026-10-05', count: 0, active: 1 });
  expect(await repo.processRecurring(db, '2026-12-12')).toBe(3);
  expect(await repo.processRecurring(db, '2026-12-12')).toBe(0);
  await repo.deleteTxn(db, 'r@2026-12-05');
  await repo.processRecurring(db, '2026-12-12');
  expect(await repo.listTxns(db)).toHaveLength(2);
});
test('data persists after reopening the database file', async () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ef-')), 'a.db');
  const first = nodeDb(file); await migrate(first); await repo.saveTxn(first, tx()); first.close();
  const second = nodeDb(file); await migrate(second);
  expect(await repo.listTxns(second)).toHaveLength(1);
  expect(await repo.listCategories(second)).toHaveLength(22);
});
test('search and filters', async () => {
  await repo.saveTxn(db, tx({ description: 'Lunch', amount: 25000 }));
  await repo.saveTxn(db, tx({ description: 'Metro', categoryId: 'transport', amount: 6000, date: '2026-11-01' }));
  const list = await repo.listTxns(db), cats = await repo.listCategories(db);
  const run = (p: object) => applyFilters(list, cats, { ...emptyFilters, ...p }).map((t) => t.description);
  expect(run({ query: 'transport' })).toEqual(['Metro']);
  expect(run({ query: '250' })).toEqual(['Lunch']);
  expect(run({ from: '2026-12-01' })).toEqual(['Lunch']);
  expect(run({ max: '100' })).toEqual(['Metro']);
  expect(run({ sort: 'low' })).toEqual(['Metro', 'Lunch']);
});
test('backup restores exactly, merge adds no duplicates, bad files change nothing', async () => {
  await bank(); await repo.saveTxn(db, tx()); await repo.setSetting(db, 'currency', 'AED');
  const json = await createBackup(db);
  await restoreBackup(db, json, 'merge');
  expect(await repo.listTxns(db)).toHaveLength(1);
  await repo.wipe(db);
  expect(await repo.listTxns(db)).toHaveLength(0);
  await restoreBackup(db, json, 'replace');
  expect(await createBackup(db)).toBe(json);
  await expect(restoreBackup(db, '{oops', 'replace')).rejects.toThrow('JSON');
  await expect(restoreBackup(db, json.replace('"amount":25000', '"amount":-1'), 'replace')).rejects.toThrow('Nothing was changed');
  const orphan = JSON.parse(json); orphan.transactions[0].accountId = 'ghost';
  await expect(restoreBackup(db, JSON.stringify(orphan), 'replace')).rejects.toThrow();
  expect(await createBackup(db)).toBe(json);
});
test('CSV neutralises formulas and quotes', async () => {
  const csv = toCsv([tx({ description: '=HYPERLINK("x")' })], await repo.listCategories(db), await repo.listAccounts(db));
  expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
  expect(csv).toContain(',250.00,');
});
