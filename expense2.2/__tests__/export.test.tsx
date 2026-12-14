/** Drives the export screen in the real app; only native device modules are replaced. */
import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { strFromU8, unzipSync } from 'fflate';

const mockSaved: { name: string; mime: string; data: string }[] = [];
const mockStore: Record<string, string> = {};
let mockGrant = true;
let mockPrinted = '';

jest.mock('expo-sqlite', () => ({}));
jest.mock('../src/db/expoDb', () => { const db = require('./nodeDb').nodeDb(); return { openDb: async () => db }; });
jest.mock('expo-secure-store', () => ({ getItemAsync: async (k: string) => mockStore[k] ?? null, setItemAsync: async (k: string, v: string) => { mockStore[k] = v; }, deleteItemAsync: async (k: string) => { delete mockStore[k]; } }));
jest.mock('expo-local-authentication', () => ({ hasHardwareAsync: async () => false, isEnrolledAsync: async () => false }));
jest.mock('expo-notifications', () => ({ setNotificationHandler: () => {}, cancelAllScheduledNotificationsAsync: async () => {}, scheduleNotificationAsync: async () => {} }));
jest.mock('expo-print', () => ({ printToFileAsync: async ({ html }: { html: string }) => { mockPrinted = html; return { uri: 'file:///tmp/x.pdf', base64: 'JVBERi0=' }; } }));
jest.mock('expo-file-system', () => ({ Paths: { cache: '' }, File: class { exists = false; delete() {} create() {} write() {} } }));
jest.mock('expo-file-system/legacy', () => ({
  EncodingType: { Base64: 'base64' },
  StorageAccessFramework: {
    getUriForDirectoryInRoot: () => 'content://download',
    requestDirectoryPermissionsAsync: jest.fn(async () => (mockGrant ? { granted: true, directoryUri: 'content://folder' } : { granted: false })),
    createFileAsync: async (_dir: string, name: string, mime: string) => { mockSaved.push({ name, mime, data: '' }); return String(mockSaved.length - 1); },
    deleteAsync: async () => {},
  },
  writeAsStringAsync: async (uri: string, data: string) => { mockSaved[Number(uri)].data = data; },
}));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

import App from '../App';
const FS = require('expo-file-system/legacy');

test('download PDF and Excel; cancel is harmless; folder is asked once; data is current', async () => {
  const ui = render(<App />);
  const press = async (el: any) => act(async () => { fireEvent.press(el); await new Promise((r) => setTimeout(r, 80)); });
  await press(await ui.findByText('Continue'));
  await press(ui.getByText('Continue'));
  await press(ui.getByText('Start tracking'));
  await press(await ui.findByRole('button', { name: 'Expense' }));
  fireEvent.changeText(await ui.findByLabelText('Amount'), '432.10');
  await press(ui.getByLabelText('Food'));
  await press(ui.getByText('Save'));
  await press(ui.getByText('Statistic'));
  await press(await ui.findByLabelText('Export report'));

  mockGrant = false;
  await press(await ui.findByText('Download PDF'));
  expect(mockSaved).toHaveLength(0);

  mockGrant = true;
  await press(ui.getByText('Download PDF'));
  await waitFor(() => expect(mockSaved).toHaveLength(1));
  await press(ui.getByText('Download Excel'));
  await waitFor(() => expect(mockSaved).toHaveLength(2));

  expect(mockSaved[0]).toMatchObject({ mime: 'application/pdf', data: 'JVBERi0=' });
  expect(mockPrinted).toContain('₹432.10');
  const sheets = unzipSync(Uint8Array.from(Buffer.from(mockSaved[1].data, 'base64')));
  expect(strFromU8(sheets['xl/worksheets/sheet2.xml'])).toContain('<v>432.1</v>');
  // Once cancelled, once granted, then remembered.
  expect(FS.StorageAccessFramework.requestDirectoryPermissionsAsync).toHaveBeenCalledTimes(2);

  await press(ui.getByLabelText('Previous month'));
  await press(ui.getByText('Download Excel'));
  await waitFor(() => expect(mockSaved).toHaveLength(3));
  const older = unzipSync(Uint8Array.from(Buffer.from(mockSaved[2].data, 'base64')));
  expect(strFromU8(older['xl/worksheets/sheet2.xml'])).not.toContain('432.1');
}, 30000);
