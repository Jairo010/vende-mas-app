import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { formatMonthTitle, MonthGrid } from '@/presentation/components/ui/month-grid';
import { es } from '@/shared/i18n/es';
import { addDays, addMonths, monthOf, type DateKey, type MonthKey } from '@/shared/utils/date';
import { useThemeColors } from '@/theme';
import { AgendaDayStrip } from './agenda-day-strip';
import { visibleMonthRange, type CalendarMarks } from './agenda-marks';
import type { DaySummary } from './day-summary';
import { TaskTypeLegend } from './task-type-count';

export interface AgendaCalendarProps {
  month: MonthKey;
  today: DateKey;
  summaries: ReadonlyMap<DateKey, DaySummary>;
  /** Dots of the whole month view. */
  marks: CalendarMarks;
  onMonthChange: (month: MonthKey) => void;
  onOpenDay: (date: DateKey) => void;
}

/** Every day from the first week of the month to its last one. */
function daysOf(month: MonthKey): DateKey[] {
  const { from, to } = visibleMonthRange(`${month}-01`);
  const days: DateKey[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) days.push(day);
  return days;
}

/**
 * The home calendar: the month's days as a horizontal strip of cards, or the whole month with
 * dots from its title. Pressing a day opens its tasks. Our own component (ADR 0019).
 */
export function AgendaCalendar({
  month,
  today,
  summaries,
  marks,
  onMonthChange,
  onOpenDay,
}: AgendaCalendarProps) {
  const colors = useThemeColors();
  const [expanded, setExpanded] = useState(false);
  // "Hoy" inside the month shown: a new strip, focused on today again.
  const [focusCount, setFocusCount] = useState(0);
  const days = useMemo(() => daysOf(month), [month]);

  const dots = useMemo(() => {
    const byDay: Record<DateKey, string[]> = {};
    for (const [day, mark] of Object.entries(marks)) {
      byDay[day] = mark.dots.map((dot) => dot.color);
    }
    return byDay;
  }, [marks]);

  const move = (next: MonthKey) => {
    Haptics.selectionAsync().catch(() => {});
    onMonthChange(next);
  };

  const goToToday = () => {
    setExpanded(false);
    setFocusCount((count) => count + 1);
    move(monthOf(today));
  };

  const Toggle = expanded ? ChevronUp : ChevronDown;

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
            accessibilityState={{ expanded }}
            accessibilityHint={expanded ? es.agenda.showDays : es.agenda.showMonth}
            onPress={() => setExpanded((current) => !current)}
            className="flex-row items-center rounded-xl px-3 py-2 active:bg-muted"
          >
            <Text className="mr-1 text-base font-bold text-foreground">
              {formatMonthTitle(month)}
            </Text>
            <Toggle size={18} color={colors.mutedForeground} />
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

      {expanded ? (
        <View className="px-4">
          <MonthGrid
            month={month}
            selectedDate={null}
            today={today}
            onSelectDay={onOpenDay}
            dots={dots}
            dayTestIDPrefix="agenda-month-day"
          />
        </View>
      ) : (
        <AgendaDayStrip
          key={`${month}-${focusCount}`}
          days={days}
          today={today}
          focusDate={monthOf(today) === month ? today : `${month}-01`}
          summaries={summaries}
          onOpenDay={onOpenDay}
        />
      )}

      <View className="px-4">
        <TaskTypeLegend />
      </View>
    </View>
  );
}
