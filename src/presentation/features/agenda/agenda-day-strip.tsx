import { useRef } from 'react';
import { ScrollView, useWindowDimensions } from 'react-native';
import type { DateKey } from '@/shared/utils/date';
import { AgendaDayCard, DAY_CARD_WIDTH } from './agenda-day-card';
import type { DaySummary } from './day-summary';

const GAP = 8;
const PADDING = 16;

export interface AgendaDayStripProps {
  days: readonly DateKey[];
  today: DateKey;
  /** The day shown in the middle when the strip appears. */
  focusDate: DateKey;
  summaries: ReadonlyMap<DateKey, DaySummary>;
  loading?: boolean;
  selectedDate: DateKey;
  onSelectDay: (date: DateKey) => void;
}

/**
 * Days side by side, to swipe through. A plain scroll view, not a virtualized list: a month is
 * few cards and they must never be left blank (ADR 0019). Give it another `key` to focus again.
 */
export function AgendaDayStrip({
  days,
  today,
  focusDate,
  summaries,
  loading = false,
  selectedDate,
  onSelectDay,
}: AgendaDayStripProps) {
  const scroll = useRef<ScrollView>(null);
  const focused = useRef(false);
  const { width } = useWindowDimensions();

  const focus = () => {
    // Once: later size changes must not take the seller away from where they scrolled.
    if (focused.current) return;
    focused.current = true;
    const left = PADDING + Math.max(0, days.indexOf(focusDate)) * (DAY_CARD_WIDTH + GAP);
    scroll.current?.scrollTo({
      x: Math.max(0, left - (width - DAY_CARD_WIDTH) / 2),
      animated: false,
    });
  };

  return (
    <ScrollView
      ref={scroll}
      testID="agenda-day-strip"
      horizontal
      showsHorizontalScrollIndicator={false}
      onContentSizeChange={focus}
      contentContainerStyle={{ gap: GAP, paddingHorizontal: PADDING }}
    >
      {days.map((date) => (
        <AgendaDayCard
          key={date}
          date={date}
          today={today}
          summary={summaries.get(date)}
          loading={loading}
          selected={date === selectedDate}
          onPress={onSelectDay}
        />
      ))}
    </ScrollView>
  );
}
