const mock = { isEnabled: true, isEmbeddedLaunch: true, updateId: null as string | null, channel: 'preview', checkForUpdateAsync: jest.fn(), fetchUpdateAsync: jest.fn(), reloadAsync: jest.fn() };
jest.mock('expo-updates', () => mock);

const load = () => { let m: typeof import('../src/services/updates'); jest.isolateModules(() => { m = require('../src/services/updates'); }); return m!; };
beforeAll(() => { (globalThis as any).__DEV__ = false; });
afterAll(() => { (globalThis as any).__DEV__ = true; });
beforeEach(() => { jest.clearAllMocks(); mock.isEnabled = true; mock.checkForUpdateAsync.mockResolvedValue({ isAvailable: true }); });

test('downloads at most once per half hour and never reloads the running app', async () => {
  const { fetchUpdateQuietly } = load();
  await fetchUpdateQuietly(10_000_000);
  await fetchUpdateQuietly(10_060_000);
  expect(mock.fetchUpdateAsync).toHaveBeenCalledTimes(1);
  await fetchUpdateQuietly(10_000_000 + 31 * 60_000);
  expect(mock.fetchUpdateAsync).toHaveBeenCalledTimes(2);
  expect(mock.reloadAsync).not.toHaveBeenCalled();
});
test('being offline is harmless, and disabled builds do nothing', async () => {
  mock.checkForUpdateAsync.mockRejectedValue(new Error('offline'));
  await expect(load().fetchUpdateQuietly(10_000_000)).resolves.toBeUndefined();
  mock.isEnabled = false;
  mock.checkForUpdateAsync.mockClear();
  await load().fetchUpdateQuietly(10_000_000);
  expect(mock.checkForUpdateAsync).not.toHaveBeenCalled();
  expect(load().updateLabel()).toContain('not active');
});
