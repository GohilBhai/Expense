import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { DateField } from '../components/calendar';
import { Button, Chips, confirm, Empty, Glass, IconButton, IconGrid, Input, Row, Screen, Segmented, Sheet, Txt } from '../components/ui';
import { deleteRecurring, newId, saveRecurring, setRecurringActive, skipRecurring } from '../db/repo';
import type { Recurring as Rule, TxType } from '../db/types';
import { longDate, shortDate, today } from '../domain/dates';
import { everyone, SELF } from '../domain/family';
import { parseAmount, toDecimal } from '../domain/money';
import { Frequency, nextDue, perMonth, reschedule, statusOf, upcoming } from '../domain/recurrence';
import { useMoney, useScope, useStore } from '../state/store';
import { useTheme } from '../theme';
import { showToast } from '../components/toast';
import type { Nav } from '../navigation/types';

const UNIT = { daily: 'day', weekly: 'week', monthly: 'month', yearly: 'year' } as const;
const FREQ: { value: Frequency; label: string }[] = [{ value: 'daily', label: 'Daily' }, { value: 'weekly', label: 'Weekly' }, { value: 'monthly', label: 'Monthly' }, { value: 'yearly', label: 'Yearly' }];
export const cadence = (r: Pick<Rule, 'frequency' | 'interval'>) => (r.interval > 1 ? `Every ${r.interval} ${UNIT[r.frequency]}s` : FREQ.find((f) => f.value === r.frequency)!.label);

interface Draft { id: string; type: TxType; amount: string; categoryId: string; accountId: string; toAccountId: string; description: string; method: string; frequency: Frequency; every: string; next: string; end: string; memberId: string }

/** Repeating entries: create, edit, pause, skip and delete. Past entries are never changed. */
export default function Recurring() {
  const nav = useNavigation<Nav>();
  const t = useTheme();
  const money = useMoney();
  const { categories, members, settings, recurring, mutate } = useStore();
  const { scope } = useScope();
  const every = useStore((s) => s.accounts);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [existing, setExisting] = useState<Rule | null>(null);

  const list = useMemo(() => recurring.filter((r) => !scope || r.accountId === scope || r.toAccountId === scope), [recurring, scope]);
  const groups = (['active', 'paused', 'ended'] as const).map((k) => ({ k, items: list.filter((r) => statusOf(r) === k).sort((a, b) => nextDue(a).localeCompare(nextDue(b))) })).filter((g) => g.items.length);
  const active = list.filter((r) => statusOf(r) === 'active' && r.type !== 'transfer');
  const out = active.filter((r) => r.type === 'expense').reduce((n, r) => n + perMonth(r), 0);
  const inc = active.filter((r) => r.type === 'income').reduce((n, r) => n + perMonth(r), 0);
  const live = every.filter((a) => !a.archived || a.id === existing?.accountId || a.id === existing?.toAccountId);
  const name = (id: string) => every.find((a) => a.id === id)?.name ?? '';

  const open = (r?: Rule) => {
    setExisting(r ?? null);
    setDraft(r ? {
      id: r.id, type: r.type, amount: toDecimal(r.amount), categoryId: r.categoryId ?? '', accountId: r.accountId, toAccountId: r.toAccountId ?? '',
      description: r.description, method: r.paymentMethod || 'UPI', frequency: r.frequency, every: String(r.interval), next: nextDue(r), end: r.endDate ?? '', memberId: r.memberId ?? SELF,
    } : {
      id: newId(), type: 'expense', amount: '', categoryId: '', accountId: live.find((a) => a.id === scope)?.id ?? live[0]?.id ?? '', toAccountId: '',
      description: '', method: 'UPI', frequency: 'monthly', every: '1', next: today(), end: '', memberId: SELF,
    });
  };
  const patch = (p: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...p } : d));

  const save = async () => {
    if (!draft) return;
    const amount = parseAmount(draft.amount);
    if (!amount) throw new Error('Enter an amount greater than zero, with up to 2 decimals.');
    const interval = Math.max(1, Math.min(365, Math.trunc(Number(draft.every) || 1)));
    const base = {
      id: draft.id, type: draft.type, amount, categoryId: draft.type === 'transfer' ? null : draft.categoryId || null, accountId: draft.accountId,
      toAccountId: draft.type === 'transfer' ? draft.toAccountId || null : null, description: draft.description.trim(),
      paymentMethod: draft.type === 'transfer' ? '' : draft.method, memberId: draft.memberId === SELF ? null : draft.memberId, endDate: draft.end || null, active: existing?.active ?? 1,
    };
    const schedule = existing
      ? reschedule(existing, { frequency: draft.frequency, interval, nextDate: draft.next })
      : { frequency: draft.frequency, interval, startDate: draft.next, count: 0 };
    await mutate((db) => saveRecurring(db, { ...base, ...schedule }, today()));
    setDraft(null);
    showToast(existing ? 'Repeating entry updated' : 'Repeating entry added');
  };

  const cats = categories.filter((c) => draft && c.type === draft.type && (!c.archived || c.id === draft.categoryId));
  const preview = draft && draft.next ? upcoming({ frequency: draft.frequency, interval: Math.max(1, Number(draft.every) || 1), startDate: draft.next, count: 0, active: 1, endDate: draft.end || null }, 3) : [];
  const status = existing && statusOf(existing);

  return (
    <Screen title="Recurring" right={<IconButton icon="arrow-back" label="Back" onPress={() => nav.goBack()} />}>
      <Button label="New repeating entry" icon="add" onPress={() => open()} />
      {list.length > 0 && (
        <Glass still style={{ flexDirection: 'row' }}>
          {([['Repeating expenses', out, t.error], ['Repeating income', inc, t.success]] as const).map(([label, v, color]) => (
            <View key={label} style={{ flex: 1, alignItems: 'center' }}>
              <Txt sub size={11}>{label}</Txt>
              <Txt bold size={15} color={color} numberOfLines={1}>{money(v)}</Txt>
              <Txt sub size={11}>about each month</Txt>
            </View>
          ))}
        </Glass>
      )}
      {!list.length && <Empty icon="repeat-outline" text={scope ? 'No repeating entries for this account.' : 'No repeating entries yet. Add rent, salary, bills or subscriptions once and they record themselves.'} />}
      {groups.map(({ k, items }) => (
        <View key={k}>
          <Txt bold size={15} style={{ marginTop: 14, marginBottom: 8 }}>{{ active: 'Active', paused: 'Paused', ended: 'Ended' }[k]} ({items.length})</Txt>
          {items.map((r) => (
            <Row key={r.id} icon={k === 'active' ? 'repeat' : k === 'paused' ? 'pause' : 'checkmark-done'} iconColor={k === 'active' ? undefined : t.sub}
              title={r.description || categories.find((c) => c.id === r.categoryId)?.name || 'Transfer'}
              subtitle={`${cadence(r)} · ${k === 'active' ? `next ${shortDate(nextDue(r))}` : k === 'paused' ? 'paused' : `ended ${shortDate(r.endDate!)}`} · ${r.type === 'transfer' ? `${name(r.accountId)} to ${name(r.toAccountId ?? '')}` : name(r.accountId)}`}
              value={`${r.type === 'income' ? '+' : r.type === 'expense' ? '-' : ''}${money(r.amount)}`} valueColor={r.type === 'income' ? t.success : r.type === 'expense' ? t.error : undefined}
              onPress={() => open(r)} />
          ))}
        </View>
      ))}
      <Txt sub size={12} style={{ marginTop: 12, marginBottom: 8 }}>Due entries are recorded when you open the app. Editing a repeating entry changes only future entries; ones already recorded stay as they are.</Txt>

      <Sheet visible={!!draft} title={existing ? 'Repeating entry' : 'New repeating entry'} onClose={() => setDraft(null)}>
        {draft && (
          <>
            {!existing && <Segmented value={draft.type} onChange={(type) => patch({ type, categoryId: '' })} options={[{ value: 'expense', label: 'Expense' }, { value: 'income', label: 'Income' }, { value: 'transfer', label: 'Transfer' }]} />}
            <Input label="Amount" big keyboardType="decimal-pad" placeholder="0.00" value={draft.amount} onChangeText={(amount) => patch({ amount })} />
            <Input label="Description" value={draft.description} onChangeText={(description) => patch({ description })} maxLength={120} />
            {draft.type !== 'transfer' && <IconGrid label="Category" value={draft.categoryId} onChange={(categoryId) => patch({ categoryId })} options={cats.map((c) => ({ value: c.id, label: c.name, icon: c.icon, color: c.color }))} />}
            <Chips label={draft.type === 'transfer' ? 'From account' : 'Account'} value={draft.accountId} onChange={(accountId) => patch({ accountId, toAccountId: draft.toAccountId === accountId ? '' : draft.toAccountId })} options={live.map((a) => ({ value: a.id, label: a.name }))} />
            {draft.type === 'transfer' && (live.length > 1
              ? <Chips label="To account" value={draft.toAccountId} onChange={(toAccountId) => patch({ toAccountId })} options={live.filter((a) => a.id !== draft.accountId).map((a) => ({ value: a.id, label: a.name }))} />
              : <Txt sub style={{ marginBottom: 12 }}>Add a second account to repeat transfers.</Txt>)}
            {members.length > 0 && <Chips label="Family member" value={draft.memberId} onChange={(memberId) => patch({ memberId })} options={everyone(members, settings.name).filter((m) => !m.archived || m.id === draft.memberId).map((m) => ({ value: m.id, label: m.name }))} />}
            {draft.type !== 'transfer' && <Chips label="Payment method" value={draft.method} onChange={(method) => patch({ method })} options={['Cash', 'UPI', 'Card', 'Bank transfer', 'Other'].map((m) => ({ value: m, label: m }))} />}
            <Chips label="Repeats" value={draft.frequency} onChange={(frequency) => patch({ frequency })} options={FREQ} />
            <Input label={`Every how many ${UNIT[draft.frequency]}s`} value={draft.every} onChangeText={(every) => patch({ every: every.replace(/[^0-9]/g, '') })} keyboardType="number-pad" maxLength={3} />
            <DateField label={existing ? 'Next date' : 'First date'} date={draft.next} onChange={(next) => patch({ next, end: draft.end && draft.end < next ? '' : draft.end })} />
            <DateField label="Stops after (optional)" date={draft.end} clearable min={draft.next} onChange={(end) => patch({ end })} />
            {preview.length > 0 && <Txt sub size={12} style={{ marginBottom: 12 }}>Upcoming: {preview.map((d) => longDate(d)).join(' · ')}{draft.end ? '' : ' …'}</Txt>}
            <Button label="Save" onPress={save} />
            {existing && status !== 'ended' && (
              <>
                {status === 'active' && <Button label="Skip next entry" kind="secondary" onPress={() => confirm('Skip next entry?', `The entry due on ${longDate(nextDue(existing))} will not be recorded.`, 'Skip', async () => { await mutate((db) => skipRecurring(db, existing.id)); setDraft(null); showToast('Next entry skipped'); })} />}
                <Button label={status === 'active' ? 'Pause' : 'Resume'} kind="secondary" onPress={async () => { await mutate((db) => setRecurringActive(db, existing.id, status !== 'active', today())); setDraft(null); showToast(status === 'active' ? 'Paused' : 'Resumed'); }} />
              </>
            )}
            {existing && <Button label="Delete repeating entry" kind="danger" onPress={() => confirm('Delete this repeating entry?', 'Entries already recorded are kept. Nothing new will be added.', 'Delete', async () => { await mutate((db) => deleteRecurring(db, existing.id)); setDraft(null); showToast('Deleted'); })} />}
          </>
        )}
      </Sheet>
    </Screen>
  );
}
