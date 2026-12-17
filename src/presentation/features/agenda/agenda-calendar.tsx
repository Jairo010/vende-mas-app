import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ChevronLeft, ChevronRight, Maximize2 } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { formatMonthTitle } from '@/presentation/components/ui/month-grid';
import { es } from '@/shared/i18n/es';
import { addDays, addMonths, monthOf, type DateKey, type MonthKey } from '@/shared/utils/date';
import { useThemeColors } from '@/theme';
import { AgendaDayStrip } from './agenda-day-strip';
import { visibleMonthRange } from './agenda-marks';
import type { DaySummary } from './day-summary';
import { TaskTypeLegend } from './task-type-count';

export interface AgendaCalendarProps {
  month: MonthKey;
  today: DateKey;
  summaries: ReadonlyMap<DateKey, DaySummary>;
  /** The days are still being read: each one shows a placeholder for its tasks. */
  loading?: boolean;
  onMonthChange: (month: MonthKey) => void;
  /** The day shown under the calendar. */
  selectedDate: DateKey;
  onSelectDay: (date: DateKey) => void;
  /** The whole month in one view (app ADR 0028). */
  onOpenMonth: (month: MonthKey) => void;
}

/** Every day from the first week of the month to its last one. */
function daysOf(month: MonthKey): DateKey[] {
  const { from, to } = visibleMonthRange(`${month}-01`);
  const days: DateKey[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) days.push(day);
  return days;
}

/**
 * The home calendar: the month's days as a horizontal strip of cards. Pressing a day shows its
 * summary under the calendar; the month's title opens the whole month in one view. Our own
 * component (ADR 0019).
 */
export function AgendaCalendar({
  month,
  today,
  summaries,
  loading = false,
  onMonthChange,
  selectedDate,
  onSelectDay,
  onOpenMonth,
}: AgendaCalendarProps) {
  const colors = useThemeColors();
  // "Hoy" inside the month shown: a new strip, focused on today again.
  const [focusCount, setFocusCount] = useState(0);
  const days = useMemo(() => daysOf(month), [month]);

  const move = (next: MonthKey) => {
    Haptics.selectionAsync().catch(() => {});
    onMonthChange(next);
  };

  const goToToday = () => {
    onSelectDay(today);
    setFocusCount((count) => count + 1);
    move(monthOf(today));
  };

  return (
    <View testID="agenda-calendar" className="gap-3 py-3">
      <View className="flex-row items-center justify-between px-4">
        <Pressable
          testID="agenda-calendar-previous"
          accessibilityRole="button"
          accessibilityLabel={es.agenda.previousMonth}
          onPress={() => move(addMonths(month, -1))}
          hitSlop={8}
          className="h-10 w-10 items-center justify-center rounded-xl active:bg-muted"
        >
          <ChevronLeft size={20} color={colors.foreground} />
        </Pressable>

        <View className="flex-row items-center gap-2">
          <Pressable
            testID="agenda-calendar-title"
            accessibilityRole="button"
            accessibilityHint={es.agenda.month.open}
            onPress={() => onOpenMonth(month)}
            className="flex-row items-center rounded-xl px-3 py-2 active:bg-muted"
          >
            <Text className="mr-1.5 text-base font-bold text-foreground">
              {formatMonthTitle(month)}
            </Text>
            <Maximize2 size={16} color={colors.mutedForeground} />
          </Pressable>
          <Pressable
            testID="agenda-go-today"
            accessibilityRole="button"
            onPress={goToToday}
            hitSlop={8}
            className="rounded-full border border-border px-3 py-1 active:bg-muted"
          >
            <Text className="text-xs font-semibold text-foreground">{es.agenda.goToToday}</Text>
          </Pressable>
        </View>

        <Pressable
          testID="agenda-calendar-next"
          accessibilityRole="button"
          accessibilityLabel={es.agenda.nextMonth}
          onPress={() => move(addMonths(month, 1))}
          hitSlop={8}
          className="h-10 w-10 items-center justify-center rounded-xl active:bg-muted"
        >
          <ChevronRight size={20} color={colors.foreground} />
        </Pressable>
      </View>

      <AgendaDayStrip
        key={`${month}-${focusCount}`}
        days={days}
        today={today}
        focusDate={monthOf(today) === month ? today : `${month}-01`}
        summaries={summaries}
        loading={loading}
        selectedDate={selectedDate}
        onSelectDay={(date) => {
          Haptics.selectionAsync().catch(() => {});
          onSelectDay(date);
        }}
      />

      <View className="flex-row items-center justify-between px-4">
        <TaskTypeLegend />
        <Pressable
          testID="agenda-open-month"
          accessibilityRole="button"
          onPress={() => onOpenMonth(month)}
          hitSlop={8}
          className="flex-row items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1.5 active:opacity-70"
        >
          <Maximize2 size={14} color={colors.primary} />
          <Text className="text-xs font-semibold text-primary">{es.agenda.month.open}</Text>
        </Pressable>
      </View>
    </View>
  );
}
