import { Text, View } from 'react-native';
import { CalendarDays, ClipboardList } from 'lucide-react-native';
import { Button } from '@/presentation/components/ui/button';
import { es } from '@/shared/i18n/es';
import { formatDayLabel, type DateKey } from '@/shared/utils/date';
import { useThemeColors } from '@/theme';
import { DayFigures } from './day-figures';
import { dayTense, type DaySummary } from './day-summary';
import { TASK_TYPE_ORDER, TaskTypeCount } from './task-type-count';

const p = es.agenda.dayPanel;

export interface AgendaDayOverviewProps {
  /** A day other than today: today has its own progress card. */
  date: DateKey;
  today: DateKey;
  summary: DaySummary | undefined;
  onOpenDay: (date: DateKey) => void;
}

/**
 * Under the home calendar, the day pressed: a past day's results ("Ver resumen") or what waits
 * on a later day ("Ver tareas"). Today keeps its progress card and button.
 */
export function AgendaDayOverview({ date, today, summary, onOpenDay }: AgendaDayOverviewProps) {
  const colors = useThemeColors();
  const tense = dayTense(date, today);
  const past = tense === 'past';
  const Icon = past ? ClipboardList : CalendarDays;

  return (
    <View className="gap-3">
      <View
        testID="agenda-day-overview"
        className="gap-3 rounded-2xl border border-border bg-card p-4"
      >
        <View>
          <Text className="text-xs font-medium text-muted-foreground">
            {past ? p.pastTitle : p.futureTitle}
          </Text>
          <Text className="text-xl font-bold text-foreground">{formatDayLabel(date)}</Text>
        </View>
        {summary ? (
          <>
            <View className="flex-row flex-wrap gap-1.5">
              {TASK_TYPE_ORDER.filter((type) => summary.byType[type] > 0).map((type) => (
                <TaskTypeCount key={type} type={type} count={summary.byType[type]} />
              ))}
            </View>
            <DayFigures summary={summary} tense={tense} />
          </>
        ) : (
          <Text className="text-sm text-muted-foreground">{es.agenda.dayCard.noTasks}</Text>
        )}
      </View>
      {summary ? (
        <Button
          testID="agenda-open-day"
          size="lg"
          leftIcon={<Icon size={18} color={colors.primaryForeground} />}
          onPress={() => onOpenDay(date)}
        >
          {past ? p.viewSummary : p.viewTasks(summary.total)}
        </Button>
      ) : null}
    </View>
  );
}
