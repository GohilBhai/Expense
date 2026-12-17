import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { startDayOf, useMoney, useScope, useStore } from '../state/store';
import { Button, Chips, confirm, Empty, Glass, IconButton, Input, Screen, Sheet, Txt } from '../components/ui';
import { TxnCard, useLookup } from '../components/txn';
import { Donut, Orb, Press3D } from '../components/three';
import { showToast } from '../components/toast';
import { archiveMember, newId, upsert } from '../db/repo';
import { everyone, inScope, MEMBER_COLORS, memberSummaries, SELF } from '../domain/family';
import { totals } from '../domain/calc';
import { addMonths, monthLabel, monthRange, today } from '../domain/dates';
import { useTheme } from '../theme';
import type { Member } from '../db/types';
import type { Nav } from '../navigation/types';

export default function Family() {
  const nav = useNavigation<Nav>();
  const t = useTheme();
  const money = useMoney();
  const lookup = useLookup();
  const { txns } = useScope();
  const members = useStore((s) => s.members);
  const settings = useStore((s) => s.settings);
  const mutate = useStore((s) => s.mutate);
  const start = startDayOf(settings);
  const [month, setMonth] = useState(() => monthRange(today(), start).from);
  const [group, setGroup] = useState('');
  const [edit, setEdit] = useState<Member | null>(null);
  const [detail, setDetail] = useState<string | null>(null);
  const range = monthRange(month, start);
  const people = useMemo(() => everyone(members, settings.name), [members, settings.name]);
  const groups = [...new Set(members.filter((m) => !m.archived && m.groupName).map((m) => m.groupName))];
  const summaries = useMemo(() => memberSummaries(txns, people, range), [txns, people, range.from, range.to]);
  const shown = group ? summaries.filter((s) => s.member.groupName === group) : summaries;
  const combined = shown.reduce((a, s) => ({ income: a.income + s.income, expense: a.expense + s.expense, savings: a.savings + s.savings, balance: a.balance + s.balance }), { income: 0, expense: 0, savings: 0, balance: 0 });
  const person = summaries.find((s) => s.member.id === detail);
  const history = detail ? inScope(txns, detail, people).filter((x) => x.date >= range.from && x.date <= range.to) : [];
  const monthSum = totals(history);
  const exists = !!edit && members.some((m) => m.id === edit.id);

  const save = async () => {
    const name = edit!.name.trim();
    if (!name) throw new Error('Enter a name.');
    if (people.some((m) => !m.archived && m.id !== edit!.id && m.name.toLowerCase() === name.toLowerCase())) throw new Error('That name is already used.');
    await mutate((db) => upsert(db, 'members', { ...edit!, name, groupName: edit!.groupName.trim() }));
    setEdit(null);
    showToast('Member saved');
  };
  const add = () => setEdit({ id: newId(), name: '', groupName: group, color: MEMBER_COLORS[(members.length + 1) % MEMBER_COLORS.length], archived: 0 });
  const figures = (s: { income: number; expense: number; savings: number; balance: number }) => (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 10 }}>
      {([['Income', s.income, t.success], ['Expenses', s.expense, t.error], ['Net this month', s.savings, s.savings < 0 ? t.error : t.text], ['Balance to date', s.balance, s.balance < 0 ? t.error : t.text]] as const).map(([k, v, color]) => (
        <View key={k} style={{ width: '50%', paddingVertical: 4 }}><Txt sub size={11}>{k}</Txt><Txt bold color={color} numberOfLines={1}>{money(v)}</Txt></View>
      ))}
    </View>
  );

  return (
    <Screen title="Family" right={<IconButton icon="arrow-back" label="Back" onPress={() => nav.goBack()} />}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <IconButton icon="chevron-back" label="Previous month" onPress={() => setMonth(addMonths(month, -1))} />
        <Txt bold size={18}>{monthLabel(range.from)}</Txt>
        <IconButton icon="chevron-forward" label="Next month" onPress={() => setMonth(addMonths(month, 1))} />
      </View>
      {groups.length > 0 && <Chips label="Family group" value={group} onChange={setGroup} options={[{ value: '', label: 'Whole family' }, ...groups.map((g) => ({ value: g, label: g }))]} />}
      <Glass>
        <Txt bold size={17}>{group || 'Combined family'}</Txt>
        {figures(combined)}
      </Glass>
      {shown.map((s) => {
        const share = combined.expense ? Math.round((s.expense * 100) / combined.expense) : 0;
        return (
          <Press3D key={s.member.id} onPress={() => setDetail(s.member.id)} accessibilityRole="button" accessibilityLabel={`${s.member.name}, income ${money(s.income)}, expenses ${money(s.expense)}`}>
            <Glass>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Orb size={46} color={s.member.color}><Txt bold size={18} color="#FFFFFF">{s.member.name.slice(0, 1).toUpperCase()}</Txt></Orb>
                <View style={{ flex: 1 }}>
                  <Txt bold size={16} numberOfLines={1}>{s.member.name}</Txt>
                  <Txt sub size={12}>{s.member.groupName ? `${s.member.groupName} · ` : ''}{s.count} {s.count === 1 ? 'entry' : 'entries'}{s.member.archived ? ' · removed' : ''}</Txt>
                </View>
                <Donut size={60} percent={share} color={s.member.color}><Txt size={11} bold>{share}%</Txt></Donut>
              </View>
              {figures(s)}
            </Glass>
          </Press3D>
        );
      })}
      {!members.length && <Empty icon="people-outline" text="Add your family members to keep each person's income and spending separate." />}
      <Button label="Add family member" icon="person-add-outline" onPress={add} />
      <Button label="Family PDF report" kind="secondary" icon="document-outline" onPress={() => nav.navigate('ExportReport', { scope: group ? `group:${group}` : 'family', month })} />

      <Sheet visible={!!person} title={person?.member.name ?? ''} onClose={() => setDetail(null)}>
        {person && (
          <>
            <Txt sub>{monthLabel(range.from)}</Txt>
            {figures({ ...monthSum, balance: person.balance })}
            <View style={{ height: 12 }} />
            <Button label="Add entry" icon="add" onPress={() => { setDetail(null); nav.navigate('TxnForm', { memberId: person.member.id }); }} />
            <Button label="PDF report" kind="secondary" icon="document-outline" onPress={() => { setDetail(null); nav.navigate('ExportReport', { scope: person.member.id, month }); }} />
            {person.member.id !== SELF && !person.member.archived && <Button label="Edit member" kind="secondary" onPress={() => { setDetail(null); setEdit(person.member); }} />}
            {history.slice(0, 50).map((x) => <TxnCard key={x.id} txn={x} lookup={lookup} showDate onPress={(id) => { setDetail(null); nav.navigate('TxnForm', { id }); }} />)}
            {history.length > 50 && <Txt sub size={12}>Showing the latest 50. Use History to see all.</Txt>}
            {!history.length && <Empty icon="receipt-outline" text="No entries this month." />}
          </>
        )}
      </Sheet>

      <Sheet visible={!!edit} title={exists ? 'Edit member' : 'New member'} onClose={() => setEdit(null)}>
        {edit && (
          <>
            <Input label="Name" value={edit.name} onChangeText={(name) => setEdit({ ...edit, name })} maxLength={30} />
            <Input label="Family group (optional, e.g. Parents)" value={edit.groupName} onChangeText={(groupName) => setEdit({ ...edit, groupName })} maxLength={30} />
            <Chips label="Colour" value={edit.color} onChange={(color) => setEdit({ ...edit, color })} options={MEMBER_COLORS.map((c, i) => ({ value: c, label: ['Raspberry', 'Teal', 'Orange', 'Violet', 'Blue', 'Green'][i] }))} />
            <Button label="Save member" onPress={save} />
            {exists && <Button label="Remove member" kind="danger" onPress={() => confirm('Remove member?', 'Their past entries are kept. Their recurring entries stop.', 'Remove', async () => { await mutate((db) => archiveMember(db, edit.id)); setEdit(null); })} />}
          </>
        )}
      </Sheet>
    </Screen>
  );
}
