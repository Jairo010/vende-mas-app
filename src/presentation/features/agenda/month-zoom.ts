import { MONTH_ZOOM_LEVELS, type MonthZoom } from '@/stores/app.store';

export { MONTH_ZOOM_LEVELS, type MonthZoom };

/**
 * The closest level lying down: the store names are left to the day's tasks there, where they
 * read better than squeezed into wide, short cells (app ADR 0028).
 */
export const LANDSCAPE_MAX_ZOOM: MonthZoom = 'normal';

/** `zoom`, or `max` if `zoom` is closer than it. */
export function capZoom(zoom: MonthZoom, max: MonthZoom): MonthZoom {
  return MONTH_ZOOM_LEVELS.indexOf(zoom) > MONTH_ZOOM_LEVELS.indexOf(max) ? max : zoom;
}

/** One level closer (`step` 1) or further (`step` -1), stopping at the ends (or at `max`). */
export function stepZoom(
  zoom: MonthZoom,
  step: 1 | -1,
  max: MonthZoom = MONTH_ZOOM_LEVELS[MONTH_ZOOM_LEVELS.length - 1],
): MonthZoom {
  const index = MONTH_ZOOM_LEVELS.indexOf(zoom) + step;
  const last = MONTH_ZOOM_LEVELS.indexOf(max);
  return MONTH_ZOOM_LEVELS[Math.min(Math.max(index, 0), last)];
}

/** A pinch wider than this zooms in, narrower than its inverse zooms out. */
export const PINCH_STEP = 1.2;

/** The level a pinch of `scale` leads to, or the same one if it was too small. */
export function zoomFromPinch(zoom: MonthZoom, scale: number, max?: MonthZoom): MonthZoom {
  if (scale >= PINCH_STEP) return stepZoom(zoom, 1, max);
  if (scale <= 1 / PINCH_STEP) return stepZoom(zoom, -1, max);
  return zoom;
}
