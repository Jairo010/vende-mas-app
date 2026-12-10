import { useMemo } from 'react';
import { Text, View } from 'react-native';
import { CalendarDays, ListChecks } from 'lucide-react-native';
import type { VisitEntity } from '@/core/entities/visit.entity';
import { BottomSheet } from '@/presentation/components/ui/bottom-sheet';
import { Button } from '@/presentation/components/ui/button';
import { es } from '@/shared/i18n/es';
import { formatDayLabel, toDateKey, type DateKey } from '@/shared/utils/date';
import { useThemeColors } from '@/theme';
import { dayTense, type DaySummary, type DayTense } from './day-summary';
import { DayTaskCard } from './day-task-card';
import { splitDayTasks } from './day-tasks';
import { TASK_TYPE_ORDER, TaskTypeCount } from './task-type-count';

const t = es.agenda.dayCard;
const s = es.agenda.month.sheet;

function Figure({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <View className="flex-1 rounded-xl bg-muted/60 px-3 py-2">
      <Text className={`text-lg font-bold ${tone}`}>{value}</Text>
      <Text className="text-xs text-muted-foreground">{label}</Text>
    </View>
  );
}

/** Past: how it went. Today: how it is going. Later: what waits. */
function DayFigures({ summary, tense }: { summary: DaySummary; tense: DayTense }) {
  if (tense === 'past') {
    if (!summary.results)
      return <Text className="text-sm text-muted-foreground">{s.noResults}</Text>;
    return (
      <View className="flex-row gap-2">
        <Figure label={s.success} value={`${summary.results.success}%`} tone="text-success" />
        <Figure label={s.failed} value={`${summary.results.failed}%`} tone="text-destructive" />
      </View>
    );
  }
  if (tense === 'today') {
    return (
      <View className="gap-1.5">
        <View className="h-2 overflow-hidden rounded-full bg-muted">
          <View
            className={`h-2 rounded-full ${summary.compliance >= 100 ? 'bg-success' : 'bg-primary'}`}
            style={{ width: `${summary.compliance}%` }}
          />
        </View>
        <Text className="text-sm font-semibold text-foreground">
          {s.progress(summary.completed, summary.planned, summary.compliance)}
        </Text>
      </View>
    );
  }
  return <Text className="text-sm text-muted-foreground">{t.pending(summary.pending)}</Text>;
}

export interface AgendaDaySheetProps {
  /** The day pressed; null closes the sheet. */
  date: DateKey | null;
  today: DateKey;
  summary: DaySummary | undefined;
  /** The month's own tasks: the sheet lists the ones of its day. */
  visits: readonly VisitEntity[];
  onClose: () => void;
  onOpenDay: (date: DateKey) => void;
  onOpenVisit: (visit: VisitEntity) => void;
}

/**
 * What a day of the month view holds, over the month: a past day's results and what was done,
 * today's progress, or the tasks waiting on a later day. It leads to the day's own screen.
 */
export function AgendaDaySheet({
  date,
  today,
  summary,
  visits,
  onClose,
  onOpenDay,
  onOpenVisit,
}: AgendaDaySheetProps) {
  const colors = useThemeColors();
  const tense = date ? dayTense(date, today) : 'future';
  const tasks = useMemo(() => {
    if (!date) return { pending: [], done: [] };
    const split = splitDayTasks(
      visits.filter((visit) => toDateKey(visit.scheduledAt) === date),
      date,
    );
    return { pending: split.sections.flatMap((section) => section.visits), done: split.done };
  }, [date, visits]);
  const listed = tasks.pending.length + tasks.done.length;

  return (
    <BottomSheet
      open={date !== null}
      onClose={onClose}
      title={date ? formatDayLabel(date) : undefined}
      description={s.tense[tense]}
      snapPoints={['60%', '92%']}
      scrollable
      testID="agenda-day-sheet"
    >
      {date ? (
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

          <Button
            testID="agenda-day-sheet-open"
            leftIcon={
              tense === 'today' ? (
                <ListChecks size={18} color={colors.primaryForeground} />
              ) : (
                <CalendarDays size={18} color={colors.primaryForeground} />
              )
            }
            onPress={() => onOpenDay(date)}
          >
            {tense === 'today' ? s.openToday : s.openDay}
          </Button>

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
        </View>
      ) : null}
    </BottomSheet>
  );
}
