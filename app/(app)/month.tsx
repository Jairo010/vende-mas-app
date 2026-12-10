import { useCallback, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import type { VisitEntity } from '@/core/entities/visit.entity';
import type { VisitType } from '@/core/types/visit.types';
import { ScreenHeader } from '@/presentation/components/common/screen-header';
import { formatMonthTitle } from '@/presentation/components/ui/month-grid';
import { AgendaDaySheet } from '@/presentation/features/agenda/agenda-day-sheet';
import { AgendaMonthGrid } from '@/presentation/features/agenda/agenda-month-grid';
import {
  TASK_TYPE_ORDER,
  TaskTypeCount,
  TaskTypeLegend,
} from '@/presentation/features/agenda/task-type-count';
import { useAgendaMonth } from '@/presentation/features/agenda/use-agenda-month';
import { es } from '@/shared/i18n/es';
import { addMonths, monthOf, todayKey, type DateKey, type MonthKey } from '@/shared/utils/date';
import { useThemeColors } from '@/theme';

const m = es.agenda.month;

/**
 * The seller's whole month in one view: every day with its tasks by type and how it went or is
 * going (app ADR 0028). Swipe or use the arrows to change month; pressing a day shows it in a
 * sheet, from where its own screen opens.
 */
export default function MonthScreen() {
  const router = useRouter();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ month?: string }>();
  const [month, setMonth] = useState<MonthKey>(() => params.month ?? monthOf(todayKey(new Date())));
  const [direction, setDirection] = useState<1 | -1>(1);
  const [selected, setSelected] = useState<DateKey | null>(null);
  const { today, visits, summaries } = useAgendaMonth(month);

  const move = useCallback((step: 1 | -1) => {
    Haptics.selectionAsync().catch(() => {});
    setDirection(step);
    setMonth((current) => addMonths(current, step));
  }, []);

  const goToToday = () => {
    const target = monthOf(today);
    if (target === month) return;
    Haptics.selectionAsync().catch(() => {});
    setDirection(target > month ? 1 : -1);
    setMonth(target);
  };

  // The month's own days only: the faded ones belong to the months around it.
  const totals = useMemo(() => {
    const byType: Record<VisitType, number> = { ORDER: 0, COLLECTION: 0, OPPORTUNITY: 0 };
    for (const [day, summary] of summaries) {
      if (monthOf(day) !== month) continue;
      for (const type of TASK_TYPE_ORDER) byType[type] += summary.byType[type];
    }
    return byType;
  }, [summaries, month]);

  const openDay = (date: DateKey) => {
    setSelected(null);
    router.push({ pathname: '/(app)/day/[date]', params: { date } });
  };
  const openVisit = (visit: VisitEntity) => {
    setSelected(null);
    router.push({ pathname: '/(app)/visit/[id]', params: { id: visit.id } });
  };

  return (
    <View className="flex-1 bg-background" style={{ paddingBottom: insets.bottom }}>
      <ScreenHeader
        title={m.title}
        onBack={() => router.back()}
        rightElement={
          // Only the "+": the grid needs the room (its name is read aloud).
          <Pressable
            testID="month-new-visit"
            accessibilityRole="button"
            accessibilityLabel={es.agenda.newVisit}
            onPress={() => router.push({ pathname: '/(app)/visit/new', params: { date: today } })}
            hitSlop={8}
            className="h-10 w-10 items-center justify-center rounded-xl bg-primary active:opacity-80"
          >
            <Plus size={22} color={colors.primaryForeground} />
          </Pressable>
        }
      />

      <View className="flex-row items-center justify-between px-3 pt-2">
        <Pressable
          testID="month-previous"
          accessibilityRole="button"
          accessibilityLabel={es.agenda.previousMonth}
          onPress={() => move(-1)}
          hitSlop={8}
          className="h-10 w-10 items-center justify-center rounded-xl active:bg-muted"
        >
          <ChevronLeft size={20} color={colors.foreground} />
        </Pressable>
        <View className="flex-row items-center gap-2">
          <Text testID="month-title" className="text-lg font-bold text-foreground">
            {formatMonthTitle(month)}
          </Text>
          {monthOf(today) !== month ? (
            <Pressable
              testID="month-go-today"
              accessibilityRole="button"
              onPress={goToToday}
              hitSlop={8}
              className="rounded-full border border-border px-3 py-1 active:bg-muted"
            >
              <Text className="text-xs font-semibold text-foreground">{es.agenda.goToToday}</Text>
            </Pressable>
          ) : null}
        </View>
        <Pressable
          testID="month-next"
          accessibilityRole="button"
          accessibilityLabel={es.agenda.nextMonth}
          onPress={() => move(1)}
          hitSlop={8}
          className="h-10 w-10 items-center justify-center rounded-xl active:bg-muted"
        >
          <ChevronRight size={20} color={colors.foreground} />
        </Pressable>
      </View>

      <View className="flex-row flex-wrap items-center justify-between gap-2 px-4 pb-2">
        <TaskTypeLegend />
        <View testID="month-totals" className="flex-row gap-1">
          {TASK_TYPE_ORDER.filter((type) => totals[type] > 0).map((type) => (
            <TaskTypeCount key={type} type={type} count={totals[type]} />
          ))}
        </View>
      </View>

      <View className="flex-1 px-1.5 pb-2">
        <AgendaMonthGrid
          month={month}
          today={today}
          summaries={summaries}
          direction={direction}
          onSwipe={move}
          onPressDay={(date) => {
            Haptics.selectionAsync().catch(() => {});
            setSelected(date);
          }}
        />
      </View>

      <AgendaDaySheet
        date={selected}
        today={today}
        summary={selected ? summaries.get(selected) : undefined}
        visits={visits}
        onClose={() => setSelected(null)}
        onOpenDay={openDay}
        onOpenVisit={openVisit}
      />
    </View>
  );
}
