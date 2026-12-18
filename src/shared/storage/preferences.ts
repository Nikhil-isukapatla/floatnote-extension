import {
  DEFAULT_PREFERENCES,
  PREFS_STORAGE_KEY,
  SYNC_PULSE_STORAGE_KEY,
} from '../constants/defaults';
import type { Preferences, SyncPulse } from '../types/preferences';

const memoryStorage = new Map<string, unknown>();

function hasChromeStorage(): boolean {
  return typeof chrome !== 'undefined' && Boolean(chrome.storage?.local);
}

async function readStorageKey<T>(key: string): Promise<T | undefined> {
  if (hasChromeStorage()) {
    const result = await chrome.storage.local.get(key);
    return result[key] as T | undefined;
  }
  return memoryStorage.get(key) as T | undefined;
}

async function writeStorageKey<T>(key: string, value: T): Promise<void> {
  if (hasChromeStorage()) {
    await chrome.storage.local.set({ [key]: value });
    return;
  }
  memoryStorage.set(key, value);
}

export function mergePreferences(raw: Partial<Preferences> | undefined): Preferences {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_PREFERENCES,
      floatingIconPosition: { ...DEFAULT_PREFERENCES.floatingIconPosition },
      defaultPanelSize: { ...DEFAULT_PREFERENCES.defaultPanelSize },
      excludedDomains: [...DEFAULT_PREFERENCES.excludedDomains],
    };
  }
  return {
    ...DEFAULT_PREFERENCES,
    ...raw,
    floatingIconPosition: {
      ...DEFAULT_PREFERENCES.floatingIconPosition,
      ...(raw.floatingIconPosition ?? {}),
    },
    defaultPanelSize: {
      ...DEFAULT_PREFERENCES.defaultPanelSize,
      ...(raw.defaultPanelSize ?? {}),
    },
    excludedDomains: Array.isArray(raw.excludedDomains)
      ? raw.excludedDomains.filter((d): d is string => typeof d === 'string' && d.trim().length > 0)
      : [...DEFAULT_PREFERENCES.excludedDomains],
  };
}

export async function getPreferences(): Promise<Preferences> {
  const stored = await readStorageKey<Partial<Preferences>>(PREFS_STORAGE_KEY);
  return mergePreferences(stored);
}

export async function savePreferences(patch: Partial<Preferences>): Promise<Preferences> {
  const current = await getPreferences();
  const next = mergePreferences({
    ...current,
    ...patch,
    floatingIconPosition: patch.floatingIconPosition
      ? { ...current.floatingIconPosition, ...patch.floatingIconPosition }
      : current.floatingIconPosition,
    defaultPanelSize: patch.defaultPanelSize
      ? { ...current.defaultPanelSize, ...patch.defaultPanelSize }
      : current.defaultPanelSize,
  });
  await writeStorageKey(PREFS_STORAGE_KEY, next);
  return next;
}

export async function resetPreferences(): Promise<Preferences> {
  const defaults = mergePreferences({ onboardingCompleted: true });
  await writeStorageKey(PREFS_STORAGE_KEY, defaults);
  return defaults;
}

let syncCounter = 0;

export async function emitSyncPulse(
  originClientId: string,
  reason: SyncPulse['reason'],
  itemIds?: string[],
): Promise<SyncPulse> {
  syncCounter += 1;
  const pulse: SyncPulse = {
    seq: Date.now() * 100 + (syncCounter % 100),
    originClientId,
    timestamp: Date.now(),
    reason,
    itemIds,
  };
  await writeStorageKey(SYNC_PULSE_STORAGE_KEY, pulse);
  return pulse;
}

export function subscribeStorageChanges(handlers: {
  onPreferencesChanged?: (prefs: Preferences) => void;
  onSyncPulse?: (pulse: SyncPulse) => void;
}): () => void {
  if (typeof chrome === 'undefined' || !chrome.storage?.onChanged) {
    return () => {};
  }

  const listener = (
    changes: Record<string, chrome.storage.StorageChange>,
    areaName: string,
  ): void => {
    if (areaName !== 'local') return;
    if (changes[PREFS_STORAGE_KEY]?.newValue && handlers.onPreferencesChanged) {
      handlers.onPreferencesChanged(
        mergePreferences(changes[PREFS_STORAGE_KEY].newValue as Partial<Preferences>),
      );
    }
    if (changes[SYNC_PULSE_STORAGE_KEY]?.newValue && handlers.onSyncPulse) {
      handlers.onSyncPulse(changes[SYNC_PULSE_STORAGE_KEY].newValue as SyncPulse);
    }
  };

  chrome.storage.onChanged.addListener(listener);
  return () => {
    chrome.storage.onChanged.removeListener(listener);
  };
}

export function resolveEffectiveDarkMode(theme: Preferences['theme']): boolean {
  if (theme === 'dark') return true;
  if (theme === 'light') return false;
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  return false;
}
