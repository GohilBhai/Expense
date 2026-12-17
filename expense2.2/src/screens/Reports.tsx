import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { Nav } from '../navigation/types';
import { useStore, useMoney, useScope, startDayOf } from '../state/store';
import { AccountScope } from '../components/AccountScope';
import { Empty, Glass, IconButton, Screen, Segmented, Txt } from '../components/ui';
import { LineChart, TxnRow } from '../components/money';
import { byCategory, series, Span, totals } from '../domain/calc';
import { addDays, addMonths, daysIn, fromISO, longDate, monthLabel, monthRange, today, weekRange, yearRange } from '../domain/dates';
import { useTheme } from '../theme';
import { Grow, Pie3D } from '../components/three';

export default function Reports() {
  const { categories, settings } = useStore();
  const { txns } = useScope();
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
      <AccountScope />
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
          <Pie3D data={cats.map((c, i) => ({ value: c.total, color: t.chart[i % t.chart.length], label: categories.find((x) => x.id === c.categoryId)?.name ?? '' }))}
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
                <View style={{ height: 12, marginTop: 8 }}><Grow to={pct}><View style={{ height: '100%', borderRadius: 6, backgroundColor: t.chart[i % t.chart.length], boxShadow: 'inset 0px 3px 2px rgba(255,255,255,0.45), inset 0px -3px 3px rgba(0,0,0,0.2)' }} /></Grow></View>
              </Glass>
            </Pressable>
            {picked === c.categoryId && inPeriod.filter((x) => x.categoryId === picked).slice(0, 20).map((x) => <TxnRow key={x.id} txn={x} />)}
          </View>
        );
      })}
      <Txt bold size={18} style={{ marginVertical: 10 }}>Last 6 months</Txt>
      <SixMonths history={history} />
    </Screen>
  );
}

/** Six months side by side: income, spending and what was saved, with a bar showing each month's spending. */
function SixMonths({ history }: { history: { label: string; income: number; expense: number; savings: number }[] }) {
  const t = useTheme();
  const money = useMoney();
  const top = Math.max(1, ...history.map((h) => h.expense));
  const sum = history.reduce((a, h) => ({ income: a.income + h.income, expense: a.expense + h.expense, savings: a.savings + h.savings }), { income: 0, expense: 0, savings: 0 });
  const cell = (text: string, color?: string, bold?: boolean, flex = 1) => (
    <Txt size={12} bold={bold} color={color} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ flex, textAlign: 'right' }}>{text}</Txt>
  );
  const head = (text: string, flex = 1) => <Txt sub size={11} bold style={{ flex, textAlign: 'right' }}>{text}</Txt>;
  return (
    <Glass still>
      <View accessibilityRole="header" style={{ flexDirection: 'row', paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: t.border, gap: 6 }}>
        <Txt sub size={11} bold style={{ flex: 1.15 }}>Month</Txt>{head('Income')}{head('Spent')}{head('Saved')}
      </View>
      {history.map((h, i) => (
        <View key={h.label} accessible accessibilityLabel={`${h.label}: income ${money(h.income)}, spent ${money(h.expense)}, saved ${money(h.savings)}`}
          style={{ paddingVertical: 9, backgroundColor: i % 2 ? 'transparent' : t.sheet, marginHorizontal: -6, paddingHorizontal: 6, borderRadius: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Txt bold size={12} style={{ flex: 1.15 }} numberOfLines={1}>{h.label}</Txt>
            {cell(money(h.income), t.success)}{cell(money(h.expense), t.error)}{cell(money(h.savings), h.savings < 0 ? t.error : t.success, true)}
          </View>
          <View style={{ height: 5, borderRadius: 3, backgroundColor: t.border, marginTop: 6, overflow: 'hidden' }}>
            <View style={{ height: 5, borderRadius: 3, width: `${Math.max(h.expense ? 3 : 0, Math.round((h.expense / top) * 100))}%`, backgroundColor: t.accent }} />
          </View>
        </View>
      ))}
      <View style={{ flexDirection: 'row', gap: 6, paddingTop: 10, marginTop: 4, borderTopWidth: 1, borderTopColor: t.border }}>
        <Txt bold size={12} style={{ flex: 1.15 }}>Total</Txt>
        {cell(money(sum.income), t.success, true)}{cell(money(sum.expense), t.error, true)}{cell(money(sum.savings), sum.savings < 0 ? t.error : t.success, true)}
      </View>
      <Txt sub size={11} style={{ marginTop: 8 }}>Bars show spending compared with the busiest month.</Txt>
    </Glass>
  );
}
