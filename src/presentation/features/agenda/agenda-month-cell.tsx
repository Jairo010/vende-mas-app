import { Pressable, Text, View } from 'react-native';
import type { VisitEntity } from '@/core/entities/visit.entity';
import { Skeleton } from '@/presentation/components/ui/skeleton';
import { es } from '@/shared/i18n/es';
import { formatDayLabel, type DateKey } from '@/shared/utils/date';
import { dayTense, type DaySummary, type DayTense } from './day-summary';
import type { MonthZoom } from './month-zoom';
import { TASK_TYPE_ORDER } from './task-type-count';

const t = es.agenda.dayCard;
const m = es.agenda.month;

/** Written out in full so Tailwind sees them. */
const TYPE_TEXT = {
  ORDER: 'text-visit-order',
  COLLECTION: 'text-visit-collection',
  OPPORTUNITY: 'text-visit-opportunity',
} as const;
const TYPE_BG = {
  ORDER: 'bg-visit-order',
  COLLECTION: 'bg-visit-collection',
  OPPORTUNITY: 'bg-visit-opportunity',
} as const;

/** Stores listed in a cell when zoomed all the way in; the rest are counted. */
const DETAIL_STORES = 3;

/** The day's stores, pending ones first, done ones struck through. */
function Stores({ tasks }: { tasks: readonly VisitEntity[] }) {
  const shown = tasks.slice(0, DETAIL_STORES);
  const rest = tasks.length - shown.length;
  return (
    <View className="mt-1 gap-0.5">
      {shown.map((visit) => {
        const closed = visit.isClosed();
        return (
          <View key={visit.id} className="flex-row items-center gap-1">
            <View className={`h-2.5 w-0.5 rounded-full ${TYPE_BG[visit.type]}`} />
            <Text
              numberOfLines={1}
              className={`flex-1 text-[9px] ${
                closed ? 'text-muted-foreground line-through' : 'text-foreground'
              }`}
            >
              {visit.customer?.tradeName ?? '—'}
            </Text>
          </View>
        );
      })}
      {rest > 0 ? (
        <Text className="text-[9px] font-semibold text-muted-foreground">{m.moreStores(rest)}</Text>
      ) : null}
    </View>
  );
}

/** Far away: one dot per kind of task the day has. */
function Dots({ summary }: { summary: DaySummary }) {
  return (
    <View className="mt-1 flex-row flex-wrap gap-0.5 self-start">
      {TASK_TYPE_ORDER.filter((type) => summary.byType[type] > 0).map((type) => (
        <View key={type} className={`h-1.5 w-1.5 rounded-full ${TYPE_BG[type]}`} />
      ))}
    </View>
  );
}

/** How a past day went, at a glance: mostly done well or mostly not. */
function toneOf(summary: DaySummary | undefined, tense: DayTense): string {
  if (tense !== 'past' || !summary?.results || summary.planned === 0) return 'bg-card';
  return summary.results.success >= summary.results.failed ? 'bg-success/10' : 'bg-destructive/10';
}

/** Past: success and failure. Today: compliance. Later: what waits. */
function Outcome({
  summary,
  tense,
  wide,
  narrow,
}: {
  summary: DaySummary;
  tense: DayTense;
  wide: boolean;
  narrow: boolean;
}) {
  if (tense === 'past') {
    if (!summary.results) return null;
    if (wide) {
      // One line; a narrow cell drops the "%" (the day's sheet or panel shows it in full).
      const unit = narrow ? '' : '%';
      return (
        <View className="flex-row gap-x-1">
          <Text className="text-[10px] font-bold text-success" numberOfLines={1}>
            ✓{summary.results.success}
            {unit}
          </Text>
          <Text className="text-[10px] font-bold text-destructive" numberOfLines={1}>
            ✗{summary.results.failed}
            {unit}
          </Text>
        </View>
      );
    }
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
  /** Its tasks are still being read. */
  loading?: boolean;
  /** How much the cell tells; `normal` when left out. */
  zoom?: MonthZoom;
  /** The day's tasks in the order they are listed; only used when zoomed in. */
  tasks?: readonly VisitEntity[];
  /** Wider than tall (lying down): the day and its counts share a line. */
  wide?: boolean;
  /** The day shown in the panel beside the month. */
  selected?: boolean;
  /** Too narrow for both figures with their "%" on one line. */
  narrow?: boolean;
  onPress: (date: DateKey) => void;
}

/**
 * One day of the month view: its number, the tasks by type (2V 3C 1P) and how it went or is
 * going, with the same figures as the home cards. A past day is tinted by how it went.
 */
export function AgendaMonthCell({
  date,
  today,
  outside,
  summary,
  loading = false,
  zoom = 'normal',
  tasks = [],
  wide = false,
  selected = false,
  narrow = false,
  onPress,
}: AgendaMonthCellProps) {
  const tense = dayTense(date, today);
  const isToday = tense === 'today';
  const types = summary ? TASK_TYPE_ORDER.filter((type) => summary.byType[type] > 0) : [];

  return (
    <Pressable
      testID={`agenda-month-cell-${date}`}
      accessibilityRole="button"
      accessibilityLabel={spokenLabel(date, summary, tense)}
      accessibilityState={{ selected }}
      onPress={() => onPress(date)}
      className={`m-0.5 flex-1 overflow-hidden rounded-xl border p-1 active:opacity-70 ${
        isToday
          ? 'border-2 border-primary'
          : selected
            ? 'border-2 border-foreground'
            : 'border-border'
      } ${toneOf(summary, tense)} ${outside ? 'opacity-40' : ''}`}
    >
      <View className={wide ? 'flex-row flex-wrap items-center gap-x-1' : ''}>
        <View
          className={`${wide ? 'h-5 w-5' : 'h-6 w-6'} items-center justify-center rounded-full ${
            isToday ? 'bg-primary' : ''
          }`}
        >
          <Text
            className={`text-xs font-bold ${isToday ? 'text-primary-foreground' : 'text-foreground'}`}
          >
            {Number(date.slice(8, 10))}
          </Text>
        </View>

        {summary && zoom === 'glance' ? <Dots summary={summary} /> : null}

        {zoom !== 'glance' ? (
          wide ? (
            // Side by side with the day, wrapping as the cell allows.
            types.map((type) => (
              <Text key={type} className={`text-[11px] font-bold ${TYPE_TEXT[type]}`}>
                {summary!.byType[type]}
                {t.letters[type]}
              </Text>
            ))
          ) : (
            <View className="mt-0.5 flex-row flex-wrap gap-x-1">
              {types.map((type) => (
                <Text key={type} className={`text-[11px] font-bold ${TYPE_TEXT[type]}`}>
                  {summary!.byType[type]}
                  {t.letters[type]}
                </Text>
              ))}
            </View>
          )
        ) : null}
      </View>

      {loading ? <Skeleton className="mt-1 h-2.5 w-3/4 rounded-md" /> : null}

      {zoom === 'detail' && tasks.length > 0 ? <Stores tasks={tasks} /> : null}

      {summary && zoom !== 'glance' ? (
        <View className="mt-auto pt-0.5">
          <Outcome
            summary={summary}
            tense={tense}
            wide={wide || zoom === 'detail'}
            narrow={narrow}
          />
        </View>
      ) : null}
    </Pressable>
  );
}
