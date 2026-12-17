import type { Db } from './types';

/** Append-only. Never edit a released migration; add a new one. */
export const MIGRATIONS: string[] = [
  `
  CREATE TABLE accounts (id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL,
    openingBalance INTEGER NOT NULL DEFAULT 0, archived INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE categories (id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL CHECK(type IN ('expense','income')),
    icon TEXT NOT NULL, color TEXT NOT NULL, archived INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE recurring (id TEXT PRIMARY KEY, type TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount > 0),
    categoryId TEXT REFERENCES categories(id), accountId TEXT NOT NULL REFERENCES accounts(id),
    toAccountId TEXT REFERENCES accounts(id), description TEXT NOT NULL DEFAULT '', paymentMethod TEXT NOT NULL DEFAULT '',
    frequency TEXT NOT NULL, interval INTEGER NOT NULL DEFAULT 1, startDate TEXT NOT NULL,
    count INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1);
  CREATE TABLE transactions (id TEXT PRIMARY KEY, type TEXT NOT NULL CHECK(type IN ('expense','income','transfer')),
    amount INTEGER NOT NULL CHECK(amount > 0), categoryId TEXT REFERENCES categories(id),
    accountId TEXT NOT NULL REFERENCES accounts(id), toAccountId TEXT REFERENCES accounts(id),
    description TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', paymentMethod TEXT NOT NULL DEFAULT '',
    date TEXT NOT NULL, time TEXT NOT NULL, recurringId TEXT, createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL,
    CHECK((type = 'transfer' AND toAccountId IS NOT NULL AND toAccountId <> accountId AND categoryId IS NULL)
       OR (type <> 'transfer' AND toAccountId IS NULL AND categoryId IS NOT NULL)));
  CREATE INDEX tx_date ON transactions(date, time);
  CREATE INDEX tx_category ON transactions(categoryId);
  CREATE INDEX tx_account ON transactions(accountId);
  CREATE UNIQUE INDEX tx_recurring_once ON transactions(recurringId, date) WHERE recurringId IS NOT NULL;
  CREATE TABLE budgets (id TEXT PRIMARY KEY, period TEXT NOT NULL, categoryId TEXT REFERENCES categories(id),
    amount INTEGER NOT NULL CHECK(amount > 0), startDate TEXT, endDate TEXT);
  CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE notifications (key TEXT PRIMARY KEY, title TEXT NOT NULL, body TEXT NOT NULL, createdAt TEXT NOT NULL);
  `,
  `
  CREATE TABLE members (id TEXT PRIMARY KEY, name TEXT NOT NULL, groupName TEXT NOT NULL DEFAULT '',
    color TEXT NOT NULL, archived INTEGER NOT NULL DEFAULT 0);
  ALTER TABLE transactions ADD COLUMN memberId TEXT REFERENCES members(id);
  ALTER TABLE recurring ADD COLUMN memberId TEXT REFERENCES members(id);
  CREATE INDEX tx_member ON transactions(memberId, date);
  `,
  `
  ALTER TABLE recurring ADD COLUMN endDate TEXT;
  `,
];

const EXPENSE = [
  ['food', 'Food', 'restaurant', '#F97316'], ['groceries', 'Groceries', 'cart', '#16A34A'],
  ['transport', 'Transportation', 'car', '#0EA5E9'], ['shopping', 'Shopping', 'bag-handle', '#EC4899'],
  ['entertainment', 'Entertainment', 'film', '#8B5CF6'], ['health', 'Healthcare', 'medkit', '#EF4444'],
  ['education', 'Education', 'school', '#6366F1'], ['housing', 'Housing', 'home', '#A16207'],
  ['rent', 'Rent', 'key', '#B45309'], ['utilities', 'Utilities', 'flash', '#EAB308'],
  ['travel', 'Travel', 'airplane', '#06B6D4'], ['care', 'Personal care', 'cut', '#D946EF'],
  ['subs', 'Subscriptions', 'repeat', '#7C3AED'], ['bills', 'Bills', 'receipt', '#64748B'],
  ['other', 'Other', 'ellipsis-horizontal', '#78716C'],
];
const INCOME = [
  ['salary', 'Salary', 'briefcase', '#16A34A'], ['freelance', 'Freelancing', 'laptop', '#0D9488'],
  ['business', 'Business', 'storefront', '#2563EB'], ['invest', 'Investments', 'trending-up', '#7C3AED'],
  ['interest', 'Interest', 'cash', '#CA8A04'], ['gifts', 'Gifts', 'gift', '#DB2777'],
  ['otherinc', 'Other income', 'add-circle', '#64748B'],
];

export async function seed(db: Db) {
  for (const [type, list] of [['expense', EXPENSE], ['income', INCOME]] as const)
    for (const [id, name, icon, color] of list)
      await db.run('INSERT OR IGNORE INTO categories (id,name,type,icon,color) VALUES (?,?,?,?,?)', [id, name, type, icon, color]);
  await db.run("INSERT OR IGNORE INTO accounts (id,name,kind) VALUES ('cash','Cash','cash')");
}

export async function migrate(db: Db) {
  await db.exec('PRAGMA foreign_keys = ON');
  const [{ user_version }] = await db.all<{ user_version: number }>('PRAGMA user_version');
  for (let v = user_version; v < MIGRATIONS.length; v++)
    await db.transaction(async () => {
      await db.exec(MIGRATIONS[v]);
      await db.exec(`PRAGMA user_version = ${v + 1}`);
    });
  await seed(db);
}
