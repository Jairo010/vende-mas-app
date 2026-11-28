import type { RouteDay } from '@/core/types/route.types';
import { routeDayOfWeekAfter } from '@/core/value-objects/collection-calendar';
import type { DateKey } from '@/shared/utils/date';

/**
 * Weekdays the seller's route goes through the customer's zone. Empty when the customer has no
 * zone or the route does not go there.
 */
export function routeWeekdaysOf(
  zoneId: string | null | undefined,
  routeDays: readonly RouteDay[],
): readonly number[] {
  if (!zoneId) return [];
  return [
    ...new Set(routeDays.filter((day) => day.zoneId === zoneId).map((day) => day.weekday)),
  ].sort((a, b) => a - b);
}

/**
 * "Siguiente semana" (app ADR 0022): the first day of next calendar week the route passes by the
 * customer, or a week from today when it has no route. Any other day can still be chosen: routes
 * can be broken (API ADR 0047).
 */
export function nextWeekRouteDay(today: DateKey, weekdays: readonly number[]): DateKey {
  return routeDayOfWeekAfter(today, weekdays) as DateKey;
}
