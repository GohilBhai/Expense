import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { TxType } from '../db/types';
export type Routes = {
  Tabs: undefined;
  TxnForm: { id?: string; type?: TxType; copy?: boolean; date?: string } | undefined;
  Accounts: undefined; Categories: undefined; Recurring: undefined; Menu: undefined;
  ExportReport: undefined; Security: undefined; Backup: undefined; Notifications: undefined;
  Info: { page: 'about' | 'privacy' | 'terms' };
};
export type Nav = NativeStackNavigationProp<Routes>;
