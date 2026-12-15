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

import App from '../App';

test('onboard, add an expense, and see it across screens', async () => {
  const ui = render(<App />);
  await ui.findByText('Continue');
  await act(async () => { fireEvent.press(ui.getByText('Continue')); });
  fireEvent.changeText(ui.getByLabelText('Monthly budget (optional)'), '30000');
  fireEvent.changeText(ui.getByLabelText('Cash in hand now (optional)'), '5000');
  await act(async () => { fireEvent.press(ui.getByText('Continue')); });
  await act(async () => { fireEvent.press(ui.getByText('Start tracking')); });

  expect((await ui.findAllByText('₹5,000.00')).length).toBeGreaterThan(0);
  await act(async () => { fireEvent.press(ui.getByRole('button', { name: 'Expense' })); });
  fireEvent.changeText(await ui.findByLabelText('Amount'), '1800.50');
  fireEvent.press(ui.getByText('Food'));
  fireEvent.changeText(ui.getByLabelText('Description'), 'Team dinner');
  await act(async () => { fireEvent.press(ui.getByText('Save')); });

  await waitFor(() => expect(ui.getAllByText('Team dinner').length).toBeGreaterThan(0));
  expect(ui.getAllByText('₹3,199.50').length).toBeGreaterThan(0);
  expect(ui.getByText(/₹28,199.50 left/)).toBeTruthy();

  for (const [tab, expected] of [['History', 'Transactions'], ['Budgets', 'Overall'], ['Statistic', 'By category']]) {
    await act(async () => { fireEvent.press(ui.getAllByText(tab)[0]); });
    expect((await ui.findAllByText(expected)).length).toBeGreaterThan(0);
  }
}, 30000);

test('pick a date and time from the calendar, then find it in calendar view', async () => {
  const ui = render(<App />);
  const press = async (el: any) => act(async () => { fireEvent.press(el); });
  await press(await ui.findByRole('button', { name: 'Expense' }));
  fireEvent.changeText(await ui.findByLabelText('Amount'), '99');
  await press(ui.getByLabelText(/^Date and time:/));
  await press(await ui.findByLabelText('Choose month and year'));
  await press(ui.getByLabelText('Previous year'));
  await press(ui.getByText('Mar'));
  await press(ui.getByLabelText(/^\w+day 14 Mar /));
  await press(ui.getByText(/^\d{1,2}:\d{2} [AP]M$/));
  await press(ui.getByLabelText('Hour 7'));
  await press(ui.getByLabelText('Minute 45'));
  await press(ui.getByLabelText('Period PM'));
  await press(ui.getByText('Done'));
  expect(ui.getByLabelText(/^Date and time: \w{3}, 14 Mar \d{4}, 7:45 PM$/)).toBeTruthy();
  await press(ui.getByLabelText('Travel'));
  await press(ui.getByText('Save'));
  const year = new Date().getFullYear() - 1;
  const saved = (await require('../src/state/store').useStore.getState().txns).find((x: any) => x.amount === 9900);
  expect([saved.date, saved.time]).toEqual([`${year}-03-14`, '19:45']);
}, 30000);

test('family member: add, record their expense, filter and report', async () => {
  const ui = render(<App />);
  const press = async (el: any) => act(async () => { fireEvent.press(el); await new Promise((r) => setTimeout(r, 20)); });
  await press(await ui.findByLabelText('Account and settings'));
  await press(await ui.findByText('Family members'));
  await press(await ui.findByText('Add family member'));
  fireEvent.changeText(await ui.findByLabelText('Name'), 'Asha');
  fireEvent.changeText(ui.getByLabelText('Family group (optional, e.g. Parents)'), 'Parents');
  await press(ui.getByText('Save member'));
  await press(await ui.findByRole('button', { name: /^Asha, income/ }));
  await press(await ui.findByText('Add entry'));
  fireEvent.changeText(await ui.findByLabelText('Amount'), '777');
  await press(ui.getByLabelText('Healthcare'));
  await press(ui.getByText('Save'));
  await waitFor(() => expect(ui.getByRole('button', { name: /^Asha, .*expenses ₹777.00/ })).toBeTruthy());
  const state = require('../src/state/store').useStore.getState();
  expect(state.txns.find((x: any) => x.amount === 77700).memberId).toBe(state.members[0].id);
  await press(ui.getByText('Family PDF report'));
  expect(await ui.findByText('Group: Parents')).toBeTruthy();
}, 30000);

test('one-tap theme switch flips between Clay Pop (light) and Obsidian Gold (dark)', async () => {

  const ui = render(<App />);
  const press = async (el: any) => act(async () => { fireEvent.press(el); });
  // The device is in light mode in tests, so the first tap goes to dark.
  await press(await ui.findByLabelText('Switch to dark theme'));
  await waitFor(() => expect(ui.getByLabelText('Switch to light theme')).toBeTruthy());
  await press(ui.getByLabelText('Switch to light theme'));
  await waitFor(() => expect(ui.getByLabelText('Switch to dark theme')).toBeTruthy());
});
