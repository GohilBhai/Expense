import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import * as LocalAuth from 'expo-local-authentication';

const PIN = 'pin_v1';
const FAILS = 'pin_fails';

async function hash(pin: string, salt: string) {
  let h = `${salt}:${pin}`;
  for (let i = 0; i < 300; i++) h = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${salt}${h}`);
  return h;
}

export const hasPin = async () => !!(await SecureStore.getItemAsync(PIN));

export async function setPin(pin: string) {
  if (!/^\d{4,8}$/.test(pin)) throw new Error('PIN must be 4 to 8 digits');
  const salt = Array.from(Crypto.getRandomBytes(16), (b) => b.toString(16).padStart(2, '0')).join('');
  await SecureStore.setItemAsync(PIN, JSON.stringify({ salt, hash: await hash(pin, salt) }));
  await SecureStore.deleteItemAsync(FAILS);
}

export async function removePin() {
  await SecureStore.deleteItemAsync(PIN);
  await SecureStore.deleteItemAsync(FAILS);
}

/** 5 free attempts, then a delay that doubles from 30s. Persisted, so restarting does not reset it. */
export async function verifyPin(pin: string): Promise<{ ok: boolean; wait: number }> {
  const stored = await SecureStore.getItemAsync(PIN);
  if (!stored) return { ok: true, wait: 0 };
  const fails = JSON.parse((await SecureStore.getItemAsync(FAILS)) ?? '{"n":0,"until":0}');
  if (Date.now() < fails.until) return { ok: false, wait: Math.ceil((fails.until - Date.now()) / 1000) };
  const { salt, hash: expected } = JSON.parse(stored);
  if ((await hash(pin, salt)) === expected) {
    await SecureStore.deleteItemAsync(FAILS);
    return { ok: true, wait: 0 };
  }
  const n = fails.n + 1;
  const wait = n >= 5 ? Math.min(30 * 2 ** (n - 5), 900) : 0;
  await SecureStore.setItemAsync(FAILS, JSON.stringify({ n, until: Date.now() + wait * 1000 }));
  return { ok: false, wait };
}

export const biometricsAvailable = async () =>
  (await LocalAuth.hasHardwareAsync()) && (await LocalAuth.isEnrolledAsync());

export const biometricUnlock = async () =>
  (await LocalAuth.authenticateAsync({ promptMessage: 'Unlock ExpenseFlow', disableDeviceFallback: true, cancelLabel: 'Use PIN' })).success;
