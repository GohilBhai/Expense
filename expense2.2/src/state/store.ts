import { create } from 'zustand';
import type { Account, Budget, Category, Db, Member, Recurring, Txn } from '../db/types';
import * as repo from '../db/repo';
import { migrate } from '../db/schema';
import { budgetStatus, crossed, totals } from '../domain/calc';
import { addMonths, fromISO, monthRange, today } from '../domain/dates';
import { Currency, formatMoney } from '../domain/money';
import { occurrence, statusOf } from '../domain/recurrence';
import { useMemo } from 'react';
import { scopeTxns, validScope } from '../domain/accountScope';
import { notifyNow, scheduleReminders } from '../services/notify';

interface State {
  ready: boolean;
  error: string | null;
  txns: Txn[]; categories: Category[]; accounts: Account[]; budgets: Budget[]; recurring: Recurring[]; members: Member[];
  settings: Record<string, string>;
  alerts: { key: string; title: string; body: string; createdAt: string }[];
  init(open: () => Promise<Db>): Promise<void>;
  /** Run a database change, then reload. Errors propagate to the caller. */
  mutate(fn: (db: Db) => Promise<unknown>): Promise<void>;
  /** Fast path for one entry: validate and write it, then patch the list in memory instead of reloading every table. */
  saveEntry(t: Txn): Promise<void>;
  removeEntry(id: string): Promise<void>;
  db: Db | null;
}

export const useStore = create<State>((set, get) => ({
  ready: false, error: null, db: null, txns: [], categories: [], accounts: [], budgets: [], recurring: [], members: [], settings: {}, alerts: [],
  async init(open) {
    try {
      const db = await open();
      await migrate(db);
      set({ db });
      await get().mutate((d) => repo.processRecurring(d, today()));
      set({ ready: true, error: null });
    } catch {
      set({ error: 'Your data could not be opened. Close and reopen the app. Nothing has been deleted.' });
    }
  },
  async mutate(fn) {
    const db = get().db!;
    await fn(db);
    const [txns, categories, accounts, budgets, recurring, settings, members] = await Promise.all([
      repo.listTxns(db), repo.listCategories(db), repo.listAccounts(db), repo.listBudgets(db), repo.listRecurring(db), repo.getSettings(db), repo.listMembers(db),
    ]);
    set({ txns, categories, accounts, budgets, recurring, settings, members });
    // Alerts must never make a successful save look like it failed.
    await refreshAlerts().catch(() => {});
  },
  async saveEntry(t) {
    const db = get().db!;
    await repo.saveTxn(db, t);
    const rest = get().txns.filter((x) => x.id !== t.id);
    const at = rest.findIndex((x) => (x.date + x.time + x.createdAt) < (t.date + t.time + t.createdAt));
    rest.splice(at < 0 ? rest.length : at, 0, t);
    set({ txns: rest });
    void refreshAlerts().catch(() => {});
  },
  async removeEntry(id) {
    await repo.deleteTxn(get().db!, id);
    set({ txns: get().txns.filter((x) => x.id !== id) });
    void refreshAlerts().catch(() => {});
  },
}));

async function refreshAlerts() {
  const { db, txns, budgets, categories, recurring, settings } = useStore.getState();
  if (!db) return;
  const cur = currencyOf(settings);
  const startDay = startDayOf(settings);
  const enabled = settings.notify === '1';
  for (const b of budgets) {
    const s = budgetStatus(b, txns, today(), startDay);
    if (today() < s.range.from || today() > s.range.to) continue;
    const hit = crossed(s.percent, thresholdsOf(settings));
    if (!hit) continue;
    const key = `${b.id}:${s.range.from}:${hit}`;
    if ((await db.all('SELECT key FROM notifications WHERE key=?', [key])).length) continue;
    const name = categories.find((c) => c.id === b.categoryId)?.name ?? 'Overall';
    const title = hit >= 100 ? `${name} budget exceeded` : `${name} budget ${hit}% used`;
    const body = `${formatMoney(s.spent, cur)} of ${formatMoney(b.amount, cur)} spent`;
    await db.run('INSERT INTO notifications VALUES (?,?,?,?)', [key, title, body, new Date().toISOString()]);
    if (enabled) await notifyNow(title, body);
  }
  useStore.setState({ alerts: await db.all('SELECT * FROM notifications ORDER BY createdAt DESC LIMIT 50') });
  if (!enabled) return scheduleReminders([]);
  const at = (d: string) => { const x = fromISO(d); x.setHours(9, 0, 0, 0); return x; };
  // Lock-screen text deliberately carries no amounts.
  const items = recurring.filter((r) => statusOf(r) === 'active').flatMap((r) =>
    [0, 1, 2].map((i) => occurrence(r, r.count + i)).filter((d) => !r.endDate || d <= r.endDate)
      .map((d) => ({ title: 'Payment due', body: r.description || 'A recurring entry is due today', at: at(d) })));
  const nextMonth = addMonths(monthRange(today(), startDay).from, 1);
  items.push({ title: 'Monthly summary', body: 'Your monthly financial summary is ready.', at: at(nextMonth) });
  await scheduleReminders(items);
}

export const currencyOf = (s: Record<string, string>) => (s.currency ?? 'INR') as Currency;
export const startDayOf = (s: Record<string, string>) => Number(s.startDay ?? 1);
export const thresholdsOf = (s: Record<string, string>) => (s.thresholds ?? '50,75,90,100').split(',').filter(Boolean).map(Number);
export const useMoney = () => {
  const settings = useStore((s) => s.settings);
  return (n: number) => (settings.hideAmounts === '1' ? '••••' : formatMoney(n, currencyOf(settings)));
};
export { totals };

/**
 * The account the whole app is currently showing ('' = all accounts). Screens read their data from here,
 * so one account's entries, totals, budgets and reports never mix with another's.
 */
export function useScope() {
  const txns = useStore((s) => s.txns);
  const accounts = useStore((s) => s.accounts);
  const saved = useStore((s) => s.settings.activeAccount ?? '');
  const scope = validScope(accounts, saved);
  return useMemo(() => ({
    scope,
    txns: scopeTxns(txns, scope),
    accounts: scope ? accounts.filter((a) => a.id === scope) : accounts,
    account: accounts.find((a) => a.id === scope),
  }), [txns, accounts, scope]);
}
