import { nodeDb } from './nodeDb';
import { migrate } from '../src/db/schema';
import * as repo from '../src/db/repo';
import { createBackup, restoreBackup } from '../src/services/backup';
import { scopeTxns, validScope } from '../src/domain/accountScope';
import { accountBalances, totals } from '../src/domain/calc';
import { nextDue, statusOf, upcoming, resumeCount, reschedule, perMonth } from '../src/domain/recurrence';
import type { Db, Recurring, Txn } from '../src/db/types';

const tx = (id: string, p: Partial<Txn> = {}): Txn => ({ id, type: 'expense', amount: 10000, categoryId: 'food', accountId: 'cash', toAccountId: null, description: id, notes: '', paymentMethod: 'UPI', date: '2026-12-05', time: '10:00', recurringId: null, createdAt: id, updatedAt: id, ...p });
const rule = (p: Partial<Recurring> = {}): Recurring => ({ id: 'r', type: 'expense', amount: 50000, categoryId: 'rent', accountId: 'cash', toAccountId: null, description: 'Rent', paymentMethod: 'UPI', frequency: 'monthly', interval: 1, startDate: '2026-10-05', count: 0, active: 1, endDate: null, ...p });
let db: Db;
beforeEach(async () => { db = nodeDb(); await migrate(db); await repo.upsert(db, 'accounts', { id: 'bank', name: 'Bank', kind: 'bank', openingBalance: 100000, archived: 0 }); });

test('account scope keeps each account separate', () => {
  const list = [tx('a'), tx('b', { accountId: 'bank' }), tx('t', { type: 'transfer', categoryId: null, accountId: 'bank', toAccountId: 'cash' })];
  expect(scopeTxns(list, '').length).toBe(3);
  expect(scopeTxns(list, 'cash').map((x) => x.id)).toEqual(['a', 't']);
  expect(totals(scopeTxns(list, 'bank')).expense).toBe(10000);
  expect(validScope([{ id: 'cash', archived: 0 }, { id: 'bank', archived: 1 }] as any, 'bank')).toBe('');
  expect(validScope([{ id: 'cash', archived: 0 }] as any, 'cash')).toBe('cash');
});

test('recurrence helpers', () => {
  const r = rule();
  expect(nextDue(r)).toBe('2026-10-05');
  expect(upcoming(r, 3)).toEqual(['2026-10-05', '2026-11-05', '2026-12-05']);
  expect(statusOf(r)).toBe('active');
  expect(statusOf({ ...r, active: 0 })).toBe('paused');
  expect(statusOf({ ...r, endDate: '2026-09-01' })).toBe('ended');
  expect(resumeCount({ ...r, active: 0 }, '2026-12-17')).toBe(3);
  expect(perMonth(rule({ frequency: 'yearly', amount: 120000 }))).toBe(10000);
  const moved = reschedule(r, { frequency: 'monthly', interval: 1, nextDate: '2027-01-10' });
  expect(moved.startDate).toBe('2027-01-10'); expect(moved.count).toBe(0);
});

test('recurring stops at end date, can pause, skip, resume and delete', async () => {
  await repo.saveRecurring(db, rule({ endDate: '2026-11-30' }), '2026-12-17');
  expect((await repo.listTxns(db)).map((x) => x.date).sort()).toEqual(['2026-10-05', '2026-11-05']);
  await expect(repo.saveRecurring(db, rule({ id: 'bad', startDate: '2026-12-20', endDate: '2026-12-01' }), '2026-12-17')).rejects.toThrow();
  await repo.saveRecurring(db, rule({ id: 'p', startDate: '2026-12-20' }), '2026-12-17');
  await repo.skipRecurring(db, 'p');
  expect((await repo.listRecurring(db)).find((x) => x.id === 'p')!.count).toBe(1);
  await repo.setRecurringActive(db, 'p', false, '2026-12-17');
  await repo.setRecurringActive(db, 'p', true, '2026-12-17');
  expect(await repo.processRecurring(db, '2026-12-17')).toBe(0);
  await repo.deleteRecurring(db, 'r');
  expect((await repo.listRecurring(db)).some((x) => x.id === 'r')).toBe(false);
  expect((await repo.listTxns(db)).filter((x) => x.description === 'Rent').length).toBe(2);
});

test('backup round trip keeps endDate; old backups without it restore', async () => {
  await repo.saveRecurring(db, rule({ endDate: '2027-03-01', startDate: '2027-01-05' }), '2026-12-17');
  const b = await createBackup(db);
  const db2 = nodeDb(); await migrate(db2);
  await restoreBackup(db2, b, 'replace');
  expect((await repo.listRecurring(db2))[0].endDate).toBe('2027-03-01');
  const old = JSON.parse(b); for (const r of old.recurring) delete r.endDate;
  const db3 = nodeDb(); await migrate(db3);
  await restoreBackup(db3, JSON.stringify(old), 'replace');
  expect((await repo.listRecurring(db3))[0].endDate ?? null).toBeNull();
  expect(accountBalances(await repo.listAccounts(db3), [])).toBeTruthy();
});

import { applyFilters, emptyFilters } from '../src/domain/filters';
test('history filters combine correctly', () => {
  const cats = [{ id: 'food', name: 'Food', type: 'expense', icon: '', color: '', archived: 0 }] as any;
  const list = [tx('a', { date: '2026-12-10', amount: 500 }), tx('b', { date: '2026-11-10', amount: 5000, type: 'income', accountId: 'bank' }), tx('c', { date: '2026-12-12', amount: 9000, paymentMethod: 'Cash' })];
  const f = (p: any) => applyFilters(list, cats, { ...emptyFilters, ...p }).map((x) => x.id);
  expect(f({ type: 'income' })).toEqual(['b']);
  expect(f({ from: '2026-12-01', to: '2026-12-31' })).toEqual(['a', 'c']);
  expect(f({ accountId: 'bank' })).toEqual(['b']);
  expect(f({ method: 'Cash' })).toEqual(['c']);
  expect(f({ min: '4', max: '6' })).toEqual(['a']);
  expect(f({ query: 'food' })).toEqual(['a', 'b', 'c']);
  expect(f({ sort: 'high' })).toEqual(['c', 'b', 'a']);
  expect(f({ min: '90', max: '10' })).toEqual([]);
});
