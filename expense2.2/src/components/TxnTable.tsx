import React, { memo, useMemo } from 'react';
import { Pressable, SectionList, View } from 'react-native';
import type { Txn } from '../db/types';
import { SELF } from '../domain/family';
import { totals } from '../domain/calc';
import { shortDate } from '../domain/dates';
import { Txt } from './ui';
import { useLookup } from './txn';

type Lookup = ReturnType<typeof useLookup>;
const monthTitle = (ym: string) => new Date(`${ym}-01T00:00:00`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

const Row = memo(function Row({ txn, lookup, odd, onPress }: { txn: Txn; lookup: Lookup; odd: boolean; onPress: (id: string) => void }) {
  const t = lookup.theme;
  const cat = txn.categoryId ? lookup.categories.get(txn.categoryId)?.name : undefined;
  const account = lookup.accounts.get(txn.accountId)?.name ?? '';
  const who = lookup.members.get(txn.memberId ?? SELF)?.name ?? '';
  const sign = txn.type === 'income' ? '+' : txn.type === 'expense' ? '-' : '';
  const color = txn.type === 'income' ? t.success : txn.type === 'expense' ? t.error : t.sub;
  const title = txn.description || cat || 'Transfer';
  const sub = [cat ?? 'Transfer', lookup.family ? who : ''].filter(Boolean).join(' · ');
  const amount = sign + lookup.money(txn.amount);
  return (
    <Pressable accessibilityRole="button" onPress={() => onPress(txn.id)}
      accessibilityLabel={`${shortDate(txn.date)}, ${title}, ${sub}, ${account}, ${amount}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 9, paddingHorizontal: 8, backgroundColor: odd ? t.sheet : 'transparent', borderRadius: 8 }}>
      <Txt sub size={12} numberOfLines={1} style={{ width: 46 }}>{shortDate(txn.date)}</Txt>
      <View style={{ flex: 1.6 }}>
        <Txt size={13} bold numberOfLines={1}>{title}</Txt>
        <Txt sub size={11} numberOfLines={1}>{sub}</Txt>
      </View>
      <Txt sub size={11} numberOfLines={1} style={{ flex: 0.9 }}>{account}</Txt>
      <Txt size={13} bold color={color} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ flex: 1.1, textAlign: 'right' }}>{amount}</Txt>
    </Pressable>
  );
});

/** Complete history as a table: one block per month with its own totals, and a grand total at the end. */
export function TxnTable({ list, header, empty, onPress }: { list: Txn[]; header: React.ReactElement; empty: React.ReactElement; onPress: (id: string) => void }) {
  const lookup = useLookup();
  const t = lookup.theme;
  const sections = useMemo(() => {
    const map = new Map<string, Txn[]>();
    for (const x of list) { const k = x.date.slice(0, 7); const a = map.get(k); if (a) a.push(x); else map.set(k, [x]); }
    return [...map].map(([k, data]) => ({ key: k, title: monthTitle(k), sum: totals(data), data }));
  }, [list]);
  const all = useMemo(() => totals(list), [list]);
  const col = (text: string, style: object) => <Txt sub size={11} bold numberOfLines={1} style={style}>{text}</Txt>;
  return (
    <SectionList
      sections={sections}
      keyExtractor={(x) => x.id}
      ListHeaderComponent={header}
      stickySectionHeadersEnabled={false}
      showsVerticalScrollIndicator={false}
      initialNumToRender={14}
      windowSize={9}
      contentContainerStyle={{ paddingBottom: 24, paddingHorizontal: 2 }}
      renderSectionHeader={({ section }) => (
        <View style={{ marginTop: 12, paddingHorizontal: 8, paddingVertical: 8, borderRadius: 10, backgroundColor: t.glassStrong, borderWidth: 1, borderColor: t.border }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Txt bold size={14}>{section.title}</Txt>
            <Txt sub size={11}>{section.data.length} {section.data.length === 1 ? 'entry' : 'entries'}</Txt>
          </View>
          <Txt size={11} numberOfLines={1} style={{ marginTop: 2 }}>
            <Txt size={11} color={t.success}>In {lookup.money(section.sum.income)}</Txt>{'   '}
            <Txt size={11} color={t.error}>Out {lookup.money(section.sum.expense)}</Txt>
          </Txt>
          <View style={{ flexDirection: 'row', gap: 6, paddingTop: 8, marginTop: 6, borderTopWidth: 1, borderTopColor: t.border }}>
            {col('Date', { width: 46 })}{col('Details', { flex: 1.6 })}{col('Account', { flex: 0.9 })}{col('Amount', { flex: 1.1, textAlign: 'right' })}
          </View>
        </View>
      )}
      renderItem={({ item, index }) => <Row txn={item} lookup={lookup} odd={index % 2 === 1} onPress={onPress} />}
      ListFooterComponent={list.length ? (
        <View style={{ marginTop: 14, padding: 12, borderRadius: 12, backgroundColor: t.glassStrong, borderWidth: 1, borderColor: t.border, gap: 4 }}>
          <Txt bold size={13}>Total · {list.length} {list.length === 1 ? 'entry' : 'entries'}</Txt>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Txt sub size={12}>Income</Txt><Txt size={13} bold color={t.success}>{lookup.money(all.income)}</Txt></View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Txt sub size={12}>Expense</Txt><Txt size={13} bold color={t.error}>{lookup.money(all.expense)}</Txt></View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Txt sub size={12}>Net</Txt><Txt size={13} bold color={all.savings < 0 ? t.error : t.success}>{lookup.money(all.savings)}</Txt></View>
        </View>
      ) : null}
      ListEmptyComponent={empty}
    />
  );
}
