import { Text, View } from 'react-native';
import { es } from '@/shared/i18n/es';
import type { DaySummary, DayTense } from './day-summary';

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

/** Past: how it went. Today: how it is going. Later: what waits. Shared by the home and the month. */
export function DayFigures({ summary, tense }: { summary: DaySummary; tense: DayTense }) {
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
