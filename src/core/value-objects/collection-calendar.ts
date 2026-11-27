/**
 * When a sale is collected (API ADR 0046, same rule as `shared/domain/collections/
 * collection-calendar.ts` in the API): from the calendar week (Monday to Sunday) after the one of
 * the delivery, on the first day of that week the seller's route passes by the customer's zone,
 * one payment per week. Without a route, a week after another from the delivery.
 *
 * Days are YYYY-MM-DD strings in the company's time zone.
 */

const addDays = (date: string, days: number): string => {
  const day = new Date(`${date}T12:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
};

/** ISO weekday (1 = Monday … 7 = Sunday) of a YYYY-MM-DD day. */
export function isoWeekday(date: string): number {
  return new Date(`${date}T12:00:00Z`).getUTCDay() || 7;
}

/** Monday of the calendar week of a day. */
export function weekStart(date: string): string {
  return addDays(date, 1 - isoWeekday(date));
}

/**
 * The first route day of the calendar week `weeksAhead` weeks after the one of `date`, or `date`
 * plus that many weeks when there is no route.
 */
export function routeDayOfWeekAfter(
  date: string,
  routeWeekdays: readonly number[],
  weeksAhead = 1,
): string {
  if (routeWeekdays.length === 0) return addDays(date, 7 * weeksAhead);
  const first = Math.min(...routeWeekdays);
  return addDays(weekStart(date), 7 * weeksAhead + first - 1);
}

/** Due day of each of the `count` payments of a sale delivered on `deliveryDate`. */
export function collectionDates(
  deliveryDate: string,
  routeWeekdays: readonly number[],
  count: number,
): string[] {
  return Array.from({ length: Math.max(1, count) }, (_, index) =>
    routeDayOfWeekAfter(deliveryDate, routeWeekdays, index + 1),
  );
}
