import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { zustandMmkvStorage } from '@/infrastructure/storage/mmkv-storage.adapter';

/**
 * How close the month view is (app ADR 0028): `glance` only marks which days have work and how
 * past ones went, `normal` adds the counts and figures, `detail` lists the stores of each day.
 */
export const MONTH_ZOOM_LEVELS = ['glance', 'normal', 'detail'] as const;
export type MonthZoom = (typeof MONTH_ZOOM_LEVELS)[number];

interface AppState {
  hasCompletedOnboarding: boolean;
  setOnboardingCompleted: (completed: boolean) => void;
  /** The month view opens as close as the seller left it (app ADR 0028). */
  monthZoom: MonthZoom;
  setMonthZoom: (zoom: MonthZoom) => void;
  /** The month view opens lying down, unless the seller turned it upright. */
  monthLandscape: boolean;
  setMonthLandscape: (landscape: boolean) => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      hasCompletedOnboarding: false,
      setOnboardingCompleted: (completed) => set({ hasCompletedOnboarding: completed }),
      monthZoom: 'normal',
      setMonthZoom: (zoom) => set({ monthZoom: zoom }),
      monthLandscape: true,
      setMonthLandscape: (landscape) => set({ monthLandscape: landscape }),
    }),
    {
      name: 'app-storage',
      storage: createJSONStorage(() => zustandMmkvStorage),
    },
  ),
);
