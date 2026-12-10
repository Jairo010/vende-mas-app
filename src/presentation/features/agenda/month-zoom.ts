import { MONTH_ZOOM_LEVELS, type MonthZoom } from '@/stores/app.store';

export { MONTH_ZOOM_LEVELS, type MonthZoom };

/** One level closer (`step` 1) or further (`step` -1), stopping at the ends. */
export function stepZoom(zoom: MonthZoom, step: 1 | -1): MonthZoom {
  const index = MONTH_ZOOM_LEVELS.indexOf(zoom) + step;
  return MONTH_ZOOM_LEVELS[Math.min(Math.max(index, 0), MONTH_ZOOM_LEVELS.length - 1)];
}

/** A pinch wider than this zooms in, narrower than its inverse zooms out. */
export const PINCH_STEP = 1.2;

/** The level a pinch of `scale` leads to, or the same one if it was too small. */
export function zoomFromPinch(zoom: MonthZoom, scale: number): MonthZoom {
  if (scale >= PINCH_STEP) return stepZoom(zoom, 1);
  if (scale <= 1 / PINCH_STEP) return stepZoom(zoom, -1);
  return zoom;
}
