import type { Account, Txn } from '../db/types';

/** Everything that touches one account: its own entries, plus transfers into or out of it. '' means all accounts. */
export const scopeTxns = (txns: Txn[], accountId: string) =>
  accountId ? txns.filter((t) => t.accountId === accountId || t.toAccountId === accountId) : txns;

/** A saved choice only counts while that account still exists and is not archived. */
export const validScope = (accounts: Account[], id: string) => (accounts.some((a) => a.id === id && !a.archived) ? id : '');
