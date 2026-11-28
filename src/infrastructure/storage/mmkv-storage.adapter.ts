import type { MMKV } from 'react-native-mmkv';
import type { IStoragePort } from '@/core/ports/storage.port';

/** The synchronous key-value store under the app's preferences and persisted stores. */
interface KeyValueBackend {
  getString: (key: string) => string | undefined;
  setString: (key: string, value: string) => void;
  remove: (key: string) => void;
  clearAll: () => void;
}

/** MMKV: the store of every native build (development, preview and the stores). */
function mmkvBackend(): KeyValueBackend | null {
  try {
    // Required lazily: Expo Go has no MMKV (NitroModules) native code and must not crash here.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mmkvModule = require('react-native-mmkv') as { createMMKV?: () => MMKV };
    if (typeof mmkvModule?.createMMKV !== 'function') return null;
    const mmkv = mmkvModule.createMMKV();
    return {
      getString: (key) => mmkv.getString(key),
      setString: (key, value) => mmkv.set(key, value),
      remove: (key) => {
        mmkv.remove(key);
      },
      clearAll: () => mmkv.clearAll(),
    };
  } catch {
    return null;
  }
}

/**
 * expo-sqlite's key-value store: Expo Go ships it, so the session and preferences survive
 * closing the app there too (it used to fall back to memory and ask for the login every time).
 * Used only after a write/read probe succeeds.
 */
function sqliteBackend(): KeyValueBackend | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const kvStore = require('expo-sqlite/kv-store') as {
      default?: {
        getItemSync: (key: string) => string | null;
        setItemSync: (key: string, value: string) => void;
        removeItemSync: (key: string) => boolean;
        clearSync: () => boolean;
      };
    };
    const storage = kvStore?.default;
    if (!storage) return null;
    const probeKey = '__storage_probe__';
    storage.setItemSync(probeKey, '1');
    const works = storage.getItemSync(probeKey) === '1';
    storage.removeItemSync(probeKey);
    if (!works) return null;
    return {
      getString: (key) => storage.getItemSync(key) ?? undefined,
      setString: (key, value) => storage.setItemSync(key, value),
      remove: (key) => {
        storage.removeItemSync(key);
      },
      clearAll: () => {
        storage.clearSync();
      },
    };
  } catch {
    return null;
  }
}

/** Last resort (unit tests): lost when the app closes. */
function memoryBackend(): KeyValueBackend {
  const values = new Map<string, string>();
  return {
    getString: (key) => values.get(key),
    setString: (key, value) => {
      values.set(key, value);
    },
    remove: (key) => {
      values.delete(key);
    },
    clearAll: () => values.clear(),
  };
}

const backend: KeyValueBackend = mmkvBackend() ?? sqliteBackend() ?? memoryBackend();

// Booleans are kept as text so every backend stores them the same way.
const TRUE = 'true';
const FALSE = 'false';

export const mmkvStorageAdapter: IStoragePort = {
  getString: (key: string) => backend.getString(key),
  setString: (key: string, value: string) => backend.setString(key, value),
  getBoolean: (key: string) => {
    const value = backend.getString(key);
    if (value === TRUE) return true;
    if (value === FALSE) return false;
    return undefined;
  },
  setBoolean: (key: string, value: boolean) => backend.setString(key, value ? TRUE : FALSE),
  delete: (key: string) => backend.remove(key),
  clearAll: () => backend.clearAll(),
};

// Zustand persist middleware storage adapter
export const zustandMmkvStorage = {
  setItem: (key: string, value: string) => backend.setString(key, value),
  getItem: (key: string) => backend.getString(key) ?? null,
  removeItem: (key: string) => backend.remove(key),
};
