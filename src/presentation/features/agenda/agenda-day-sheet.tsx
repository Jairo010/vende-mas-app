import { useMemo } from 'react';
import { Text, View } from 'react-native';
import { CalendarDays, ClipboardList, ListChecks } from 'lucide-react-native';
import type { RescheduledVisit, VisitEntity } from '@/core/entities/visit.entity';
import { BottomSheet } from '@/presentation/components/ui/bottom-sheet';
import { Button } from '@/presentation/components/ui/button';
import { es } from '@/shared/i18n/es';
import { formatDayLabel, toDateKey, type DateKey } from '@/shared/utils/date';
import { useThemeColors } from '@/theme';
import { dayTense, type DaySummary } from './day-summary';
import { DayFigures } from './day-figures';
import { DayTaskCard } from './day-task-card';
import { splitDayTasks, splitLeft } from './day-tasks';
import { TASK_TYPE_ORDER, TaskTypeCount } from './task-type-count';

const t = es.agenda.dayCard;
const s = es.agenda.month.sheet;
const p = es.agenda.dayPanel;

export interface AgendaDayDetailsProps {
  date: DateKey;
  today: DateKey;
  summary: DaySummary | undefined;
  /** The month's own tasks: only the ones of `date` are listed. */
  visits: readonly VisitEntity[];
  /** The month's tasks moved to another day or seller: only the ones that left `date`. */
  rescheduled?: readonly RescheduledVisit[];
  onOpenDay: (date: DateKey) => void;
  onOpenVisit: (visit: VisitEntity) => void;
}

/**
 * What a day of the month view holds: a past day's results and what was done, today's progress,
 * or the tasks waiting on a later day, and the way to the day's own screen. Shown in a sheet
 * upright and in a side panel lying down.
 */
export function AgendaDayDetails({
  date,
  today,
  summary,
  visits,
  rescheduled = [],
  onOpenDay,
  onOpenVisit,
}: AgendaDayDetailsProps) {
  const colors = useThemeColors();
  const tense = dayTense(date, today);
  const tasks = useMemo(() => {
    const split = splitDayTasks(
      visits.filter((visit) => toDateKey(visit.scheduledAt) === date),
      date,
    );
    return { pending: split.sections.flatMap((section) => section.visits), done: split.done };
  }, [date, visits]);
  const moved = rescheduled.filter(({ fromDay }) => fromDay === date);
  const listed = tasks.pending.length + tasks.done.length;
  const Icon = tense === 'today' ? ListChecks : tense === 'past' ? ClipboardList : CalendarDays;
  const label =
    tense === 'today'
      ? s.openToday
      : tense === 'past'
        ? p.viewSummary
        : p.viewTasks(summary?.total ?? listed);

  return (
    <View className="gap-4">
      {summary ? (
        <View className="gap-3">
          <View className="flex-row flex-wrap gap-1.5">
            {TASK_TYPE_ORDER.filter((type) => summary.byType[type] > 0).map((type) => (
              <TaskTypeCount key={type} type={type} count={summary.byType[type]} />
            ))}
          </View>
          <DayFigures summary={summary} tense={tense} />
        </View>
      ) : (
        <Text className="text-sm text-muted-foreground">{t.noTasks}</Text>
      )}

      {summary || listed > 0 || moved.length > 0 ? (
        <Button
          testID="agenda-day-sheet-open"
          leftIcon={<Icon size={18} color={colors.primaryForeground} />}
          onPress={() => onOpenDay(date)}
        >
          {label}
        </Button>
      ) : null}

      {listed > 0 ? (
        <View className="gap-2">
          <Text className="text-xs font-semibold uppercase text-muted-foreground">
            {s.tasksTitle(listed)}
          </Text>
          {tasks.pending.map((visit) => (
            <DayTaskCard key={visit.id} visit={visit} onPress={onOpenVisit} />
          ))}
          {tasks.done.map((visit) => (
            <DayTaskCard key={visit.id} visit={visit} />
          ))}
        </View>
      ) : summary ? (
        <Text className="text-xs text-muted-foreground">{s.notOnPhone}</Text>
      ) : null}

      {splitLeft(moved).map((section) => (
        <View key={section.title} className="gap-2">
          <Text className="text-xs font-semibold uppercase text-muted-foreground">
            {section.title} ({section.visits.length})
          </Text>
          {section.visits.map((visit) => (
            <DayTaskCard key={visit.id} visit={visit} rescheduled />
          ))}
        </View>
      ))}
    </View>
  );
}

export interface AgendaDaySheetProps extends Omit<AgendaDayDetailsProps, 'date'> {
  /** The day pressed; null closes the sheet. */
  date: DateKey | null;
  onClose: () => void;
}

/** The day pressed in the month view, over the month (upright). */
export function AgendaDaySheet({ date, today, onClose, ...rest }: AgendaDaySheetProps) {
  return (
    <BottomSheet
      open={date !== null}
      onClose={onClose}
      title={date ? formatDayLabel(date) : undefined}
      description={s.tense[date ? dayTense(date, today) : 'future']}
      snapPoints={['60%', '92%']}
      scrollable
      testID="agenda-day-sheet"
    >
      {date ? <AgendaDayDetails date={date} today={today} {...rest} /> : null}
    </BottomSheet>
  );
}
