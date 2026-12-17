import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useStore, useMoney, useScope, startDayOf } from '../state/store';
import { AccountScope } from '../components/AccountScope';
import { AccountCards, TxnRow } from '../components/money';
import { Button, Empty, Glass, IconButton, Progress, Row, Screen, Txt } from '../components/ui';
import { useTheme, useToggleTheme } from '../theme';
import { Donut, Pie3D } from '../components/three';
import { accountBalances, budgetStatus, byCategory, totals } from '../domain/calc';
import { addMonths, longDate, monthRange, today } from '../domain/dates';
import type { Nav } from '../navigation/types';

export default function Home() {
  const nav = useNavigation<Nav>();
  const t = useTheme();
  const toggleTheme = useToggleTheme();
  const gradients = t.gradients;
  const money = useMoney();
  const { budgets, categories, settings, members } = useStore();
  const { txns, accounts, account } = useScope();
  const [offset, setOffset] = useState(0);
  const start = startDayOf(settings);
  const range = monthRange(addMonths(monthRange(today(), start).from, offset), start);
  const sum = totals(txns, range);
  const balances = accountBalances(accounts, txns, today());
  const balance = accounts.filter((a) => !a.archived).reduce((n, a) => n + balances[a.id], 0);
  const overall = budgets.find((b) => b.period === 'monthly' && !b.categoryId);
  const status = overall && budgetStatus(overall, txns, range.from, start);
  const spending = byCategory(txns, range);
  // Five largest, with the rest grouped so the pie always adds up to the month's total.
  const rest = spending.slice(5).reduce((n, c) => n + c.total, 0);
  const slices = [...spending.slice(0, 5).map((c) => ({ value: c.total, label: categories.find((x) => x.id === c.categoryId)?.name ?? '' })),
    ...(rest ? [{ value: rest, label: 'Others' }] : [])].map((x, i) => ({ ...x, color: t.chart[i] }));
  const recent = txns.filter((x) => x.date >= range.from && x.date <= range.to).slice(0, 5);

  return (
    <Screen title="Wallet" right={<View style={{ flexDirection: 'row', gap: 10 }}><IconButton icon={t.dark ? 'sunny-outline' : 'moon-outline'} label={t.dark ? 'Switch to light theme' : 'Switch to dark theme'} onPress={toggleTheme} /><IconButton icon="person-outline" label="Account and settings" onPress={() => nav.navigate('Menu')} /></View>}>
      <AccountScope />
      <AccountCards onPress={() => nav.navigate('Accounts')} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <IconButton icon="chevron-back" label="Previous month" onPress={() => setOffset(offset - 1)} />
        <Txt bold>{longDate(range.from)} – {longDate(range.to)}</Txt>
        <IconButton icon="chevron-forward" label="Next month" onPress={() => setOffset(offset + 1)} />
      </View>
      <Glass>
        <Txt sub size={13}>{account ? `${account.name} balance` : 'Total balance'}</Txt>
        <Txt bold size={30}>{money(balance)}</Txt>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
          {([['Income', sum.income, gradients[1], 'arrow-down'], ['Expenses', sum.expense, gradients[0], 'arrow-up']] as const).map(([label, v, colors, icon]) => (
            <LinearGradient key={label} colors={colors} style={{ flex: 1, borderRadius: 18, padding: 12, boxShadow: `0px 4px 0px ${colors[0]}, inset 0px 2px 3px rgba(255,255,255,0.4)` }}>
              <Ionicons name={icon} size={18} color={t.onCard} />
              <Text style={{ color: t.onCard, fontSize: 12 }}>{label}</Text>
              <Text style={{ color: t.onCard, fontSize: 16, fontWeight: '800' }} numberOfLines={1} adjustsFontSizeToFit>{money(v)}</Text>
            </LinearGradient>
          ))}
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 }}>
          <Txt sub>Savings this month</Txt><Txt bold color={sum.savings < 0 ? t.error : t.success}>{money(sum.savings)}</Txt>
        </View>
      </Glass>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}><Button label="Expense" icon="remove" onPress={() => nav.navigate('TxnForm', { type: 'expense' })} /></View>
        <View style={{ flex: 1 }}><Button label="Income" icon="add" kind="secondary" onPress={() => nav.navigate('TxnForm', { type: 'income' })} /></View>
      </View>
      <Glass>
        <Txt bold>Monthly budget</Txt>
        {status ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 10 }}>
            <Donut percent={status.percent} color={status.percent >= 100 ? '#EF4444' : t.accent}><Txt bold>{status.percent}%</Txt></Donut>
            <View style={{ flex: 1 }}>
              <Txt sub>{money(status.spent)} of {money(overall.amount)}</Txt>
              <Txt bold color={status.remaining < 0 ? t.error : t.success}>{status.remaining < 0 ? `${money(-status.remaining)} over` : `${money(status.remaining)} left`}</Txt>
            </View>
          </View>
        ) : <Txt sub>No budget yet. Add one in the Budgets tab.</Txt>}
      </Glass>
      {slices.length > 0 && (
        <Glass>
          <Txt bold style={{ marginBottom: 6 }}>Top spending</Txt>
          <Pie3D data={slices} />
          {slices.map((c) => (
            <View key={c.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 }}>
              <View style={{ width: 12, height: 12, borderRadius: 4, backgroundColor: c.color }} />
              <Txt style={{ flex: 1 }}>{c.label}</Txt><Txt bold>{money(c.value)}</Txt>
            </View>
          ))}
        </Glass>
      )}
      <Row icon="people" iconColor="#7B5BE0" title="Family" subtitle={members.length ? 'Member-wise income, spending and reports' : 'Track each family member separately'} onPress={() => nav.navigate('Family')} />
      <Txt bold size={18} style={{ marginVertical: 10 }}>Recent transactions</Txt>
      {recent.length ? recent.map((x) => <TxnRow key={x.id} txn={x} onPress={() => nav.navigate('TxnForm', { id: x.id })} />)
        : <Empty text="Nothing recorded this month. Tap + to add your first entry." />}
      <Button label="View all transactions" kind="secondary" onPress={() => (nav as any).navigate('Transactions')} />
      <Button label="View reports" kind="secondary" onPress={() => (nav as any).navigate('Reports')} />
    </Screen>
  );
}
