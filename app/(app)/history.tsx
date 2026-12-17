import { useMemo } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { ChevronLeft, ChevronRight, ListChecks } from 'lucide-react-native';
import { useAuthSession } from '@/application/hooks/auth/use-auth-session';
import { useVisits } from '@/application/hooks/visits/use-visits';
import type { VisitEntity } from '@/core/entities/visit.entity';
import { ScreenHeader } from '@/presentation/components/common/screen-header';
import { BottomEdge, useBottomScrollPadding } from '@/presentation/components/ui/bottom-edge';
import { EmptyState } from '@/presentation/components/ui/empty-state';
import { FadeInView } from '@/presentation/components/ui/fade-in-view';
import { TaskCardsSkeleton } from '@/presentation/components/ui/skeletons';
import { splitDayTasks } from '@/presentation/features/agenda/day-tasks';
import { VisitCard } from '@/presentation/features/visits/visit-card';
import { es } from '@/shared/i18n/es';
import { addDays, dayRange, formatDayLabel, toDateKey, todayKey } from '@/shared/utils/date';
import { useThemeColors } from '@/theme';
import { useAppRouter } from '@/shared/hooks/use-app-router';

const t = es.agenda.done;

/**
 * The tasks the user finished (completed or cancelled), one day at a time: where a done task is
 * looked at, with when it really started and ended. Each one opens read only.
 */
export default function HistoryScreen() {
  const params = useLocalSearchParams<{ date?: string }>();
  const router = useAppRouter();
  const colors = useThemeColors();
  const bottomPadding = useBottomScrollPadding();
  const today = todayKey();
  const date = params.date ?? today;
  const { user } = useAuthSession();

  const filter = useMemo(() => dayRange(date), [date]);
  const { visits, isLoading } = useVisits(filter);
  const { done } = useMemo(
    () =>
      splitDayTasks(
        visits.filter(
          (visit) => visit.isAssignedTo(user?.id) && toDateKey(visit.scheduledAt) === date,
        ),
        date,
      ),
    [visits, date, user?.id],
  );

  // Moving the day keeps one screen in the history, so "back" returns where it came from.
  const goTo = (day: string) => router.setParams({ date: day });
  const openVisit = (visit: VisitEntity) =>
    router.push({ pathname: '/(app)/visit/[id]', params: { id: visit.id } });

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader title={t.title} subtitle={formatDayLabel(date)} onBack={() => router.back()} />

      <View className="flex-row items-center justify-between border-b border-border bg-card px-4 py-2">
        <Pressable
          testID="history-previous-day"
          accessibilityRole="button"
          accessibilityLabel={t.previousDay}
          onPress={() => goTo(addDays(date, -1))}
          hitSlop={8}
          className="h-10 w-10 items-center justify-center rounded-xl active:bg-muted"
        >
          <ChevronLeft size={20} color={colors.foreground} />
        </Pressable>
        <Text className="text-base font-bold text-foreground">
          {date === today ? es.agenda.dayCard.today : formatDayLabel(date)}
        </Text>
        <Pressable
          testID="history-next-day"
          accessibilityRole="button"
          accessibilityLabel={t.nextDay}
          accessibilityState={{ disabled: date >= today }}
          disabled={date >= today}
          onPress={() => goTo(addDays(date, 1))}
          hitSlop={8}
          className={`h-10 w-10 items-center justify-center rounded-xl active:bg-muted ${
            date >= today ? 'opacity-30' : ''
          }`}
        >
          <ChevronRight size={20} color={colors.foreground} />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 12, flexGrow: 1, paddingBottom: bottomPadding }}
      >
        {isLoading ? (
          <TaskCardsSkeleton cards={3} />
        ) : done.length === 0 ? (
          <EmptyState
            icon={<ListChecks size={32} color={colors.mutedForeground} />}
            title={t.empty}
          />
        ) : (
          <FadeInView className="gap-3">
            {done.map((visit) => (
              <VisitCard key={visit.id} visit={visit} onPress={openVisit} />
            ))}
          </FadeInView>
        )}
      </ScrollView>
      <BottomEdge />
    </View>
  );
}
