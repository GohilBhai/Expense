import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { Nav } from '../navigation/types';
import { useStore, useMoney, startDayOf } from '../state/store';
import { Empty, Glass, IconButton, Screen, Segmented, Txt } from '../components/ui';
import { LineChart, TxnRow } from '../components/money';
import { byCategory, series, Span, totals } from '../domain/calc';
import { addDays, addMonths, daysIn, fromISO, longDate, monthLabel, monthRange, today, weekRange, yearRange } from '../domain/dates';
import { chartColors, useTheme } from '../theme';
import { Grow, Pie3D } from '../components/three';

export default function Reports() {
  const { txns, categories, settings } = useStore();
  const money = useMoney();
  const nav = useNavigation<Nav>();
  const t = useTheme();
  const [type, setType] = useState<'expense' | 'income'>('expense');
  const [span, setSpan] = useState<Span>('month');
  const [anchor, setAnchor] = useState(today());
  const [picked, setPicked] = useState('');
  const start = startDayOf(settings);
  const range = span === 'week' ? weekRange(anchor) : span === 'year' ? yearRange(anchor) : monthRange(anchor, start);
  const move = (n: number) => setAnchor(span === 'week' ? addDays(anchor, n * 7) : addMonths(range.from, span === 'year' ? n * 12 : n));
  const data = series(txns, type, span, anchor, start);
  const cats = byCategory(txns, range, type);
  const sum = totals(txns, range);
  const total = sum[type];
  // Average over days elapsed, so a month in progress is not understated.
  const elapsed = range.to < today() ? daysIn(range) : range.from > today() ? 1 : daysIn({ from: range.from, to: today() });
  const inPeriod = txns.filter((x) => x.type === type && x.date >= range.from && x.date <= range.to);
  const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((label, i) => ({ label, v: inPeriod.reduce((n, x) => (fromISO(x.date).getDay() === i ? n + x.amount : n), 0) }));
  const busiest = weekdays.reduce((a, b) => (b.v > a.v ? b : a));
  const history = [-5, -4, -3, -2, -1, 0].map((i) => {
    const r = monthRange(addMonths(monthRange(today(), start).from, i), start);
    return { label: monthLabel(r.from), ...totals(txns, r) };
  });

  return (
    <Screen title="Statistic" right={<IconButton icon="download-outline" label="Export report" onPress={() => nav.navigate('ExportReport')} />}>
      <Segmented value={type} onChange={(v) => { setType(v); setPicked(''); }} options={[{ value: 'income', label: 'Income' }, { value: 'expense', label: 'Expense' }]} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <IconButton icon="chevron-back" label="Previous period" onPress={() => move(-1)} />
        <Txt bold>{longDate(range.from)} – {longDate(range.to)}</Txt>
        <IconButton icon="chevron-forward" label="Next period" onPress={() => move(1)} />
      </View>
      <Glass>
        <LineChart data={data} />
        <View style={{ marginTop: 12 }}>
          <Segmented value={span} onChange={setSpan} options={[{ value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }, { value: 'year', label: 'Year' }]} />
        </View>
      </Glass>
      <Glass>
        {([['Total', money(total)], ['Daily average', money(Math.round(total / elapsed))], ['Savings', money(sum.savings)], ['Top weekday', busiest.v ? busiest.label : '—']] as const).map(([k, v]) => (
          <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 }}><Txt sub>{k}</Txt><Txt bold>{v}</Txt></View>
        ))}
      </Glass>
      <Txt bold size={18} style={{ marginVertical: 10 }}>By category</Txt>
      {!cats.length && <Empty icon="pie-chart-outline" text="No data for this period." />}
      {cats.length > 0 && (
        <Glass>
          <Pie3D data={cats.map((c, i) => ({ value: c.total, color: chartColors[i % chartColors.length], label: categories.find((x) => x.id === c.categoryId)?.name ?? '' }))}
            selected={cats.findIndex((c) => c.categoryId === picked)} onSelect={(i) => setPicked(cats[i].categoryId)} />
          <Txt sub size={12} style={{ textAlign: 'center' }}>Tap a slice to see its entries</Txt>
        </Glass>
      )}
      {cats.map((c, i) => {
        const cat = categories.find((x) => x.id === c.categoryId);
        const pct = Math.round((c.total * 100) / total);
        return (
          <View key={c.categoryId}>
            <Pressable accessibilityRole="button" onPress={() => setPicked(picked === c.categoryId ? '' : c.categoryId)}>
              <Glass>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Txt bold>{cat?.name}</Txt><Txt bold>{money(c.total)} · {pct}%</Txt></View>
                <View style={{ height: 12, marginTop: 8 }}><Grow to={pct}><View style={{ height: '100%', borderRadius: 6, backgroundColor: chartColors[i % chartColors.length], boxShadow: 'inset 0px 3px 2px rgba(255,255,255,0.45), inset 0px -3px 3px rgba(0,0,0,0.2)' }} /></Grow></View>
              </Glass>
            </Pressable>
            {picked === c.categoryId && inPeriod.filter((x) => x.categoryId === picked).slice(0, 20).map((x) => <TxnRow key={x.id} txn={x} />)}
          </View>
        );
      })}
      <Txt bold size={18} style={{ marginVertical: 10 }}>Last 6 months</Txt>
      <Glass>
        {history.map((h) => (
          <View key={h.label} style={{ paddingVertical: 6 }}>
            <Txt bold size={13}>{h.label}</Txt>
            <Txt sub size={12}>In {money(h.income)} · Out {money(h.expense)}</Txt>
            <Txt size={12} color={h.savings < 0 ? t.error : t.success}>Saved {money(h.savings)}</Txt>
          </View>
        ))}
      </Glass>
    </Screen>
  );
}
