import React, { memo, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { Account, Category, Member, Txn } from '../db/types';
import { SELF, everyone } from '../domain/family';
import { longDate } from '../domain/dates';
import { prettyTime } from '../domain/calendar';
import { formatMoney } from '../domain/money';
import { currencyOf, useStore } from '../state/store';
import { Theme, useTheme } from '../theme';
import { CatIcon, IconName } from './ui';
import { Press3D } from './three';

interface Lookup {
  categories: Map<string, Category>; accounts: Map<string, Account>; members: Map<string, Member>;
  family: boolean; money: (n: number) => string; theme: Theme;
}

/** Built once per list, so each row does constant-time lookups and can be memoised. */
export function useLookup(): Lookup {
  const categories = useStore((s) => s.categories);
  const accounts = useStore((s) => s.accounts);
  const members = useStore((s) => s.members);
  const currency = useStore((s) => currencyOf(s.settings));
  const hidden = useStore((s) => s.settings.hideAmounts === '1');
  const owner = useStore((s) => s.settings.name);
  const theme = useTheme();
  return useMemo(() => ({
    categories: new Map(categories.map((c) => [c.id, c])),
    accounts: new Map(accounts.map((a) => [a.id, a])),
    members: new Map(everyone(members, owner).map((m) => [m.id, m])),
    family: members.length > 0,
    money: (n: number) => (hidden ? '••••' : formatMoney(n, currency)),
    theme,
  }), [categories, accounts, members, currency, hidden, owner, theme]);
}

export const TxnCard = memo(function TxnCard({ txn, lookup, showDate, onPress }: { txn: Txn; lookup: Lookup; showDate?: boolean; onPress?: (id: string) => void }) {
  const { theme: t } = lookup;
  const category = txn.categoryId ? lookup.categories.get(txn.categoryId) : undefined;
  const member = lookup.members.get(txn.memberId ?? SELF);
  const account = lookup.accounts.get(txn.accountId)?.name ?? '';
  const kind = txn.type === 'income' ? { label: 'Income', color: t.success, sign: '+', arrow: 'arrow-down' as IconName }
    : txn.type === 'expense' ? { label: 'Expense', color: t.error, sign: '-', arrow: 'arrow-up' as IconName }
    : { label: 'Transfer', color: t.sub, sign: '', arrow: 'swap-horizontal' as IconName };
  const title = txn.description || category?.name || 'Transfer';
  const amount = kind.sign + lookup.money(txn.amount);
  const where = txn.type === 'transfer' ? `${account} → ${lookup.accounts.get(txn.toAccountId ?? '')?.name ?? ''}` : account;
  const when = `${showDate ? `${longDate(txn.date)}, ` : ''}${prettyTime(txn.time)}`;
  const tag = category?.color ?? '#7B5BE0';
  return (
    <Press3D disabled={!onPress} onPress={() => onPress?.(txn.id)} accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${kind.label}, ${title}, ${amount}, ${category?.name ?? ''}, ${longDate(txn.date)}${lookup.family ? `, ${member?.name}` : ''}`}>
      <View style={[s.card, { backgroundColor: t.glass, borderColor: t.border, boxShadow: `0px 4px 12px ${t.shadow}` }]}>
        <View style={[s.stripe, { backgroundColor: kind.color }]} />
        <View style={[s.icon, { backgroundColor: `${tag}22` }]}>
          <CatIcon name={category?.icon ?? 'swap-horizontal'} size={21} color={tag} />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <View style={s.line}>
            <Text numberOfLines={1} style={[s.title, { color: t.text }]}>{title}</Text>
            <Ionicons name={kind.arrow} size={13} color={kind.color} />
            <Text style={[s.amount, { color: kind.color }]}>{amount}</Text>
          </View>
          <View style={s.line}>
            <View style={[s.pill, { backgroundColor: `${tag}1F` }]}><Text numberOfLines={1} style={[s.pillText, { color: t.text }]}>{category?.name ?? 'Transfer'}</Text></View>
            {lookup.family && member && (
              <View style={[s.pill, { backgroundColor: t.sheet }]}>
                <View style={[s.dot, { backgroundColor: member.color }]} />
                <Text numberOfLines={1} style={[s.pillText, { color: t.text }]}>{member.name}</Text>
              </View>
            )}
          </View>
          <Text numberOfLines={1} style={[s.meta, { color: t.sub }]}>{where} · {when}</Text>
        </View>
      </View>
    </Press3D>
  );
});

const s = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 20, paddingVertical: 12, paddingRight: 14, paddingLeft: 16, marginBottom: 10, overflow: 'hidden' },
  stripe: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 4 },
  icon: { width: 44, height: 44, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: { flex: 1, fontSize: 15, fontWeight: '600' },
  amount: { fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2, flexShrink: 1 },
  pillText: { fontSize: 11, fontWeight: '600' },
  dot: { width: 7, height: 7, borderRadius: 4 },
  meta: { fontSize: 12 },
});
