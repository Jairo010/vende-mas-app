import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  RotateCw,
  ZoomIn,
} from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import type { VisitEntity } from '@/core/entities/visit.entity';
import type { VisitType } from '@/core/types/visit.types';
import { ScreenHeader } from '@/presentation/components/common/screen-header';
import { formatMonthTitle } from '@/presentation/components/ui/month-grid';
import { AgendaDayPanel } from '@/presentation/features/agenda/agenda-day-panel';
import { AgendaDaySheet } from '@/presentation/features/agenda/agenda-day-sheet';
import { AgendaMonthGrid } from '@/presentation/features/agenda/agenda-month-grid';
import { splitDayTasks } from '@/presentation/features/agenda/day-tasks';
import {
  capZoom,
  LANDSCAPE_MAX_ZOOM,
  MONTH_ZOOM_LEVELS,
  stepZoom,
  type MonthZoom,
} from '@/presentation/features/agenda/month-zoom';
import {
  TASK_TYPE_ORDER,
  TaskTypeCount,
  TaskTypeLegend,
} from '@/presentation/features/agenda/task-type-count';
import { useAgendaMonth } from '@/presentation/features/agenda/use-agenda-month';
import { es } from '@/shared/i18n/es';
import {
  addMonths,
  monthOf,
  toDateKey,
  todayKey,
  type DateKey,
  type MonthKey,
} from '@/shared/utils/date';
import { canRotateScreen, useScreenOrientation } from '@/shared/hooks/use-screen-orientation';
import { useAppStore } from '@/stores/app.store';
import { useThemeColors } from '@/theme';
import { useAppRouter } from '@/shared/hooks/use-app-router';

const m = es.agenda.month;

/** − and +: the same as pinching, for one hand or whoever does not know the gesture. */
function ZoomControl({
  zoom,
  max,
  onZoom,
}: {
  zoom: MonthZoom;
  max: MonthZoom;
  onZoom: (zoom: MonthZoom) => void;
}) {
  const colors = useThemeColors();
  const out = stepZoom(zoom, -1, max);
  const closer = stepZoom(zoom, 1, max);
  const button = (testID: string, label: string, target: MonthZoom, icon: ReactNode) => (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: target === zoom }}
      disabled={target === zoom}
      onPress={() => onZoom(target)}
      hitSlop={6}
      className={`h-8 w-9 items-center justify-center active:bg-muted ${
        target === zoom ? 'opacity-30' : ''
      }`}
    >
      {icon}
    </Pressable>
  );
  return (
    <View
      testID="month-zoom"
      accessibilityLabel={m.zoomLevel[zoom]}
      className="flex-row items-center overflow-hidden rounded-xl border border-border bg-card"
    >
      {button('month-zoom-out', m.zoomOut, out, <Minus size={16} color={colors.foreground} />)}
      <View className="h-8 justify-center border-x border-border px-1.5">
        <ZoomIn size={14} color={colors.mutedForeground} />
      </View>
      {button('month-zoom-in', m.zoomIn, closer, <Plus size={16} color={colors.foreground} />)}
    </View>
  );
}

/**
 * The seller's whole month in one view: every day with its tasks by type and how it went or is
 * going (app ADR 0028). Swipe or use the arrows to change month; pressing a day shows it in a
 * sheet (upright) or a side panel (lying down), from where its own screen opens. It opens lying
 * down unless the seller turned it upright last time.
 */
export default function MonthScreen() {
  const router = useAppRouter();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ month?: string }>();
  const [month, setMonth] = useState<MonthKey>(() => params.month ?? monthOf(todayKey(new Date())));
  const [direction, setDirection] = useState<1 | -1>(1);
  const [selected, setSelected] = useState<DateKey | null>(null);
  const { today, visits, rescheduled, summaries, isLoading } = useAgendaMonth(month);
  const savedZoom = useAppStore((state) => state.monthZoom);
  const landscape = useAppStore((state) => state.monthLandscape);
  const setLandscape = useAppStore((state) => state.setMonthLandscape);
  const canRotate = canRotateScreen();
  useScreenOrientation(canRotate && landscape);
  // The layout follows the screen as it is, not as asked: it may still be turning, or not turn.
  const { width, height } = useWindowDimensions();
  const lying = width > height;
  // Lying down there are no store names: the closest level is the counts and figures.
  const maxZoom = lying ? LANDSCAPE_MAX_ZOOM : MONTH_ZOOM_LEVELS[MONTH_ZOOM_LEVELS.length - 1];
  const zoom = capZoom(savedZoom, maxZoom);

  const rotate = () => {
    Haptics.selectionAsync().catch(() => {});
    setLandscape(!landscape);
  };
  const setZoom = useAppStore((state) => state.setMonthZoom);

  const changeZoom = useCallback(
    (next: MonthZoom) => {
      if (next === zoom) return;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      setZoom(next);
    },
    [zoom, setZoom],
  );

  // Each day's tasks as the day lists them: only needed to name the stores when zoomed in.
  const tasksByDay = useMemo(() => {
    const byDay = new Map<DateKey, VisitEntity[]>();
    if (zoom !== 'detail') return byDay;
    for (const visit of visits) {
      const day = toDateKey(visit.scheduledAt);
      byDay.set(day, [...(byDay.get(day) ?? []), visit]);
    }
    for (const [day, list] of byDay) {
      const { sections, done } = splitDayTasks(list, day);
      byDay.set(day, [...sections.flatMap((section) => section.visits), ...done]);
    }
    return byDay;
  }, [visits, zoom]);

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

  const newVisitButton = (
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
  );

  const rotateButton = canRotate ? (
    <Pressable
      testID="month-rotate"
      accessibilityRole="button"
      accessibilityLabel={landscape ? m.rotateUpright : m.rotateLying}
      onPress={rotate}
      hitSlop={8}
      className="h-10 w-10 items-center justify-center rounded-xl border border-border active:bg-muted"
    >
      <RotateCw size={18} color={colors.foreground} />
    </Pressable>
  ) : null;

  const arrow = (step: 1 | -1) => (
    <Pressable
      testID={step === 1 ? 'month-next' : 'month-previous'}
      accessibilityRole="button"
      accessibilityLabel={step === 1 ? es.agenda.nextMonth : es.agenda.previousMonth}
      onPress={() => move(step)}
      hitSlop={8}
      className="h-10 w-10 items-center justify-center rounded-xl active:bg-muted"
    >
      {step === 1 ? (
        <ChevronRight size={20} color={colors.foreground} />
      ) : (
        <ChevronLeft size={20} color={colors.foreground} />
      )}
    </Pressable>
  );

  const title = (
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
  );

  const monthTotals = (
    <View testID="month-totals" accessibilityLabel={m.totals} className="flex-row gap-1">
      {TASK_TYPE_ORDER.filter((type) => totals[type] > 0).map((type) => (
        <TaskTypeCount key={type} type={type} count={totals[type]} />
      ))}
    </View>
  );

  const grid = (
    <AgendaMonthGrid
      month={month}
      today={today}
      summaries={summaries}
      loading={isLoading}
      direction={direction}
      zoom={zoom}
      maxZoom={maxZoom}
      tasksByDay={tasksByDay}
      onSwipe={move}
      onZoom={changeZoom}
      onPressDay={(date) => {
        Haptics.selectionAsync().catch(() => {});
        setSelected(date);
      }}
      // Upright the sheet covers the month: only lying down is the day open beside it.
      selectedDate={lying ? selected : null}
    />
  );

  const dayProps = {
    today,
    visits,
    rescheduled,
    onOpenDay: openDay,
    onOpenVisit: openVisit,
    onClose: () => setSelected(null),
  };

  if (lying) {
    // Lying down: one short bar on top, and the day pressed beside the month (no room under it).
    return (
      <View
        className="flex-1 bg-background"
        style={{
          paddingTop: insets.top,
          paddingBottom: insets.bottom,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        }}
      >
        <View className="flex-row items-center gap-1 px-2 py-1">
          <Pressable
            testID="month-back"
            accessibilityRole="button"
            accessibilityLabel={es.common.back}
            onPress={() => router.back()}
            hitSlop={8}
            className="h-10 w-10 items-center justify-center rounded-xl active:bg-muted"
          >
            <ArrowLeft size={20} color={colors.foreground} />
          </Pressable>
          {arrow(-1)}
          {title}
          {arrow(1)}
          <View className="ml-2 flex-1">{monthTotals}</View>
          <ZoomControl zoom={zoom} max={maxZoom} onZoom={changeZoom} />
          {rotateButton}
          {newVisitButton}
        </View>
        <View className="flex-1 flex-row">
          <View className="flex-1 px-1.5 pb-1">{grid}</View>
          {selected ? (
            <AgendaDayPanel
              key={selected}
              date={selected}
              summary={summaries.get(selected)}
              {...dayProps}
            />
          ) : null}
        </View>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-background" style={{ paddingBottom: insets.bottom }}>
      <ScreenHeader
        title={m.title}
        onBack={() => router.back()}
        rightElement={
          <View className="flex-row gap-2">
            {rotateButton}
            {newVisitButton}
          </View>
        }
      />

      <View className="flex-row items-center justify-between px-3 pt-2">
        {arrow(-1)}
        <View className="items-center gap-1">
          {title}
          {monthTotals}
        </View>
        {arrow(1)}
      </View>

      <View className="flex-row items-center justify-between gap-2 px-4 py-2">
        <TaskTypeLegend />
        <ZoomControl zoom={zoom} max={maxZoom} onZoom={changeZoom} />
      </View>

      <View className="flex-1 px-1.5 pb-2">{grid}</View>

      <AgendaDaySheet
        date={selected}
        summary={selected ? summaries.get(selected) : undefined}
        {...dayProps}
      />
    </View>
  );
}
