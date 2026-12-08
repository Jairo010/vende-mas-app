import type { AxiosInstance } from 'axios';
import type { IStoragePort } from '@/core/ports/storage.port';
import type { IVisitResultsPort } from '@/core/ports/visit-results.port';
import type { VisitResultItem } from '@/core/types/visit.types';
import { apiClient } from '@/infrastructure/api/client/api-client';
import { unwrapApiData } from '@/infrastructure/api/client/unwrap-response';
import type { VisitCalendarResponseDto } from '@/infrastructure/api/dto/visit.dto';
import { mmkvStorageAdapter } from '@/infrastructure/storage/mmkv-storage.adapter';
import { API_ENDPOINTS } from '@/shared/constants/api.constants';
import { STORAGE_KEYS } from '@/shared/constants/storage-keys.constants';

/** Windows (months) kept for offline use, the last ones read. */
const MAX_CACHED_WINDOWS = 3;

interface CachedResults {
  sellerId: string;
  /** Newest first; `from` identifies the window. */
  windows: Array<{ from: string; items: VisitResultItem[] }>;
}

/** Results of the user's past visits from `GET /visits/calendar`, the CRM agenda's source. */
export class VisitResultsApiService implements IVisitResultsPort {
  constructor(
    private readonly client: AxiosInstance = apiClient,
    private readonly storage: IStoragePort = mmkvStorageAdapter,
  ) {}

  public async findOwn(sellerId: string, from: string, to: string): Promise<VisitResultItem[]> {
    try {
      const response = await this.client.get<unknown>(API_ENDPOINTS.visits.calendar, {
        // A supervisor reaches the whole team: only their own tasks belong on their phone.
        params: { from, to, sellerIds: sellerId },
      });
      const items = unwrapApiData<VisitCalendarResponseDto>(response.data).visits.map(
        ({ type, status, scheduledAt, result }) => ({ type, status, scheduledAt, result }),
      );
      this.writeCache(sellerId, from, items);
      return items;
    } catch (error) {
      const cached = this.readCache(sellerId).find((window) => window.from === from);
      if (cached) return cached.items;
      throw error;
    }
  }

  public clearCache(): void {
    this.storage.delete(STORAGE_KEYS.VISIT_RESULTS);
  }

  private writeCache(sellerId: string, from: string, items: VisitResultItem[]): void {
    const others = this.readCache(sellerId).filter((window) => window.from !== from);
    const cached: CachedResults = {
      sellerId,
      windows: [{ from, items }, ...others].slice(0, MAX_CACHED_WINDOWS),
    };
    this.storage.setString(STORAGE_KEYS.VISIT_RESULTS, JSON.stringify(cached));
  }

  private readCache(sellerId: string): CachedResults['windows'] {
    const raw = this.storage.getString(STORAGE_KEYS.VISIT_RESULTS);
    if (!raw) return [];
    try {
      const cached = JSON.parse(raw) as CachedResults;
      return cached.sellerId === sellerId ? cached.windows : [];
    } catch {
      return [];
    }
  }
}

export const visitResultsApiService = new VisitResultsApiService();
