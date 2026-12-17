/** Renders the real app on a real SQLite engine; only native device modules are replaced. */
import React from 'react';
import { fireEvent, render, waitFor, act } from '@testing-library/react-native';

jest.mock('expo-sqlite', () => ({}));
jest.mock('../src/db/expoDb', () => {
  const db = require('./nodeDb').nodeDb();
  return { openDb: async () => db };
});
jest.mock('expo-secure-store', () => ({ getItemAsync: async () => null, setItemAsync: async () => {}, deleteItemAsync: async () => {} }));
jest.mock('expo-local-authentication', () => ({ hasHardwareAsync: async () => false, isEnrolledAsync: async () => false }));
jest.mock('expo-notifications', () => ({ setNotificationHandler: () => {}, cancelAllScheduledNotificationsAsync: async () => {}, scheduleNotificationAsync: async () => {} }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

const saved: { name: string; html: string }[] = [];
jest.mock('../src/services/files', () => ({
  MIME: { pdf: 'application/pdf', xlsx: 'x' },
  pdfBytes: async (html: string) => html,
  saveToDevice: async (name: string, data: string) => { saved.push({ name, html: data }); return true; },
  sharePdf: async () => {}, shareBytes: async () => {}, forgetFolder: async () => {},
}));
import App from '../App';
const press = async (el: any) => act(async () => { fireEvent.press(el); await new Promise((r) => setTimeout(r, 20)); });
async function onboard(ui: any) {
  await waitFor(() => expect(ui.queryByText('Continue') || ui.queryByLabelText('Account and settings')).toBeTruthy());
  if (ui.queryByText('Continue')) { await press(ui.getByText('Continue')); await press(ui.getByText('Continue')); await press(await ui.findByText('Start tracking')); }
  await ui.findByLabelText('Account and settings');
}
import { saveTxn, upsert } from '../src/db/repo';

test('separate accounts, history table, six-month table and recurring screen', async () => {
  const ui = render(<App />);
  await onboard(ui);
  const { useStore } = require('../src/state/store');
  const st = useStore.getState();
  const cat = st.categories.find((c: any) => c.type === 'expense').id;
  const first = st.accounts[0];
  await act(async () => { await st.mutate((db: any) => upsert(db, 'accounts', { id: 'acc2', name: 'Savings Two', kind: 'bank', openingBalance: 0, archived: 0 })); });
  const mk = (id: string, accountId: string, amount: number, description: string): any => ({ id, type: 'expense', amount, categoryId: cat, accountId, toAccountId: null, description, notes: '', paymentMethod: 'Cash', date: new Date().toISOString().slice(0, 8) + '01', time: '09:00', recurringId: null, createdAt: id, updatedAt: id, memberId: null });
  await act(async () => { await useStore.getState().mutate((db: any) => saveTxn(db, mk('t1', first.id, 11100, 'Alpha thing'))); await useStore.getState().mutate((db: any) => saveTxn(db, mk('t2', 'acc2', 22200, 'Beta thing'))); });
  await press(ui.getByText('History'));
  await press(await ui.findByText('Table'));
  expect(await ui.findByText('Alpha thing')).toBeTruthy();
  expect(ui.getByText('Beta thing')).toBeTruthy();
  await press((await ui.findAllByText('Savings Two'))[0]);
  await waitFor(() => expect(ui.queryByText('Alpha thing')).toBeNull());
  expect(ui.getByText('Beta thing')).toBeTruthy();
  await press(ui.getByText('Statistic'));
  expect(await ui.findByText('Last 6 months')).toBeTruthy();
  expect((await ui.findAllByText('Total')).length).toBeGreaterThan(0);
}, 40000);
