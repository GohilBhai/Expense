import { nodeDb } from './nodeDb';
import { migrate, MIGRATIONS } from '../src/db/schema';
import * as repo from '../src/db/repo';
import { createBackup, restoreBackup } from '../src/services/backup';
import { buildReport } from '../src/domain/report';
import { inScope, memberSummaries, everyone } from '../src/domain/family';
import { reportHtml } from '../src/services/report';
import { excelReport } from '../src/services/excelReport';
import { unzipSync, strFromU8 } from 'fflate';
import type { Txn } from '../src/db/types';

const tx = (id: string, p: Partial<Txn> = {}): Txn => ({ id, type: 'expense', amount: 10000, categoryId: 'food', accountId: 'cash', toAccountId: null, description: id, notes: '', paymentMethod: 'UPI', date: '2026-12-05', time: '10:00', recurringId: null, createdAt: id, updatedAt: id, ...p });
const dec = { from: '2026-12-01', to: '2026-12-31' };

async function family() {
  const db = nodeDb();
  await migrate(db);
  await repo.upsert(db, 'members', { id: 'asha', name: 'Asha', groupName: 'Parents', color: '#0B6E78', archived: 0 });
  await repo.saveTxn(db, tx('mine'));
  await repo.saveTxn(db, tx('hers', { memberId: 'asha', amount: 25000 }));
  await repo.saveTxn(db, tx('pay', { memberId: 'asha', type: 'income', categoryId: 'salary', amount: 100000 }));
  await repo.saveTxn(db, tx('old', { memberId: 'asha', date: '2026-11-01', amount: 5000 }));
  return db;
}
const state = async (db: any) => ({ txns: await repo.listTxns(db), categories: await repo.listCategories(db), accounts: await repo.listAccounts(db), budgets: [], members: await repo.listMembers(db), startDay: 1 });

test('upgrading a version 1 database keeps every record', async () => {
  const db = nodeDb();
  await db.exec(MIGRATIONS[0]);
  await db.exec('PRAGMA user_version = 1');
  await db.run("INSERT INTO accounts (id,name,kind) VALUES ('cash','Cash','cash')");
  await db.run("INSERT INTO categories VALUES ('food','Food','expense','x','#000000',0)");
  await db.run("INSERT INTO transactions VALUES ('t','expense',500,'food','cash',NULL,'kept','','UPI','2026-01-01','10:00',NULL,'c','u')");
  await migrate(db);
  expect(await repo.listTxns(db)).toMatchObject([{ id: 't', amount: 500, memberId: null }]);
});

test('individual, group and combined figures add up', async () => {
  const s = await state(await family());
  const people = everyone(s.members);
  const sums = memberSummaries(s.txns, people, dec);
  expect(sums.map((x) => [x.member.name, x.income, x.expense, x.balance])).toEqual([['Myself', 0, 10000, -10000], ['Asha', 100000, 25000, 70000]]);
  expect(inScope(s.txns, 'group:Parents', people)).toHaveLength(3);
  const overall = buildReport(s, dec);
  expect(overall.summary.expense).toBe(sums.reduce((n, x) => n + x.expense, 0));
  expect(overall.family).toHaveLength(2);
});

test('reports contain only the chosen person', async () => {
  const s = await state(await family());
  const hers = buildReport({ ...s, scope: 'asha' }, dec);
  expect(hers.summary).toEqual({ income: 100000, expense: 25000, savings: 75000 });
  expect(hers.rows.map((r) => r.description).sort()).toEqual(['hers', 'pay']);
  expect([hers.accounts.length, hers.budgets.length]).toEqual([0, 0]);
  const html = reportHtml(hers, 'INR');
  expect(html).toContain('Asha: report');
  expect(html).not.toContain('<h2>Accounts</h2>');
  expect(reportHtml(buildReport({ ...s, scope: 'family' }, dec), 'INR')).toContain('Family summary');
  const sheets = (scope: string) => strFromU8(unzipSync(excelReport(buildReport({ ...s, scope }, dec), 'INR'))['xl/workbook.xml']).match(/name="\w+"/g)!.length;
  expect([sheets(''), sheets('asha'), sheets('self')]).toEqual([7, 4, 4]);
});

test('backups include members; older backups still restore; removal keeps history', async () => {
  const db = await family();
  const json = await createBackup(db);
  await repo.wipe(db);
  expect(await repo.listMembers(db)).toHaveLength(0);
  await restoreBackup(db, json, 'replace');
  expect(await createBackup(db)).toBe(json);
  await repo.archiveMember(db, 'asha');
  expect(await repo.listTxns(db)).toHaveLength(4);
  const legacy = JSON.parse(json);
  delete legacy.members;
  for (const t of legacy.transactions) delete t.memberId;
  await restoreBackup(db, JSON.stringify(legacy), 'replace');
  expect(await repo.listTxns(db)).toHaveLength(4);
});
