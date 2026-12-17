import { useSyncStore } from '@/stores/sync.store';

/**
 * The first download since the app opened is still running: an empty list may be about to fill, so
 * it is shown as loading, not as empty.
 */
export function useFirstLoad(): boolean {
  return useSyncStore((state) => state.phase === 'syncing' && state.lastSyncedAt === null);
}
