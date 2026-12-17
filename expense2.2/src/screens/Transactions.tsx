import React, { useCallback, useDeferredValue, useMemo, useState } from 'react';
import { Pressable, SectionList, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { startDayOf, useScope, useStore } from '../state/store';
import { AccountScope } from '../components/AccountScope';
import { TxnCard, useLookup } from '../components/txn';
import { Button, Chips, Empty, Glass, IconButton, Input, Screen, Segmented, Sheet, Txt } from '../components/ui';
import { DateField } from '../components/calendar';
import { TxnTable } from '../components/TxnTable';
import CalendarView from './CalendarView';
import { applyFilters, emptyFilters, Filters } from '../domain/filters';
import { totals } from '../domain/calc';
import { parseAmount } from '../domain/money';
import { everyone } from '../domain/family';
import { dayName, longDate, monthRange, today, weekRange, yearRange } from '../domain/dates';
import type { Txn } from '../db/types';
import type { Nav } from '../navigation/types';

type Period = 'all' | 'today' | 'week' | 'month' | 'year' | 'custom';

export default function Transactions() {
  const nav = useNavigation<Nav>();
  const { txns } = useScope();
  const categories = useStore((s) => s.categories);
  const accounts = useStore((s) => s.accounts);
  const members = useStore((s) => s.members);
  const owner = useStore((s) => s.settings.name);
  const startDay = useStore((s) => startDayOf(s.settings));
  const lookup = useLookup();
  const t = lookup.theme;
  const [f, setF] = useState<Filters>(emptyFilters);
  const [period, setPeriod] = useState<Period>('all');
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<'list' | 'table' | 'calendar'>('list');
  const set = useCallback((p: Partial<Filters>) => setF((x) => ({ ...x, ...p })), []);
  // Typing stays responsive while a long list re-filters behind it.
  const active = useDeferredValue(f);
  const list = useMemo(() => applyFilters(txns, categories, active), [txns, categories, active]);
  const sum = useMemo(() => totals(list), [list]);
  const sections = useMemo(() => {
    if (active.sort === 'high' || active.sort === 'low') return list.length ? [{ key: 'amount', title: 'By amount', net: null as number | null, data: list }] : [];
    const map = new Map<string, Txn[]>();
    for (const x of list) {
      const day = map.get(x.date);
      if (day) day.push(x); else map.set(x.date, [x]);
    }
    return [...map].map(([d, data]) => ({ key: d, title: `${d === today() ? 'Today' : dayName(d)}, ${longDate(d)}`, net: totals(data).savings, data }));
  }, [list, active.sort]);

  const choose = (p: Period) => {
    setPeriod(p);
    if (p === 'custom') return setOpen(true);
    set(p === 'today' ? { from: today(), to: today() } : p === 'week' ? weekRange(today())
      : p === 'month' ? monthRange(today(), startDay) : p === 'year' ? yearRange(today()) : { from: '', to: '' });
  };
  const edit = useCallback((id: string) => nav.navigate('TxnForm', { id }), [nav]);
  const any = { value: '', label: 'All' };
  const extra = [f.accountId, f.method, f.min, f.max, f.sort === 'new' ? '' : f.sort].filter(Boolean).length;
  const filtered = !!(f.query || f.type || f.from || f.to || f.categoryId || f.memberId || extra);
  const people = everyone(members, owner);
  const lo = parseAmount(f.min), hi = parseAmount(f.max);
  const badRange = lo !== null && hi !== null && lo > hi;

  const header = (
    <View>
      <Input label="Search description, amount, category or notes" value={f.query} onChangeText={(query) => set({ query })} />
      <Chips row value={f.type} onChange={(type) => set({ type })} options={[{ value: '', label: 'All types' }, { value: 'income', label: 'Income' }, { value: 'expense', label: 'Expense' }, { value: 'transfer', label: 'Transfer' }]} />
      <Chips row value={period} onChange={choose} options={[{ value: 'all', label: 'All time' }, { value: 'today', label: 'Today' }, { value: 'week', label: 'This week' }, { value: 'month', label: 'This month' }, { value: 'year', label: 'This year' }, { value: 'custom', label: 'Custom', icon: 'calendar-outline' }]} />
      {members.length > 0 && <Chips row value={f.memberId} onChange={(memberId) => set({ memberId })} options={[{ value: '', label: 'Everyone', icon: 'people-outline' }, ...people.map((m) => ({ value: m.id, label: m.name }))]} />}
      <Glass still style={{ flexDirection: 'row' }}>
        {([['Income', sum.income, t.success], ['Expense', sum.expense, t.error], ['Net', sum.savings, sum.savings < 0 ? t.error : t.text]] as const).map(([label, value, color]) => (
          <View key={label} style={{ flex: 1, alignItems: 'center' }}>
            <Txt sub size={11}>{label}</Txt>
            <Txt bold size={13} color={color} numberOfLines={1}>{lookup.money(value)}</Txt>
          </View>
        ))}
      </Glass>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Txt sub size={12}>{list.length} {list.length === 1 ? 'entry' : 'entries'}</Txt>
        {filtered && <Pressable accessibilityRole="button" style={{ padding: 8 }} onPress={() => { setF(emptyFilters); setPeriod('all'); }}><Txt size={13} bold color={t.accent}>Clear filters</Txt></Pressable>}
      </View>
    </View>
  );

  return (
    <Screen title="Transactions" scroll={false} right={<IconButton icon="options-outline" label={`Filter and sort${extra ? `, ${extra} active` : ''}`} onPress={() => setOpen(true)} />}>
      <AccountScope />
      <Segmented value={view} onChange={setView} options={[{ value: 'list', label: 'List' }, { value: 'table', label: 'Table' }, { value: 'calendar', label: 'Calendar' }]} />
      {view === 'calendar' ? <CalendarView /> : view === 'table' ? (
        <TxnTable list={list} header={header} onPress={edit}
          empty={<Empty icon="search-outline" text={txns.length ? 'No transactions match these filters.' : 'No transactions yet. Tap + to add one.'} />} />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(x) => x.id}
          ListHeaderComponent={header}
          stickySectionHeadersEnabled={false}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={8}
          maxToRenderPerBatch={10}
          windowSize={9}
          contentContainerStyle={{ paddingBottom: 24, paddingHorizontal: 2 }}
          renderSectionHeader={({ section }) => (
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingTop: 10, paddingBottom: 8 }}>
              <Txt bold size={13}>{section.title}</Txt>
              {section.net !== null && <Txt bold size={13} color={section.net < 0 ? t.error : t.success}>{section.net > 0 ? '+' : ''}{lookup.money(section.net)}</Txt>}
            </View>
          )}
          renderItem={({ item }) => <TxnCard txn={item} lookup={lookup} showDate={active.sort === 'high' || active.sort === 'low'} onPress={edit} />}
          ListEmptyComponent={<Empty icon="search-outline" text={txns.length ? 'No transactions match these filters.' : 'No transactions yet. Tap + to add one.'} />}
        />
      )}
      <Sheet visible={open} title="Filter and sort" onClose={() => setOpen(false)}>
        <DateField label="From date" date={f.from} clearable onChange={(from) => { setPeriod('custom'); set({ from, to: f.to && from && f.to < from ? from : f.to }); }} />
        <DateField label="To date" date={f.to} min={f.from || undefined} clearable onChange={(to) => { setPeriod('custom'); set({ to }); }} />
        <Chips label="Category" value={f.categoryId} onChange={(categoryId) => set({ categoryId })} options={[any, ...categories.map((c) => ({ value: c.id, label: c.name }))]} />
        <Chips label="Account" value={f.accountId} onChange={(accountId) => set({ accountId })} options={[any, ...accounts.map((a) => ({ value: a.id, label: a.name }))]} />
        <Chips label="Payment method" value={f.method} onChange={(method) => set({ method })} options={[any, ...['Cash', 'UPI', 'Card', 'Bank transfer', 'Other'].map((m) => ({ value: m, label: m }))]} />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}><Input label="Min amount" keyboardType="decimal-pad" value={f.min} onChangeText={(min) => set({ min })} /></View>
          <View style={{ flex: 1 }}><Input label="Max amount" keyboardType="decimal-pad" value={f.max} onChangeText={(max) => set({ max })} /></View>
        </View>
        <Chips label="Sort" value={f.sort} onChange={(sort) => set({ sort })} options={[{ value: 'new', label: 'Newest' }, { value: 'old', label: 'Oldest' }, { value: 'high', label: 'Highest' }, { value: 'low', label: 'Lowest' }]} />
        {badRange && <Txt size={12} color={t.error}>Min amount is higher than max amount, so nothing can match.</Txt>}
        {filtered && <Button kind="secondary" label="Reset all filters" onPress={() => { setF(emptyFilters); setPeriod('all'); }} />}
        <Button label={`Show ${list.length} ${list.length === 1 ? 'result' : 'results'}`} onPress={() => setOpen(false)} />
      </Sheet>
    </Screen>
  );
}
