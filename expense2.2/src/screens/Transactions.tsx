import React, { useMemo, useState } from 'react';
import { SectionList, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useStore } from '../state/store';
import { TxnRow } from '../components/money';
import { Button, Chips, Empty, IconButton, Input, Screen, Segmented, Sheet, Txt } from '../components/ui';
import { DateField } from '../components/calendar';
import CalendarView from './CalendarView';
import { applyFilters, emptyFilters, Filters } from '../domain/filters';
import { longDate, monthRange, today, weekRange, yearRange } from '../domain/dates';
import type { Nav } from '../navigation/types';

export default function Transactions() {
  const nav = useNavigation<Nav>();
  const { txns, categories, accounts } = useStore();
  const [f, setF] = useState<Filters>(emptyFilters);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<'list' | 'calendar'>('list');
  const set = (p: Partial<Filters>) => setF((x) => ({ ...x, ...p }));
  const sections = useMemo(() => {
    const list = applyFilters(txns, categories, f);
    if (f.sort === 'high' || f.sort === 'low') return list.length ? [{ title: 'By amount', data: list }] : [];
    const map = new Map<string, typeof list>();
    for (const t of list) map.set(t.date, [...(map.get(t.date) ?? []), t]);
    return [...map].map(([d, data]) => ({ title: longDate(d), data }));
  }, [txns, categories, f]);

  const preset = (name: string) => {
    const r = name === 'today' ? { from: today(), to: today() } : name === 'week' ? weekRange(today())
      : name === 'month' ? monthRange(today()) : name === 'year' ? yearRange(today()) : { from: '', to: '' };
    set(r);
  };
  const any = { value: '', label: 'All' };

  return (
    <Screen title="Transactions" scroll={false} right={<IconButton icon="options-outline" label="Filter and sort" onPress={() => setOpen(true)} />}>
      <Segmented value={view} onChange={setView} options={[{ value: 'list', label: 'List' }, { value: 'calendar', label: 'Calendar' }]} />
      {view === 'calendar' ? <CalendarView /> : (
      <>
      <Input label="Search description, amount, category or notes" value={f.query} onChangeText={(query) => set({ query })} />
      <Chips value={f.type} onChange={(type) => set({ type })} options={[{ value: '', label: 'All' }, { value: 'income', label: 'Income' }, { value: 'expense', label: 'Expense' }, { value: 'transfer', label: 'Transfer' }]} />
      <SectionList
        sections={sections}
        keyExtractor={(x) => x.id}
        initialNumToRender={12}
        renderSectionHeader={({ section }) => <Txt bold sub size={13} style={{ paddingVertical: 8 }}>{section.title}</Txt>}
        renderItem={({ item }) => <TxnRow txn={item} onPress={() => nav.navigate('TxnForm', { id: item.id })} />}
        ListEmptyComponent={<Empty icon="search-outline" text="No transactions match." />}
      />
      </>
      )}
      <Sheet visible={open} title="Filter and sort" onClose={() => setOpen(false)}>
        <Chips label="Quick range" value="" onChange={preset} options={[{ value: 'today', label: 'Today' }, { value: 'week', label: 'This week' }, { value: 'month', label: 'This month' }, { value: 'year', label: 'This year' }, { value: 'all', label: 'All time' }]} />
        <DateField label="From date" date={f.from} clearable onChange={(from) => set({ from })} />
        <DateField label="To date" date={f.to} clearable onChange={(to) => set({ to })} />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}><Input label="Min amount" keyboardType="decimal-pad" value={f.min} onChangeText={(min) => set({ min })} /></View>
          <View style={{ flex: 1 }}><Input label="Max amount" keyboardType="decimal-pad" value={f.max} onChangeText={(max) => set({ max })} /></View>
        </View>
        <Chips label="Category" value={f.categoryId} onChange={(categoryId) => set({ categoryId })} options={[any, ...categories.map((c) => ({ value: c.id, label: c.name }))]} />
        <Chips label="Account" value={f.accountId} onChange={(accountId) => set({ accountId })} options={[any, ...accounts.map((a) => ({ value: a.id, label: a.name }))]} />
        <Chips label="Payment method" value={f.method} onChange={(method) => set({ method })} options={[any, ...['Cash', 'UPI', 'Card', 'Bank transfer', 'Other'].map((m) => ({ value: m, label: m }))]} />
        <Chips label="Sort" value={f.sort} onChange={(sort) => set({ sort })} options={[{ value: 'new', label: 'Newest' }, { value: 'old', label: 'Oldest' }, { value: 'high', label: 'Highest' }, { value: 'low', label: 'Lowest' }]} />
        <Button label="Show results" onPress={() => setOpen(false)} />
        <Button label="Reset filters" kind="secondary" onPress={() => setF(emptyFilters)} />
      </Sheet>
    </Screen>
  );
}
