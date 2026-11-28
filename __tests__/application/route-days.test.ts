import { nextWeekRouteDay, routeWeekdaysOf } from '@/application/route/route-days';
import { collectionDates } from '@/core/value-objects/collection-calendar';

// 2026-11-09 is a Monday.
const MONDAY = '2026-11-09';
const TUESDAY = '2026-11-10';
const route = [
  { weekday: 4, zoneId: 'centro' },
  { weekday: 1, zoneId: 'centro' },
  { weekday: 7, zoneId: 'sur' },
  { weekday: 2, zoneId: 'norte' },
];

describe('routeWeekdaysOf', () => {
  it('gives the days the route goes through the zone, once and in order', () => {
    expect(routeWeekdaysOf('centro', route)).toEqual([1, 4]);
  });

  it('has none for a customer without a zone or off the route', () => {
    expect(routeWeekdaysOf(null, route)).toEqual([]);
    expect(routeWeekdaysOf('otra', route)).toEqual([]);
  });
});

describe('nextWeekRouteDay (app ADR 0022)', () => {
  it('takes the first route day of next calendar week', () => {
    expect(nextWeekRouteDay(TUESDAY, [1, 4])).toBe('2026-11-16');
    expect(nextWeekRouteDay(MONDAY, [4])).toBe('2026-11-19');
  });

  it('is a week from today without a route', () => {
    expect(nextWeekRouteDay(TUESDAY, [])).toBe('2026-11-17');
  });
});

describe('collectionDates (API ADR 0046)', () => {
  it('collects from the week after the delivery, on its first route day', () => {
    // Delivered on Friday 13, route on Mondays: Monday 16, then a week after another.
    expect(collectionDates('2026-11-13', [1], 3)).toEqual([
      '2026-11-16',
      '2026-11-23',
      '2026-11-30',
    ]);
    // Delivered on Wednesday 11, route on Thursdays: the Thursday of next week, not the day after.
    expect(collectionDates('2026-11-11', [4], 1)).toEqual(['2026-11-19']);
  });

  it('counts a week after another from the delivery without a route', () => {
    expect(collectionDates('2026-11-13', [], 2)).toEqual(['2026-11-20', '2026-11-27']);
  });
});
