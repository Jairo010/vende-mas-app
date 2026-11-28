import {
  mmkvStorageAdapter,
  zustandMmkvStorage,
} from '@/infrastructure/storage/mmkv-storage.adapter';

describe('key-value storage adapter', () => {
  afterEach(() => {
    mmkvStorageAdapter.clearAll();
  });

  it('stores, reads and deletes strings', () => {
    mmkvStorageAdapter.setString('email', 'ana@demo.com');
    expect(mmkvStorageAdapter.getString('email')).toBe('ana@demo.com');

    mmkvStorageAdapter.delete('email');
    expect(mmkvStorageAdapter.getString('email')).toBeUndefined();
  });

  it('keeps booleans, including false', () => {
    mmkvStorageAdapter.setBoolean('flag', false);
    expect(mmkvStorageAdapter.getBoolean('flag')).toBe(false);

    mmkvStorageAdapter.setBoolean('flag', true);
    expect(mmkvStorageAdapter.getBoolean('flag')).toBe(true);
    expect(mmkvStorageAdapter.getBoolean('missing')).toBeUndefined();
  });

  it('serves the persisted stores (session, theme) through the same backend', () => {
    zustandMmkvStorage.setItem('auth-storage', '{"state":{"isAuthenticated":true}}');

    expect(zustandMmkvStorage.getItem('auth-storage')).toBe('{"state":{"isAuthenticated":true}}');
    expect(mmkvStorageAdapter.getString('auth-storage')).toBe('{"state":{"isAuthenticated":true}}');

    zustandMmkvStorage.removeItem('auth-storage');
    expect(zustandMmkvStorage.getItem('auth-storage')).toBeNull();
  });
});
