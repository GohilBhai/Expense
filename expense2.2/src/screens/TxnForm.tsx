import React, { useState } from 'react';
import { View } from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { useScope, useStore } from '../state/store';
import { Button, Chips, confirm, IconGrid, IconName, Input, Screen, Segmented, Txt, IconButton } from '../components/ui';
import { DateField } from '../components/calendar';
import { showToast } from '../components/toast';
import { deleteTxn, newId, saveTxn, upsert, processRecurring } from '../db/repo';
import { parseAmount, toDecimal } from '../domain/money';
import { isValidDate, nowTime, today } from '../domain/dates';
import { occurrence, Frequency } from '../domain/recurrence';
import { everyone, SELF } from '../domain/family';
import type { TxType } from '../db/types';
import type { Nav, Routes } from '../navigation/types';

export default function TxnForm() {
  const nav = useNavigation<Nav>();
  const params = useRoute<RouteProp<Routes, 'TxnForm'>>().params ?? {};
  const { txns, categories, accounts, members, settings, mutate, saveEntry, removeEntry } = useStore();
  const { scope } = useScope();
  const found = txns.find((t) => t.id === params.id);
  const editing = !!found && !params.copy;
  const live = accounts.filter((a) => !a.archived || a.id === found?.accountId || a.id === found?.toAccountId);

  const [type, setType] = useState<TxType>(found?.type ?? params.type ?? 'expense');
  const [amount, setAmount] = useState(found ? toDecimal(found.amount) : '');
  const [categoryId, setCategory] = useState(found?.categoryId ?? '');
  const [accountId, setAccount] = useState(found?.accountId ?? live.find((a) => a.id === scope)?.id ?? live[0]?.id ?? '');
  const [toAccountId, setTo] = useState(found?.toAccountId ?? '');
  const [description, setDescription] = useState(found?.description ?? '');
  const [notes, setNotes] = useState(found?.notes ?? '');
  const [method, setMethod] = useState(found?.paymentMethod ?? 'UPI');
  const [date, setDate] = useState(params.copy ? today() : found?.date ?? params.date ?? today());
  const [time, setTime] = useState(found?.time ?? nowTime());
  const [memberId, setMember] = useState(params.memberId ?? found?.memberId ?? SELF);
  const [repeat, setRepeat] = useState<Frequency | ''>('');
  const [every, setEvery] = useState('1');

  const save = async () => {
    const minor = parseAmount(amount);
    if (!minor) throw new Error('Enter an amount greater than zero, with up to 2 decimals.');
    if (!isValidDate(date)) throw new Error('Enter a valid date (YYYY-MM-DD).');
    const stamp = new Date().toISOString();
    const base = {
      type, amount: minor, categoryId: type === 'transfer' ? null : categoryId || null, accountId,
      toAccountId: type === 'transfer' ? toAccountId || null : null, description: description.trim(), paymentMethod: method,
      memberId: memberId === SELF ? null : memberId,
    };
    const recurringId = repeat ? newId() : found?.recurringId ?? null;
    const id = editing ? found.id : repeat ? `${recurringId}@${date}` : newId();
    const entry = {
      ...base, id, notes: notes.trim(), date, time,
      recurringId: params.copy ? (repeat ? recurringId : null) : recurringId,
      createdAt: editing ? found.createdAt : stamp, updatedAt: stamp,
    };
    if (!repeat) {
      await saveEntry(entry);
      nav.goBack();
      showToast(editing ? 'Changes saved' : 'Saved');
      return;
    }
    await mutate(async (db) => {
      await db.transaction(async () => {
        if (repeat) {
          const rule = { ...base, id: recurringId!, frequency: repeat, interval: Math.max(1, Number(every) || 1), startDate: date, count: 1, active: 1 };
          await upsert(db, 'recurring', rule);
        }
        await saveTxn(db, {
          ...base, id, notes: notes.trim(), date, time,
          recurringId: params.copy ? (repeat ? recurringId : null) : recurringId,
          createdAt: editing ? found.createdAt : stamp, updatedAt: stamp,
        });
      });
      await processRecurring(db, today());
    });
    nav.goBack();
    showToast(editing ? 'Changes saved' : 'Saved');
  };

  const cats = categories.filter((c) => c.type === type && (!c.archived || c.id === found?.categoryId));
  const accountOptions = live.map((a) => ({ value: a.id, label: a.name }));
  const next = repeat && isValidDate(date) ? occurrence({ frequency: repeat, interval: Math.max(1, Number(every) || 1), startDate: date }, 1) : '';

  return (
    <Screen title={`${editing ? 'Edit' : 'Add'} ${type}`} right={<IconButton icon="close" label="Close" onPress={() => nav.goBack()} />}
      footer={<Button label="Save" onPress={save} />}>
      {!editing && <Segmented value={type} onChange={(v) => { setType(v); setCategory(''); }} options={[{ value: 'expense', label: 'Expense' }, { value: 'income', label: 'Income' }, { value: 'transfer', label: 'Transfer' }]} />}
      <Input label="Amount" big keyboardType="decimal-pad" placeholder="0.00" value={amount} onChangeText={setAmount} autoFocus={!found} />
      <DateField label="Date and time" date={date} time={time} onChange={(d, tm) => { setDate(d); setTime(tm); }} />
      {members.length > 0 && <Chips label="Family member" value={memberId} onChange={setMember}
        options={everyone(members, settings.name).filter((m) => !m.archived || m.id === found?.memberId).map((m) => ({ value: m.id, label: m.name }))} />}
      {type !== 'transfer' && <IconGrid label="Category" value={categoryId} onChange={setCategory} options={cats.map((c) => ({ value: c.id, label: c.name, icon: c.icon, color: c.color }))} />}
      <Chips label={type === 'transfer' ? 'From account' : 'Account'} value={accountId} onChange={setAccount} options={accountOptions} />
      {type === 'transfer' && (accountOptions.length > 1
        ? <Chips label="To account" value={toAccountId} onChange={setTo} options={accountOptions.filter((a) => a.value !== accountId)} />
        : <Txt sub style={{ marginBottom: 12 }}>Add a second account to make transfers.</Txt>)}
      <Input label="Description" value={description} onChangeText={setDescription} maxLength={120} />
      {type !== 'transfer' && <Chips label="Payment method" value={method} onChange={setMethod} options={['Cash', 'UPI', 'Card', 'Bank transfer', 'Other'].map((m) => ({ value: m, label: m }))} />}
      <Input label="Notes" value={notes} onChangeText={setNotes} multiline maxLength={500} />
      {!editing && (
        <>
          <Chips label="Repeat" value={repeat} onChange={setRepeat} options={[{ value: '', label: 'Never' }, { value: 'daily', label: 'Daily' }, { value: 'weekly', label: 'Weekly' }, { value: 'monthly', label: 'Monthly' }, { value: 'yearly', label: 'Yearly' }]} />
          {!!repeat && <Input label="Every how many days/weeks/months/years" value={every} onChangeText={setEvery} keyboardType="number-pad" />}
          {!!next && <Txt sub style={{ marginBottom: 12 }}>Next entry: {next}</Txt>}
        </>
      )}
      {editing && (
        <>
          <Txt sub size={12} style={{ textAlign: 'center', marginBottom: 8 }}>Created {new Date(found.createdAt).toLocaleString()} · Updated {new Date(found.updatedAt).toLocaleString()}</Txt>
          <Button label="Duplicate" kind="secondary" icon="copy-outline" onPress={() => nav.replace('TxnForm', { id: found.id, copy: true })} />
          <Button label="Delete" kind="danger" icon="trash-outline" onPress={() => confirm('Delete transaction?', 'You can undo this for a few seconds.', 'Delete', async () => {
            await removeEntry(found.id);
            nav.goBack();
            showToast('Transaction deleted', { label: 'Undo', run: () => saveEntry(found) });
          })} />
        </>
      )}
    </Screen>
  );
}
