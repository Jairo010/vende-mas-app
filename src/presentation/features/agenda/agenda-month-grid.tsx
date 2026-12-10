import { useMemo } from 'react';
import { View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { SlideInLeft, SlideInRight } from 'react-native-reanimated';
import { WeekdayHeader } from '@/presentation/components/ui/month-grid';
import { addDays, monthOf, type DateKey, type MonthKey } from '@/shared/utils/date';
import { visibleMonthRange } from './agenda-marks';
import { AgendaMonthCell } from './agenda-month-cell';
import type { DaySummary } from './day-summary';

/** A horizontal drag longer than this (or a quick flick) changes the month. */
const SWIPE_DISTANCE = 60;
const SWIPE_VELOCITY = 500;
const SLIDE_MS = 220;

/** The month's full weeks, Monday to Sunday. */
function weeksOf(month: MonthKey): DateKey[][] {
  const { from, to } = visibleMonthRange(`${month}-01`);
  const weeks: DateKey[][] = [];
  for (let day = from; day <= to; day = addDays(day, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, index) => addDays(day, index)));
  }
  return weeks;
}

export interface AgendaMonthGridProps {
  month: MonthKey;
  today: DateKey;
  summaries: ReadonlyMap<DateKey, DaySummary>;
  /** Where the new month comes from: 1 the next one, -1 the previous one. */
  direction: 1 | -1;
  onSwipe: (step: 1 | -1) => void;
  onPressDay: (date: DateKey) => void;
}

/**
 * The whole month at once, one cell per day with its tasks and results. Swiping sideways moves
 * a month; the new one slides in from that side.
 */
export function AgendaMonthGrid({
  month,
  today,
  summaries,
  direction,
  onSwipe,
  onPressDay,
}: AgendaMonthGridProps) {
  const weeks = useMemo(() => weeksOf(month), [month]);

  const swipe = useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .activeOffsetX([-20, 20])
        .failOffsetY([-20, 20])
        .onEnd((event) => {
          const far =
            Math.abs(event.translationX) > SWIPE_DISTANCE ||
            Math.abs(event.velocityX) > SWIPE_VELOCITY;
          if (far) onSwipe(event.translationX < 0 ? 1 : -1);
        }),
    [onSwipe],
  );

  return (
    <GestureDetector gesture={swipe}>
      <View testID="agenda-month-grid" className="flex-1">
        <WeekdayHeader />
        <Animated.View
          key={month}
          entering={(direction === 1 ? SlideInRight : SlideInLeft).duration(SLIDE_MS)}
          className="flex-1"
        >
          {weeks.map((week) => (
            <View key={week[0]} className="flex-1 flex-row">
              {week.map((date) => (
                <AgendaMonthCell
                  key={date}
                  date={date}
                  today={today}
                  outside={monthOf(date) !== month}
                  summary={summaries.get(date)}
                  onPress={onPressDay}
                />
              ))}
            </View>
          ))}
        </Animated.View>
      </View>
    </GestureDetector>
  );
}
