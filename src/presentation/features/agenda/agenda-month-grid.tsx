import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Gesture, GestureDetector, ScrollView } from 'react-native-gesture-handler';
import Animated, {
  SlideInLeft,
  SlideInRight,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import type { VisitEntity } from '@/core/entities/visit.entity';
import { WeekdayHeader } from '@/presentation/components/ui/month-grid';
import { addDays, monthOf, type DateKey, type MonthKey } from '@/shared/utils/date';
import { visibleMonthRange } from './agenda-marks';
import { AgendaMonthCell } from './agenda-month-cell';
import type { DaySummary } from './day-summary';
import { zoomFromPinch, type MonthZoom } from './month-zoom';

/** A horizontal drag longer than this (or a quick flick) changes the month. */
const SWIPE_DISTANCE = 60;
const SWIPE_VELOCITY = 500;
const SLIDE_MS = 220;
/** Height of a week when the stores are listed: the month scrolls then. */
const DETAIL_WEEK_HEIGHT = 136;
/** While pinching, the grid follows the fingers this much at most, as a hint of what comes. */
const PINCH_HINT = 0.08;
/** Narrower than this, "✓67% ✗33%" does not fit on one line. */
const NARROW_CELL = 72;
/** A cell shorter than this has no room for the day, its counts and its figures one under another. */
const SHORT_CELL = 80;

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
  /** The month is still being read: each day shows a placeholder. */
  loading?: boolean;
  /** Where the new month comes from: 1 the next one, -1 the previous one. */
  direction: 1 | -1;
  zoom: MonthZoom;
  /** The closest level the pinch may reach. */
  maxZoom?: MonthZoom;
  /** Each day's tasks in list order; read only when zoomed in. */
  tasksByDay: ReadonlyMap<DateKey, readonly VisitEntity[]>;
  onSwipe: (step: 1 | -1) => void;
  onZoom: (zoom: MonthZoom) => void;
  onPressDay: (date: DateKey) => void;
  /** The day open beside the month (lying down), outlined. */
  selectedDate?: DateKey | null;
}

/**
 * The whole month at once, one cell per day with its tasks and results. Swiping sideways moves
 * a month; the new one slides in from that side. Pinching changes how much each day tells (a
 * level at a time); zoomed all the way in, the weeks grow and the month scrolls.
 */
export function AgendaMonthGrid({
  month,
  today,
  summaries,
  loading = false,
  direction,
  zoom,
  maxZoom,
  tasksByDay,
  onSwipe,
  onZoom,
  onPressDay,
  selectedDate = null,
}: AgendaMonthGridProps) {
  const weeks = useMemo(() => weeksOf(month), [month]);
  // Lying down, a day is wider than tall: its parts go side by side.
  const [wide, setWide] = useState(false);
  const [narrow, setNarrow] = useState(false);
  const pinchScale = useSharedValue(1);
  const pinchStyle = useAnimatedStyle(() => ({ transform: [{ scale: pinchScale.value }] }));

  const gestures = useMemo(() => {
    const swipe = Gesture.Pan()
      .runOnJS(true)
      .maxPointers(1)
      .activeOffsetX([-20, 20])
      .failOffsetY([-20, 20])
      .onEnd((event) => {
        const far =
          Math.abs(event.translationX) > SWIPE_DISTANCE ||
          Math.abs(event.velocityX) > SWIPE_VELOCITY;
        if (far) onSwipe(event.translationX < 0 ? 1 : -1);
      });
    const pinch = Gesture.Pinch()
      .runOnJS(true)
      .onUpdate((event) => {
        pinchScale.value = Math.min(Math.max(event.scale, 1 - PINCH_HINT), 1 + PINCH_HINT);
      })
      .onEnd((event) => {
        const next = zoomFromPinch(zoom, event.scale, maxZoom);
        if (next !== zoom) onZoom(next);
      })
      .onFinalize(() => {
        pinchScale.value = withTiming(1, { duration: 160 });
      });
    return Gesture.Simultaneous(pinch, swipe);
  }, [onSwipe, onZoom, zoom, maxZoom, pinchScale]);

  const detail = zoom === 'detail';
  const rows = weeks.map((week) => (
    <View
      key={week[0]}
      className={detail ? 'flex-row' : 'flex-1 flex-row'}
      style={detail ? { height: DETAIL_WEEK_HEIGHT } : undefined}
    >
      {week.map((date) => (
        <AgendaMonthCell
          key={date}
          date={date}
          today={today}
          outside={monthOf(date) !== month}
          summary={summaries.get(date)}
          loading={loading}
          zoom={zoom}
          tasks={detail ? tasksByDay.get(date) : undefined}
          wide={wide && !detail}
          selected={date === selectedDate}
          narrow={narrow}
          onPress={onPressDay}
        />
      ))}
    </View>
  ));

  return (
    <GestureDetector gesture={gestures}>
      <Animated.View testID="agenda-month-grid" className="flex-1" style={pinchStyle}>
        <WeekdayHeader />
        <Animated.View
          key={month}
          entering={(direction === 1 ? SlideInRight : SlideInLeft).duration(SLIDE_MS)}
          className="flex-1"
          onLayout={({ nativeEvent }) => {
            const { width, height } = nativeEvent.layout;
            const cellWidth = width / 7;
            const cellHeight = height / weeks.length;
            // Lying down, cells are wider than tall; with the day panel open, short and square.
            setWide(cellWidth >= cellHeight || cellHeight < SHORT_CELL);
            setNarrow(cellWidth < NARROW_CELL);
          }}
        >
          {detail ? (
            <ScrollView testID="agenda-month-scroll" showsVerticalScrollIndicator={false}>
              {rows}
            </ScrollView>
          ) : (
            rows
          )}
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}
