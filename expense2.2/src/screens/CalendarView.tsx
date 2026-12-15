import React, { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useMoney, useStore } from '../state/store';
import { Calendar } from '../components/calendar';
import { TxnRow } from '../components/money';
import { Button, Empty, Glass, Txt } from '../components/ui';
import { totals } from '../domain/calc';
import { dayName, longDate, today } from '../domain/dates';
import { useTheme } from '../theme';
import type { Nav } from '../navigation/types';

/** Dots mark days with money in or out. Tap a day to see it, or add to it. */
export default function CalendarView() {
  const nav = useNavigation<Nav>();
  const t = useTheme();
  const money = useMoney();
  const txns = useStore((s) => s.txns);
  const [day, setDay] = useState(today());
  const marks = useMemo(() => {
    const out: Record<string, string[]> = {};
    for (const x of txns) {
      const color = x.type === 'income' ? '#14A3A8' : x.type === 'expense' ? '#E0266F' : '#7B5BE0';
      const list = (out[x.date] ??= []);
      if (!list.includes(color)) list.push(color);
    }
    return out;
  }, [txns]);
  const list = txns.filter((x) => x.date === day);
  const sum = totals(list);
  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24 }}>
      <Glass><Calendar value={day} onSelect={setDay} marks={marks} /></Glass>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginVertical: 8 }}>
        <Txt bold size={16}>{dayName(day)}, {longDate(day)}</Txt>
        <Txt size={13}><Txt size={13} color={t.success}>+{money(sum.income)}</Txt>  <Txt size={13} color={t.error}>-{money(sum.expense)}</Txt></Txt>
      </View>
      {list.map((x) => <TxnRow key={x.id} txn={x} onPress={() => nav.navigate('TxnForm', { id: x.id })} />)}
      {!list.length && <Empty icon="calendar-outline" text="Nothing on this day." />}
      <Button label="Add on this day" icon="add" onPress={() => nav.navigate('TxnForm', { date: day })} />
    </ScrollView>
  );
}
