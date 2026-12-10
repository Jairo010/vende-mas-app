import { Pressable, Text, View } from 'react-native';
import { es } from '@/shared/i18n/es';
import { formatDayLabel, type DateKey } from '@/shared/utils/date';
import { dayTense, type DaySummary, type DayTense } from './day-summary';
import { TASK_TYPE_ORDER } from './task-type-count';

const t = es.agenda.dayCard;
const m = es.agenda.month;

/** Written out in full so Tailwind sees them. */
const TYPE_TEXT = {
  ORDER: 'text-visit-order',
  COLLECTION: 'text-visit-collection',
  OPPORTUNITY: 'text-visit-opportunity',
} as const;

/** How a past day went, at a glance: mostly done well or mostly not. */
function toneOf(summary: DaySummary | undefined, tense: DayTense): string {
  if (tense !== 'past' || !summary?.results || summary.planned === 0) return 'bg-card';
  return summary.results.success >= summary.results.failed ? 'bg-success/10' : 'bg-destructive/10';
}

/** Past: success and failure. Today: compliance. Later: what waits. */
function Outcome({ summary, tense }: { summary: DaySummary; tense: DayTense }) {
  if (tense === 'past') {
    if (!summary.results) return null;
    return (
      <View>
        <Text className="text-[10px] font-bold text-success" numberOfLines={1}>
          ✓{summary.results.success}%
        </Text>
        <Text className="text-[10px] font-bold text-destructive" numberOfLines={1}>
          ✗{summary.results.failed}%
        </Text>
      </View>
    );
  }
  if (tense === 'today') {
    if (summary.planned === 0) return null;
    return (
      <View className="gap-0.5">
        <View className="h-1 overflow-hidden rounded-full bg-muted">
          <View
            className={`h-1 rounded-full ${summary.compliance >= 100 ? 'bg-success' : 'bg-primary'}`}
            style={{ width: `${summary.compliance}%` }}
          />
        </View>
        <Text className="text-[10px] font-bold text-primary" numberOfLines={1}>
          {summary.compliance}%
        </Text>
      </View>
    );
  }
  if (summary.pending === 0) return null;
  return (
    <Text className="text-[10px] text-muted-foreground" numberOfLines={1}>
      {m.pendingShort(summary.pending)}
    </Text>
  );
}

/** Everything the cell shows, for a screen reader. */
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

export interface AgendaMonthCellProps {
  date: DateKey;
  today: DateKey;
  /** A day of the weeks around the month: shown faded. */
  outside: boolean;
  summary: DaySummary | undefined;
  onPress: (date: DateKey) => void;
}

/**
 * One day of the month view: its number, the tasks by type (2V 3C 1P) and how it went or is
 * going, with the same figures as the home cards. A past day is tinted by how it went.
 */
export function AgendaMonthCell({ date, today, outside, summary, onPress }: AgendaMonthCellProps) {
  const tense = dayTense(date, today);
  const isToday = tense === 'today';
  const types = summary ? TASK_TYPE_ORDER.filter((type) => summary.byType[type] > 0) : [];

  return (
    <Pressable
      testID={`agenda-month-cell-${date}`}
      accessibilityRole="button"
      accessibilityLabel={spokenLabel(date, summary, tense)}
      onPress={() => onPress(date)}
      className={`m-0.5 flex-1 overflow-hidden rounded-xl border p-1 active:opacity-70 ${
        isToday ? 'border-2 border-primary' : 'border-border'
      } ${toneOf(summary, tense)} ${outside ? 'opacity-40' : ''}`}
    >
      <View
        className={`h-6 w-6 items-center justify-center rounded-full ${isToday ? 'bg-primary' : ''}`}
      >
        <Text
          className={`text-xs font-bold ${isToday ? 'text-primary-foreground' : 'text-foreground'}`}
        >
          {Number(date.slice(8, 10))}
        </Text>
      </View>

      <View className="mt-0.5 flex-row flex-wrap gap-x-1">
        {types.map((type) => (
          <Text key={type} className={`text-[11px] font-bold ${TYPE_TEXT[type]}`}>
            {summary!.byType[type]}
            {t.letters[type]}
          </Text>
        ))}
      </View>

      {summary ? (
        <View className="mt-auto">
          <Outcome summary={summary} tense={tense} />
        </View>
      ) : null}
    </Pressable>
  );
}
