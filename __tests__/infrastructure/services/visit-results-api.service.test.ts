import type { AxiosInstance } from 'axios';
import type { IStoragePort } from '@/core/ports/storage.port';
import { VisitResultsApiService } from '@/infrastructure/api/services/visit-results-api.service';

const FROM = '2026-10-26T05:00:00.000Z';
const TO = '2026-11-16T04:59:59.999Z';
const ITEM = { type: 'ORDER', status: 'COMPLETED', scheduledAt: FROM, result: 'SUCCESS' };

describe('VisitResultsApiService', () => {
  const get = jest.fn();
  let service: VisitResultsApiService;

  beforeEach(() => {
    get.mockReset();
    const values = new Map<string, string>();
    service = new VisitResultsApiService(
      { get } as unknown as AxiosInstance,
      {
        getString: (key: string) => values.get(key),
        setString: (key: string, value: string) => void values.set(key, value),
        delete: (key: string) => void values.delete(key),
      } as unknown as IStoragePort,
    );
    get.mockResolvedValueOnce({
      data: {
        success: true,
        data: { visits: [{ ...ITEM, customerName: 'El Pana' }], truncated: false },
      },
    });
  });

  it('asks only for the own visits and keeps nothing but what it needs', async () => {
    await expect(service.findOwn('seller-1', FROM, TO)).resolves.toEqual([ITEM]);
    expect(get).toHaveBeenCalledWith('/api/v1/visits/calendar', {
      params: { from: FROM, to: TO, sellerIds: 'seller-1' },
    });
  });

  it('answers with the last results offline, never with those of another user', async () => {
    await service.findOwn('seller-1', FROM, TO);
    get.mockRejectedValue(new Error('offline'));

    await expect(service.findOwn('seller-1', FROM, TO)).resolves.toEqual([ITEM]);
    await expect(service.findOwn('seller-2', FROM, TO)).rejects.toThrow('offline');
    await expect(service.findOwn('seller-1', '2026-09-28T05:00:00.000Z', TO)).rejects.toThrow();
  });
});
