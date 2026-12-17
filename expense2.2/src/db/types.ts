export type Param = string | number | null;
export interface Db {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: Param[]): Promise<void>;
  all<T>(sql: string, params?: Param[]): Promise<T[]>;
  /** Atomic: commits if fn resolves, rolls back if it throws. */
  transaction(fn: () => Promise<void>): Promise<void>;
}
export type TxType = 'expense' | 'income' | 'transfer';
export interface Txn {
  id: string; type: TxType; amount: number; categoryId: string | null; accountId: string;
  toAccountId: string | null; description: string; notes: string; paymentMethod: string;
  date: string; time: string; recurringId: string | null; createdAt: string; updatedAt: string;
  /** Family member; null or absent means the phone's owner. */
  memberId?: string | null;
}
export interface Category { id: string; name: string; type: 'expense' | 'income'; icon: string; color: string; archived: number }
export type AccountKind = 'cash' | 'bank' | 'savings' | 'credit' | 'debit' | 'wallet';
export interface Account { id: string; name: string; kind: AccountKind; openingBalance: number; archived: number }
export interface Budget { id: string; period: 'monthly' | 'weekly' | 'custom'; categoryId: string | null; amount: number; startDate: string | null; endDate: string | null }
export interface Recurring {
  id: string; type: TxType; amount: number; categoryId: string | null; accountId: string; toAccountId: string | null;
  description: string; paymentMethod: string; frequency: 'daily' | 'weekly' | 'monthly' | 'yearly';
  interval: number; startDate: string; count: number; active: number; memberId?: string | null; endDate?: string | null;
}
export interface Member { id: string; name: string; groupName: string; color: string; archived: number }
