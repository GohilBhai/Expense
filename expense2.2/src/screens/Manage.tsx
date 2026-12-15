import React, { useState } from 'react';
import { useStore, useMoney } from '../state/store';
import { Pressable, View } from 'react-native';
import { Button, CatIcon, Chips, confirm, Empty, IconButton, IconName, Input, Row, Screen, Segmented, Sheet, Txt } from '../components/ui';
import { cleanEmoji, EMOJI_PALETTE, ICON_LIBRARY, isEmojiIcon } from '../domain/icons';
import { useTheme } from '../theme';
import { TxnRow } from '../components/money';
import { archiveAccount, archiveCategory, newId, upsert } from '../db/repo';
import { accountBalances, totals } from '../domain/calc';
import { parseAmount, toDecimal } from '../domain/money';
import { occurrence } from '../domain/recurrence';
import { longDate, monthRange, today } from '../domain/dates';
import type { Account, Category } from '../db/types';
import { useNavigation } from '@react-navigation/native';
import type { Nav } from '../navigation/types';

const back = (nav: Nav) => <IconButton icon="arrow-back" label="Back" onPress={() => nav.goBack()} />;

export function Accounts() {
  const nav = useNavigation<Nav>();
  const { accounts, txns, mutate } = useStore();
  const money = useMoney();
  const [edit, setEdit] = useState<Account | null>(null);
  const [opening, setOpening] = useState('');
  const balances = accountBalances(accounts, txns, today());
  const open = (a?: Account) => {
    setOpening(a ? toDecimal(a.openingBalance) : '');
    setEdit(a ?? { id: newId(), name: '', kind: 'bank', openingBalance: 0, archived: 0 });
  };
  const save = async () => {
    const negative = opening.trim().startsWith('-');
    const minor = opening.trim() ? parseAmount(opening.trim().replace(/^-/, '')) : 0;
    if (!edit!.name.trim()) throw new Error('Enter an account name.');
    if (minor === null) throw new Error('Enter a valid opening balance.');
    await mutate((db) => upsert(db, 'accounts', { ...edit!, name: edit!.name.trim(), openingBalance: negative ? -minor : minor }));
    setEdit(null);
  };
  const exists = edit && accounts.some((a) => a.id === edit.id);
  return (
    <Screen title="Accounts" right={back(nav)}>
      {accounts.filter((a) => !a.archived).map((a) => <Row key={a.id} icon="card-outline" title={a.name} subtitle={a.kind} value={money(balances[a.id])} onPress={() => open(a)} />)}
      <Button label="Add account" icon="add" onPress={() => open()} />
      <Button label="Transfer money" kind="secondary" icon="swap-horizontal" onPress={() => nav.navigate('TxnForm', { type: 'transfer' })} />
      <Sheet visible={!!edit} title="Account" onClose={() => setEdit(null)}>
        {edit && (
          <>
            <Input label="Name" value={edit.name} onChangeText={(name) => setEdit({ ...edit, name })} maxLength={40} />
            <Chips label="Type" value={edit.kind} onChange={(kind) => setEdit({ ...edit, kind })} options={(['cash', 'bank', 'savings', 'credit', 'debit', 'wallet'] as const).map((k) => ({ value: k, label: k }))} />
            <Input label="Opening balance (use - for money owed)" keyboardType="numbers-and-punctuation" value={opening} onChangeText={setOpening} />
            <Button label="Save account" onPress={save} />
            {exists && <Button label="Remove account" kind="danger" onPress={() => confirm('Remove account?', 'Its history is kept, and it leaves your balance and pickers.', 'Remove', async () => { await mutate((db) => archiveAccount(db, edit.id)); setEdit(null); })} />}
            {exists && <Txt bold style={{ marginVertical: 8 }}>History</Txt>}
            {txns.filter((x) => x.accountId === edit.id || x.toAccountId === edit.id).slice(0, 30).map((x) => <TxnRow key={x.id} txn={x} />)}
          </>
        )}
      </Sheet>
    </Screen>
  );
}

/** Pick a built-in symbol or any emoji; the preview shows exactly what the category will look like. */
export function IconPicker({ value, color, onChange }: { value: string; color: string; onChange: (icon: string) => void }) {
  const t = useTheme();
  const [tab, setTab] = useState<'icons' | 'emoji'>(isEmojiIcon(value) ? 'emoji' : 'icons');
  const [typed, setTyped] = useState('');
  const cell = (key: string, icon: string) => {
    const on = icon === value;
    return (
      <Pressable key={key} accessibilityRole="button" accessibilityLabel={`Icon ${icon}`} accessibilityState={{ selected: on }} onPress={() => onChange(icon)}
        style={{ width: '16.66%', aspectRatio: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: on ? color : 'transparent' }}>
        <CatIcon name={icon} size={22} color={on ? '#fff' : t.text} />
      </Pressable>
    );
  };
  return (
    <View style={{ marginBottom: 12 }}>
      <Txt sub size={13} style={{ marginBottom: 6 }}>Icon</Txt>
      <View style={{ alignItems: 'center', marginBottom: 10 }}>
        <View accessibilityLabel="Selected icon" style={{ width: 64, height: 64, borderRadius: 22, backgroundColor: `${color}33`, alignItems: 'center', justifyContent: 'center' }}>
          <CatIcon name={value} size={32} color={color} />
        </View>
      </View>
      <Segmented value={tab} onChange={setTab} options={[{ value: 'icons', label: 'Icons' }, { value: 'emoji', label: 'Emoji' }]} />
      {tab === 'icons'
        ? <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{ICON_LIBRARY.map((i) => cell(i, i))}</View>
        : (
          <>
            <Input label="Type or paste any emoji" value={typed} maxLength={16} placeholder="🙂"
              onChangeText={(raw) => { setTyped(raw); const e = cleanEmoji(raw); if (e) onChange(e); }} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{EMOJI_PALETTE.map((e) => cell(e, e))}</View>
          </>
        )}
    </View>
  );
}
const COLORS = ['#F97316', '#16A34A', '#0EA5E9', '#EC4899', '#8B5CF6', '#EF4444', '#CA8A04', '#64748B'];

export function Categories() {
  const nav = useNavigation<Nav>();
  const { categories, txns, mutate } = useStore();
  const money = useMoney();
  const [edit, setEdit] = useState<Category | null>(null);
  const [type, setType] = useState<'expense' | 'income'>('expense');
  const month = monthRange(today());
  const spent = (id: string) => totals(txns.filter((t) => t.categoryId === id), month)[type];
  const exists = edit && categories.some((c) => c.id === edit.id);
  return (
    <Screen title="Categories" right={back(nav)}>
      <Chips value={type} onChange={setType} options={[{ value: 'expense', label: 'Expense' }, { value: 'income', label: 'Income' }]} />
      <Button label="Add category" icon="add" onPress={() => setEdit({ id: newId(), name: '', type, icon: ICON_LIBRARY[0], color: COLORS[0], archived: 0 })} />
      {categories.filter((c) => c.type === type && !c.archived).map((c) => <Row key={c.id} icon={c.icon} iconColor={c.color} title={c.name} value={money(spent(c.id))} onPress={() => setEdit(c)} />)}
      <Sheet visible={!!edit} title="Category" onClose={() => setEdit(null)}>
        {edit && (
          <>
            <Input label="Name" value={edit.name} onChangeText={(name) => setEdit({ ...edit, name })} maxLength={30} />
            <Chips label="Colour" value={edit.color} onChange={(color) => setEdit({ ...edit, color })} options={COLORS.map((c, i) => ({ value: c, label: ['Orange', 'Green', 'Blue', 'Pink', 'Purple', 'Red', 'Gold', 'Grey'][i] }))} />
            <IconPicker value={edit.icon} color={edit.color} onChange={(icon) => setEdit({ ...edit, icon })} />
            <Button label="Save category" onPress={async () => {
              if (!edit.name.trim()) throw new Error('Enter a category name.');
              if (!edit.icon) throw new Error('Choose an icon.');
              await mutate((db) => upsert(db, 'categories', { ...edit, name: edit.name.trim() }));
              setEdit(null);
            }} />
            {exists && <Button label="Delete category" kind="danger" onPress={() => confirm('Delete category?', 'Past transactions keep this category. Its budget is removed and its recurring entries stop.', 'Delete', async () => { await mutate((db) => archiveCategory(db, edit.id)); setEdit(null); })} />}
          </>
        )}
      </Sheet>
    </Screen>
  );
}

export function Recurring() {
  const nav = useNavigation<Nav>();
  const { recurring, categories, mutate } = useStore();
  const money = useMoney();
  return (
    <Screen title="Recurring" right={back(nav)}>
      <Button label="New recurring entry" icon="add" onPress={() => nav.navigate('TxnForm', { type: 'expense' })} />
      <Txt sub style={{ marginBottom: 12 }}>Choose “Repeat” when adding a transaction. Due entries are recorded when you open the app.</Txt>
      {!recurring.length && <Empty icon="repeat-outline" text="No recurring entries yet." />}
      {recurring.map((r) => (
        <Row key={r.id} icon={r.active ? 'repeat' : 'pause'}
          title={r.description || categories.find((c) => c.id === r.categoryId)?.name || 'Transfer'}
          subtitle={`${r.interval > 1 ? `Every ${r.interval} ${{ daily: 'days', weekly: 'weeks', monthly: 'months', yearly: 'years' }[r.frequency]}` : r.frequency[0].toUpperCase() + r.frequency.slice(1)} · ${r.active ? 'next ' + longDate(occurrence(r, r.count)) : 'stopped'}`}
          value={money(r.amount)}
          onPress={r.active ? () => confirm('Stop repeating?', 'Entries already recorded are kept.', 'Stop', () => mutate((db) => db.run('UPDATE recurring SET active=0 WHERE id=?', [r.id]))) : undefined} />
      ))}
    </Screen>
  );
}
