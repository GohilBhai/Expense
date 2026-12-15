import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useStore } from '../state/store';
import { Button, Chips, Glass, Input, Screen, Txt } from '../components/ui';
import { newId, setSetting, upsert } from '../db/repo';
import { CURRENCIES, Currency, parseAmount } from '../domain/money';
import { biometricsAvailable, biometricUnlock, setPin, verifyPin } from '../services/security';
import { useTheme } from '../theme';
import { Orb } from '../components/three';

export function Lock({ onUnlock }: { onUnlock: () => void }) {
  const t = useTheme();
  const biometric = useStore((s) => s.settings.biometric === '1');
  const [pin, setValue] = useState('');
  const [message, setMessage] = useState('');
  const bio = async () => { if (await biometricUnlock()) onUnlock(); };
  useEffect(() => { if (biometric) bio().catch(() => {}); }, []);
  return (
    <Screen>
      <View style={{ alignItems: 'center', marginVertical: 40 }}><Orb size={130} color={t.orbs[0]} style={{ marginBottom: 16 }}><Ionicons name="lock-closed" size={52} color={t.onCard} /></Orb><Txt bold size={26}>ExpenseFlow is locked</Txt></View>
      <Glass>
        <Input label="PIN" value={pin} onChangeText={setValue} secureTextEntry keyboardType="number-pad" maxLength={8} />
        {!!message && <Txt color={t.error} style={{ marginBottom: 8 }}>{message}</Txt>}
        <Button label="Unlock" onPress={async () => {
          const r = await verifyPin(pin);
          setValue('');
          if (r.ok) return onUnlock();
          setMessage(r.wait ? `Too many attempts. Try again in ${r.wait} seconds.` : 'Incorrect PIN.');
        }} />
        {biometric && <Button label="Use biometrics" kind="secondary" icon="finger-print" onPress={bio} />}
      </Glass>
    </Screen>
  );
}

export function Onboarding() {
  const t = useTheme();
  const mutate = useStore((s) => s.mutate);
  const [step, setStep] = useState(0);
  const [currency, setCurrency] = useState<Currency>('INR');
  const [theme, setTheme] = useState('system');
  const [budget, setBudget] = useState('');
  const [opening, setOpening] = useState('');
  const [pin, setValue] = useState('');
  const [useBio, setUseBio] = useState<'0' | '1'>('0');
  const [bioOk, setBioOk] = useState(false);
  useEffect(() => { biometricsAvailable().then(setBioOk); }, []);

  const finish = async () => {
    const b = budget.trim() ? parseAmount(budget) : 0;
    const o = opening.trim() ? parseAmount(opening) : 0;
    if (b === null || o === null) throw new Error('Check the amounts: digits with up to 2 decimals.');
    if (pin) await setPin(pin);
    await mutate(async (db) => {
      if (b) await upsert(db, 'budgets', { id: newId(), period: 'monthly', categoryId: null, amount: b, startDate: null, endDate: null });
      await db.run("UPDATE accounts SET openingBalance=? WHERE id='cash'", [o]);
      for (const [k, v] of Object.entries({ currency, theme, biometric: pin ? useBio : '0', onboarded: '1' })) await setSetting(db, k, v);
    });
  };

  return (
    <Screen title={['Welcome', 'Make it yours', 'Keep it private'][step]}>
      {step === 0 && (
        <Glass>
          <View style={{ alignItems: 'center' }}><Orb size={150} color={t.orbs[0]}><Ionicons name="wallet" size={68} color={t.onCard} /></Orb></View>
          <Txt bold size={22} style={{ marginVertical: 12 }}>ExpenseFlow</Txt>
          {['Track expenses, income and transfers', 'Set budgets and get alerts', 'See clear charts and reports', 'Works offline. No account. No tracking.'].map((x) => <Txt key={x} style={{ marginBottom: 8 }}>✓ {x}</Txt>)}
        </Glass>
      )}
      {step === 1 && (
        <Glass>
          <Chips label="Currency" value={currency} onChange={setCurrency} options={(Object.keys(CURRENCIES) as Currency[]).map((c) => ({ value: c, label: c }))} />
          <Chips label="Theme" value={theme} onChange={setTheme} options={[{ value: 'system', label: 'System' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
          <Input label="Monthly budget (optional)" keyboardType="decimal-pad" value={budget} onChangeText={setBudget} />
          <Input label="Cash in hand now (optional)" keyboardType="decimal-pad" value={opening} onChangeText={setOpening} />
        </Glass>
      )}
      {step === 2 && (
        <Glass>
          <Txt style={{ marginBottom: 12 }}>Your records stay on this phone. Add a PIN to lock the app, or leave this empty.</Txt>
          <Input label="PIN (optional, 4–8 digits)" secureTextEntry keyboardType="number-pad" maxLength={8} value={pin} onChangeText={setValue} />
          {!!pin && bioOk && <Chips label="Biometric unlock" value={useBio} onChange={setUseBio} options={[{ value: '0', label: 'Off' }, { value: '1', label: 'On' }]} />}
        </Glass>
      )}
      {step < 2 ? <Button label="Continue" onPress={() => setStep(step + 1)} /> : <Button label="Start tracking" onPress={finish} />}
      {step > 0 && <Button label="Back" kind="secondary" onPress={() => setStep(step - 1)} />}
    </Screen>
  );
}
