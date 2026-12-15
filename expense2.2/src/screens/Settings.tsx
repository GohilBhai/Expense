import React, { useEffect, useState } from 'react';
import { Alert, Switch, View } from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { useStore, startDayOf, thresholdsOf, currencyOf } from '../state/store';
import { Button, Chips, confirm, Empty, Glass, IconButton, Input, Row, Screen, Txt } from '../components/ui';
import { setSetting, wipe } from '../db/repo';
import { CURRENCIES, Currency } from '../domain/money';
import { today } from '../domain/dates';
import { createBackup, parseBackup, restoreBackup, toCsv } from '../services/backup';
import { forgetFolder, pickText, shareText } from '../services/files';
import { biometricsAvailable, hasPin, removePin, setPin, verifyPin } from '../services/security';
import { updateLabel } from '../services/updates';
import { requestPermission } from '../services/notify';
import type { Nav, Routes } from '../navigation/types';

const useBack = () => {
  const nav = useNavigation<Nav>();
  return <IconButton icon="arrow-back" label="Back" onPress={() => nav.goBack()} />;
};
const useSet = () => {
  const mutate = useStore((s) => s.mutate);
  return (k: string, v: string) => mutate((db) => setSetting(db, k, v)).catch(() => Alert.alert('Could not save that setting'));
};

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Glass style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
      <Txt style={{ flex: 1 }}>{label}</Txt>
      <Switch accessibilityLabel={label} value={value} onValueChange={onChange} />
    </Glass>
  );
}

export function Menu() {
  const nav = useNavigation<Nav>();
  const back = useBack();
  const settings = useStore((s) => s.settings);
  const set = useSet();
  const [name, setName] = useState(settings.name ?? '');
  const links = [
    ['people-outline', 'Family members', 'Family'], ['card-outline', 'My accounts', 'Accounts'], ['grid-outline', 'Categories', 'Categories'], ['repeat-outline', 'Recurring', 'Recurring'],
    ['notifications-outline', 'Notifications', 'Notifications'], ['shield-outline', 'Security', 'Security'], ['cloud-download-outline', 'Export, backup and restore', 'Backup'],
  ] as const;
  return (
    <Screen title={settings.name || 'Account'} right={back}>
      {links.map(([icon, title, to]) => <Row key={to} icon={icon} title={title} onPress={() => nav.navigate(to)} />)}
      <Glass>
        <Input label="Your name (stored only on this phone)" value={name} onChangeText={setName} onBlur={() => set('name', name.trim())} maxLength={40} />
        <Chips label="Theme" value={settings.theme ?? 'system'} onChange={(v) => set('theme', v)} options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }, { value: 'system', label: 'System' }]} />
        <Chips label="Currency (changes the symbol; amounts are not converted)" value={currencyOf(settings)} onChange={(v) => set('currency', v)} options={(Object.keys(CURRENCIES) as Currency[]).map((c) => ({ value: c, label: c }))} />
        <Chips label="Financial month starts on day" value={String(startDayOf(settings))} onChange={(v) => set('startDay', v)} options={['1', '5', '10', '15', '20', '25'].map((d) => ({ value: d, label: d }))} />
      </Glass>
      <Toggle label="Hide amounts on screen" value={settings.hideAmounts === '1'} onChange={(v) => set('hideAmounts', v ? '1' : '0')} />
      <Row icon="lock-closed-outline" title="Privacy policy" onPress={() => nav.navigate('Info', { page: 'privacy' })} />
      <Row icon="document-text-outline" title="Terms and conditions" onPress={() => nav.navigate('Info', { page: 'terms' })} />
      <Row icon="information-circle-outline" title="About" onPress={() => nav.navigate('Info', { page: 'about' })} />
      <Button label="Delete all data" kind="danger" onPress={() => confirm('Delete everything?', 'All transactions, accounts, budgets, settings and your PIN will be erased. This cannot be undone.', 'Delete', () =>
        confirm('Are you sure?', 'Export a backup first if you may want this data again.', 'Erase', async () => {
          await removePin();
          await forgetFolder();
          await useStore.getState().mutate(wipe);
        }))} />
    </Screen>
  );
}

export function Notifications() {
  const back = useBack();
  const { settings, alerts } = useStore();
  const set = useSet();
  const enabled = thresholdsOf(settings);
  return (
    <Screen title="Notifications" right={back}>
      <Toggle label="Budget alerts, bill reminders and monthly summary" value={settings.notify === '1'} onChange={async (v) => {
        if (v && !(await requestPermission())) return Alert.alert('Permission denied', 'Allow notifications for ExpenseFlow in Android settings.');
        set('notify', v ? '1' : '0');
      }} />
      <Glass>
        <Txt sub style={{ marginBottom: 8 }}>Alert at these budget levels</Txt>
        {[50, 75, 90, 100].map((n) => (
          <View key={n} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Txt>{n}%</Txt>
            <Switch accessibilityLabel={`${n} percent`} value={enabled.includes(n)} onValueChange={(on) => set('thresholds', (on ? [...enabled, n] : enabled.filter((x) => x !== n)).join(','))} />
          </View>
        ))}
      </Glass>
      {!alerts.length && <Empty icon="notifications-off-outline" text="No budget alerts yet." />}
      {alerts.map((a) => <Row key={a.key} icon="alert-circle-outline" title={a.title} subtitle={a.body} />)}
    </Screen>
  );
}

export function Security() {
  const back = useBack();
  const settings = useStore((s) => s.settings);
  const set = useSet();
  const [exists, setExists] = useState(false);
  const [bio, setBio] = useState(false);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  useEffect(() => { hasPin().then(setExists); biometricsAvailable().then(setBio); }, []);
  const check = async () => {
    if (!exists) return;
    const r = await verifyPin(current);
    if (!r.ok) throw new Error(r.wait ? `Too many attempts. Wait ${r.wait}s.` : 'Current PIN is incorrect.');
  };
  return (
    <Screen title="Security" right={back}>
      <Glass>
        {exists && <Input label="Current PIN" value={current} onChangeText={setCurrent} secureTextEntry keyboardType="number-pad" maxLength={8} />}
        <Input label={exists ? 'New PIN (4–8 digits)' : 'PIN (4–8 digits)'} value={next} onChangeText={setNext} secureTextEntry keyboardType="number-pad" maxLength={8} />
        <Button label={exists ? 'Change PIN' : 'Turn on PIN lock'} onPress={async () => { await check(); await setPin(next); setExists(true); setNext(''); setCurrent(''); Alert.alert('PIN saved', 'There is no PIN recovery, so keep a backup of your data.'); }} />
        {exists && <Button label="Turn off PIN lock" kind="danger" onPress={async () => { await check(); await removePin(); await set('biometric', '0'); setExists(false); setCurrent(''); }} />}
      </Glass>
      {exists && bio && <Toggle label="Unlock with fingerprint or face" value={settings.biometric === '1'} onChange={(v) => set('biometric', v ? '1' : '0')} />}
      {exists && !bio && <Txt sub>Enrol a fingerprint or face in Android settings to use biometric unlock.</Txt>}
    </Screen>
  );
}

export function Backup() {
  const back = useBack();
  const nav = useNavigation<Nav>();
  const { txns, categories, accounts, members, db, mutate } = useStore();
  const restore = async () => {
    const json = await pickText();
    if (!json) return;
    const data = parseBackup(json);
    const run = (mode: 'merge' | 'replace') => mutate((d) => restoreBackup(d, json, mode)).then(() => Alert.alert('Restore complete'), (e) => Alert.alert('Restore failed', e.message));
    Alert.alert('Restore backup', `${data.transactions.length} transactions found.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Merge', onPress: () => run('merge') },
      { text: 'Replace all', style: 'destructive', onPress: () => confirm('Replace all data?', 'Everything now on this phone is erased first.', 'Replace', () => run('replace')) },
    ]);
  };
  return (
    <Screen title="Export and backup" right={back}>
      <Glass><Txt sub>Files are not encrypted. Anyone with the file can read your finances, so share it only with places you trust.</Txt></Glass>
      <Button label="Export CSV" icon="grid-outline" onPress={() => shareText(`expenseflow-${today()}.csv`, toCsv(txns, categories, accounts, members), 'text/csv')} />
      <Button label="Monthly report (PDF or Excel)" icon="document-outline" onPress={() => nav.navigate('ExportReport')} />
      <Button label="Create JSON backup" icon="cloud-upload-outline" onPress={async () => shareText(`expenseflow-backup-${today()}.json`, await createBackup(db!), 'application/json')} />
      <Button label="Restore from backup" kind="secondary" icon="cloud-download-outline" onPress={restore} />
    </Screen>
  );
}

const PAGES = {
  about: ['About', 'ExpenseFlow 2.4.0\n\nAn offline personal expense tracker and budget manager.'],
  privacy: ['Privacy policy', 'Your data is stored only on this phone. ExpenseFlow has no account, server, analytics, advertising or tracking, and your records are never uploaded. The app uses the internet only to check Expo\'s update service for new versions of the app; that request includes technical details such as app version, platform and a random installation ID, and none of your financial data.\n\nData leaves the app only when you export or share a file yourself. Exported files are not encrypted.\n\nAndroid cloud backup is disabled for this app. Uninstalling it, or using “Delete all data”, removes your records.\n\nNotifications and biometrics are optional and requested only when you turn them on. Biometric data stays with Android; the app only receives success or failure.'],
  terms: ['Terms and conditions', 'ExpenseFlow is provided as is, without warranty. It is a record-keeping tool and does not give financial, tax or legal advice. You are responsible for checking your figures and keeping backups.'],
};
export function Info() {
  const back = useBack();
  const [title, body] = PAGES[useRoute<RouteProp<Routes, 'Info'>>().params.page];
  const page = useRoute<RouteProp<Routes, 'Info'>>().params.page;
  return <Screen title={title} right={back}><Glass><Txt>{body}</Txt>{page === 'about' && <Txt sub size={12} style={{ marginTop: 12 }}>{updateLabel()}</Txt>}</Glass></Screen>;
}
