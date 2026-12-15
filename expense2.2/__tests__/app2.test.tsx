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
import { saveTxn } from '../src/db/repo';

const press = async (el: any) => act(async () => { fireEvent.press(el); await new Promise((r) => setTimeout(r, 20)); });
async function onboard(ui: any) {
  await waitFor(() => expect(ui.queryByText('Continue') || ui.queryByLabelText('Account and settings')).toBeTruthy());
  if (ui.queryByText('Continue')) { await press(ui.getByText('Continue')); await press(ui.getByText('Continue')); await press(await ui.findByText('Start tracking')); }
  await ui.findByLabelText('Account and settings');
}

test('custom emoji category icon saves, shows and can be changed back to a built-in icon', async () => {
  const ui = render(<App />);
  await onboard(ui);
  await press(ui.getByLabelText('Account and settings'));
  await press(await ui.findByText('Categories'));
  await press(await ui.findByText('Add category'));
  fireEvent.changeText(await ui.findByLabelText('Name'), 'Pets');
  await press(ui.getByText('Emoji'));
  fireEvent.changeText(ui.getByLabelText('Type or paste any emoji'), 'abc 🐶 ok');
  await press(ui.getByText('Save category'));
  const { useStore } = require('../src/state/store');
  await waitFor(() => expect(useStore.getState().categories.find((c: any) => c.name === 'Pets')?.icon).toBe('🐶'));
  expect(await ui.findAllByText('🐶')).not.toHaveLength(0);
  // Edit it again and choose a built-in icon.
  await press(ui.getByText('Pets'));
  await press(await ui.findByText('Icons'));
  await press(await ui.findByLabelText('Icon leaf'));
  await press(ui.getByText('Save category'));
  await waitFor(() => expect(useStore.getState().categories.find((c: any) => c.name === 'Pets')?.icon).toBe('leaf'));
  // Letters alone never become an icon.
  await press(ui.getByText('Add category'));
  fireEvent.changeText(await ui.findByLabelText('Name'), 'Plain');
  await press(ui.getByText('Emoji'));
  fireEvent.changeText(ui.getByLabelText('Type or paste any emoji'), 'hello');
  await press(ui.getByText('Save category'));
  await waitFor(() => expect(useStore.getState().categories.find((c: any) => c.name === 'Plain')?.icon).not.toMatch(/hello/));
}, 40000);

test('multi-month PDF: pick months, download, and every record is in the file', async () => {
  const ui = render(<App />);
  await onboard(ui);
  const { useStore } = require('../src/state/store');
  const st = useStore.getState();
  const mk = (id: string, date: string, amount: number, description: string): any => ({ id, type: 'expense', amount, categoryId: st.categories.find((c: any) => c.type === 'expense').id, accountId: st.accounts[0].id, toAccountId: null, description, notes: '', paymentMethod: 'Cash', date, time: '09:00', recurringId: null, createdAt: id, updatedAt: id, memberId: null });
  const y = new Date().getFullYear() - 1;
  await act(async () => { await st.mutate(async (db: any) => { for (const [i, m] of ['01', '02', '04'].entries()) for (const d of ['01', '15', '28']) await saveTxn(db, mk(`t${m}${d}`, `${y}-${m}-${d}`, 1000 + i, `Item ${m}-${d}`)); }); });
  await press(ui.getAllByText('Statistic')[0]);
  await press(await ui.findByLabelText('Export report'));
  await press(ui.getByText('Months'));
  const clear = ui.getByText('Clear');
  await press(clear);
  expect(ui.getByText(/Tap months to include/)).toBeTruthy();
  // The picker opens on the current year; go back one year and pick Jan, Feb and Apr.
  await press(ui.getByLabelText('Previous year'));
  for (const m of ['Jan 1', 'Feb 1', 'Apr 1']) await press(ui.getByLabelText(new RegExp(`^${m.slice(0, 3)} ${y}$`)));
  expect(ui.getByText(new RegExp(`3 months selected: Jan ${y} to Apr ${y}`))).toBeTruthy();
  await press(ui.getByText(/Download month-wise PDF \(3\)/));
  await waitFor(() => expect(saved).toHaveLength(1));
  const { name, html } = saved[0];
  expect(name).toContain(`${y}-01-01 to ${y}-04-30.pdf`);
  for (const m of ['01', '02', '04']) for (const d of ['01', '15', '28']) expect(html).toContain(`Item ${m}-${d}`);
  expect(html).not.toContain(`Mar ${y}</h1>`);
  expect(html.match(/class="month"/g)).toHaveLength(3);
}, 40000);
