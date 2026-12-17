import { Pressable, Text, View } from 'react-native';
import { FadeInView } from '@/presentation/components/ui/fade-in-view';
import { WEEKDAY_LABELS } from '@/presentation/components/ui/month-grid';
import { Skeleton } from '@/presentation/components/ui/skeleton';
import { es } from '@/shared/i18n/es';
import { formatDayLabel, weekdayOf, type DateKey } from '@/shared/utils/date';
import { dayTense, type DaySummary, type DayTense } from './day-summary';
import { TASK_TYPE_ORDER, TaskTypeCount } from './task-type-count';

const t = es.agenda.dayCard;

/** Width of a card: three and a bit fit on a phone, so it shows that there is more aside. */
export const DAY_CARD_WIDTH = 108;

export interface AgendaDayCardProps {
  date: DateKey;
  today: DateKey;
  summary: DaySummary | undefined;
  /** Its tasks are still being read. */
  loading?: boolean;
  /** The day whose summary the home shows under the calendar. */
  selected?: boolean;
  onPress: (date: DateKey) => void;
}

function ComplianceBar({ percent }: { percent: number }) {
  return (
    <View className="gap-1">
      <View className="h-1.5 overflow-hidden rounded-full bg-muted">
        <View
          className={`h-1.5 rounded-full ${percent >= 100 ? 'bg-success' : 'bg-primary'}`}
          style={{ width: `${percent}%` }}
        />
      </View>
      <Text className="text-xs font-semibold text-foreground">{t.compliance(percent)}</Text>
    </View>
  );
}

/** Past: how it ended (or only how many, until it is known). Today: progress. Later: what waits. */
function DayOutcome({ summary, tense }: { summary: DaySummary; tense: DayTense }) {
  if (tense === 'past') {
    if (!summary.results) {
      return <Text className="text-xs text-muted-foreground">{t.tasks(summary.total)}</Text>;
    }
    return (
      <View className="gap-0.5">
        <Text className="text-xs font-semibold text-success">
          ✓ {t.success(summary.results.success)}
        </Text>
        <Text className="text-xs font-semibold text-destructive">
          ✗ {t.failed(summary.results.failed)}
        </Text>
      </View>
    );
  }
  if (tense === 'today') {
    return summary.planned > 0 ? <ComplianceBar percent={summary.compliance} /> : null;
  }
  return <Text className="text-xs text-muted-foreground">{t.pending(summary.pending)}</Text>;
}

/** Everything the card shows, for a screen reader. */
function spokenLabel(date: DateKey, summary: DaySummary | undefined, tense: DayTense): string {
  const parts = [formatDayLabel(date)];
  if (!summary) return [...parts, t.noTasks].join(', ');
  for (const type of TASK_TYPE_ORDER) {
    if (summary.byType[type] > 0) parts.push(`${summary.byType[type]} ${t.names[type]}`);
  }
  if (tense === 'past' && summary.results) {
    parts.push(t.success(summary.results.success), t.failed(summary.results.failed));
  } else if (tense === 'today') parts.push(t.compliance(summary.compliance));
  else if (tense === 'future') parts.push(t.pending(summary.pending));
  return parts.join(', ');
}

/** One day of the home calendar, like a seller's card in the CRM agenda. Opens the day. */
export function AgendaDayCard({
  date,
  today,
  summary,
  loading = false,
  selected = false,
  onPress,
}: AgendaDayCardProps) {
  const tense = dayTense(date, today);
  const isToday = tense === 'today';

  return (
    <Pressable
      testID={`agenda-day-${date}`}
      accessibilityRole="button"
      accessibilityLabel={spokenLabel(date, summary, tense)}
      accessibilityState={{ selected }}
      onPress={() => onPress(date)}
      style={{ width: DAY_CARD_WIDTH }}
      className={`min-h-[172px] rounded-2xl border p-3 active:opacity-70 ${
        selected
          ? 'border-2 border-primary bg-primary/5'
          : isToday
            ? 'border-primary/40 bg-card'
            : 'border-border bg-card'
      }`}
    >
      <Text
        className={`text-xs font-bold uppercase ${isToday ? 'text-primary' : 'text-muted-foreground'}`}
        numberOfLines={1}
      >
        {isToday ? t.today : WEEKDAY_LABELS[(weekdayOf(date) + 6) % 7]}
      </Text>
      <Text className={`text-2xl font-bold ${isToday ? 'text-primary' : 'text-foreground'}`}>
        {Number(date.slice(8, 10))}
      </Text>

      {loading ? (
        <View className="mt-2 flex-1 justify-between">
          <Skeleton className="h-5 w-12 rounded-full" />
          <Skeleton className="h-3 w-16 rounded-md" />
        </View>
      ) : summary ? (
        <FadeInView className="flex-1">
          <View className="mb-2 mt-1 flex-row flex-wrap gap-1">
            {TASK_TYPE_ORDER.filter((type) => summary.byType[type] > 0).map((type) => (
              <TaskTypeCount key={type} type={type} count={summary.byType[type]} />
            ))}
          </View>
          <View className="mt-auto">
            <DayOutcome summary={summary} tense={tense} />
          </View>
        </FadeInView>
      ) : (
        <Text className="mt-auto text-xs text-muted-foreground">{t.noTasks}</Text>
      )}
    </Pressable>
  );
}
