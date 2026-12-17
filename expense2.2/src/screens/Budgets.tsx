import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useStore, useMoney, useScope, startDayOf } from '../state/store';
import { AccountScope } from '../components/AccountScope';
import { Button, Chips, confirm, Empty, Glass, IconButton, Input, Progress, Screen, Sheet, Txt } from '../components/ui';
import { TxnRow } from '../components/money';
import { budgetStatus } from '../domain/calc';
import { newId, upsert } from '../db/repo';
import { parseAmount, toDecimal } from '../domain/money';
import { isValidDate, longDate, today } from '../domain/dates';
import type { Budget } from '../db/types';
import { useTheme } from '../theme';
import { Donut } from '../components/three';
import { DateField } from '../components/calendar';

export default function Budgets() {
  const { budgets, categories, settings, mutate } = useStore();
  const { txns } = useScope();
  const money = useMoney();
  const t = useTheme();
  const [edit, setEdit] = useState<Budget | null>(null);
  const [detail, setDetail] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const start = startDayOf(settings);
  const nameOf = (b: Budget) => categories.find((c) => c.id === b.categoryId)?.name ?? 'Overall';

  const openForm = (b?: Budget) => {
    setAmount(b ? toDecimal(b.amount) : '');
    setEdit(b ?? { id: newId(), period: 'monthly', categoryId: null, amount: 0, startDate: today(), endDate: today() });
  };
  const patch = (p: Partial<Budget>) => setEdit((e) => e && { ...e, ...p });
  const save = async () => {
    const minor = parseAmount(amount);
    if (!minor) throw new Error('Enter a budget amount greater than zero.');
    const b = edit!;
    if (b.period === 'custom' && !(isValidDate(b.startDate!) && isValidDate(b.endDate!) && b.startDate! <= b.endDate!))
      throw new Error('Enter a valid start and end date.');
    if (b.period !== 'custom' && budgets.some((x) => x.id !== b.id && x.period === b.period && x.categoryId === b.categoryId))
      throw new Error('That budget already exists. Edit it instead.');
    await mutate((db) => upsert(db, 'budgets', { ...b, amount: minor }));
    setEdit(null);
  };

  return (
    <Screen title="Budgets" right={<IconButton icon="add" label="Add budget" onPress={() => openForm()} />}>
      <AccountScope />
      {!budgets.length && <Empty icon="wallet-outline" text="Set a spending limit to see your progress here." />}
      {budgets.map((b) => {
        const s = budgetStatus(b, txns, today(), start);
        const open = detail === b.id;
        const list = open ? txns.filter((x) => x.type === 'expense' && x.date >= s.range.from && x.date <= s.range.to && (!b.categoryId || x.categoryId === b.categoryId)) : [];
        return (
          <View key={b.id}>
            <Pressable accessibilityRole="button" accessibilityLabel={`${nameOf(b)} budget, ${s.percent}% used`} onPress={() => setDetail(open ? null : b.id)}>
              <Glass>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Txt bold size={17}>{nameOf(b)}</Txt><Donut size={72} percent={s.percent} color={s.percent >= 100 ? '#EF4444' : '#14A3A8'}><Txt bold size={13}>{s.percent}%</Txt></Donut></View>
                <Txt sub size={12}>{b.period} · {longDate(s.range.from)} – {longDate(s.range.to)}</Txt>
                <Progress percent={s.percent} />
                <Txt sub>Spent {money(s.spent)} of {money(b.amount)}</Txt>
                <Txt bold color={s.remaining < 0 ? t.error : t.success}>{s.remaining < 0 ? `Over by ${money(-s.remaining)}` : `${money(s.remaining)} remaining`}</Txt>
              </Glass>
            </Pressable>
            {open && (
              <View style={{ marginBottom: 12 }}>
                {list.slice(0, 20).map((x) => <TxnRow key={x.id} txn={x} />)}
                <Button label="Edit budget" kind="secondary" onPress={() => openForm(b)} />
                <Button label="Delete budget" kind="danger" onPress={() => confirm('Delete budget?', 'Your transactions are kept.', 'Delete', () => mutate((db) => db.run('DELETE FROM budgets WHERE id=?', [b.id])))} />
              </View>
            )}
          </View>
        );
      })}
      <Sheet visible={!!edit} title="Budget" onClose={() => setEdit(null)}>
        {edit && (
          <>
            <Input label="Limit" big keyboardType="decimal-pad" value={amount} onChangeText={setAmount} />
            <Chips label="Period" value={edit.period} onChange={(period) => patch({ period })} options={[{ value: 'monthly', label: 'Monthly' }, { value: 'weekly', label: 'Weekly' }, { value: 'custom', label: 'Custom' }]} />
            {edit.period === 'custom' && (
              <>
                <DateField label="Start date" date={edit.startDate ?? ''} onChange={(startDate) => patch({ startDate })} />
                <DateField label="End date" date={edit.endDate ?? ''} min={edit.startDate ?? undefined} onChange={(endDate) => patch({ endDate })} />
              </>
            )}
            <Chips label="Applies to" value={edit.categoryId ?? ''} onChange={(c) => patch({ categoryId: c || null })}
              options={[{ value: '', label: 'Overall' }, ...categories.filter((c) => c.type === 'expense' && !c.archived).map((c) => ({ value: c.id, label: c.name }))]} />
            <Button label="Save budget" onPress={save} />
          </>
        )}
      </Sheet>
    </Screen>
  );
}
