import * as Updates from 'expo-updates';

const EVERY_MS = 30 * 60 * 1000;
let last = 0;

/**
 * Called when the app returns to the foreground. Expo already checks on a cold start; this covers
 * phones that keep the app in memory for days. It only downloads: the new version starts the next
 * time the app is opened from closed, so nothing reloads while someone is typing.
 */
export async function fetchUpdateQuietly(now = Date.now()): Promise<void> {
  if (__DEV__ || !Updates.isEnabled || now - last < EVERY_MS) return;
  last = now;
  try {
    if ((await Updates.checkForUpdateAsync()).isAvailable) await Updates.fetchUpdateAsync();
  } catch {
    // Offline or server trouble: keep running the current version and try again later.
  }
}

/** Shown on the About screen so an installed update can be confirmed. */
export function updateLabel(): string {
  if (!Updates.isEnabled) return 'Over-the-air updates are not active in this build.';
  const running = Updates.isEmbeddedLaunch || !Updates.updateId ? 'the version built into the APK' : `update ${Updates.updateId.slice(0, 8)}`;
  return `Running ${running} · channel ${Updates.channel || 'none'}`;
}
