import { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ListChecks, Plus } from 'lucide-react-native';
import { useAuthSession } from '@/application/hooks/auth/use-auth-session';
import { useSyncNow } from '@/application/hooks/sync/use-sync-now';
import { useVisitInProgress } from '@/application/hooks/visits/use-visit-in-progress';
import { useVisitResults } from '@/application/hooks/visits/use-visit-results';
import { useVisits } from '@/application/hooks/visits/use-visits';
import { ScreenHeader } from '@/presentation/components/common/screen-header';
import { OfflineBanner } from '@/presentation/components/feedback/offline-banner';
import { SyncStatusPill } from '@/presentation/components/feedback/sync-status-pill';
import { Button } from '@/presentation/components/ui/button';
import { FloatingActionButton } from '@/presentation/components/ui/floating-action-button';
import { Skeleton } from '@/presentation/components/ui/skeleton';
import { AgendaCalendar } from '@/presentation/features/agenda/agenda-calendar';
import {
  buildCalendarMarks,
  countStatuses,
  visibleMonthRange,
} from '@/presentation/features/agenda/agenda-marks';
import { AgendaSummary } from '@/presentation/features/agenda/agenda-summary';
import { summarizeDays } from '@/presentation/features/agenda/day-summary';
import { VisitInProgressBanner } from '@/presentation/features/visits/visit-in-progress-banner';
import { useNow } from '@/shared/hooks/use-now';
import { es } from '@/shared/i18n/es';
import {
  addDays,
  dayRange,
  formatDayLabel,
  monthOf,
  toDateKey,
  todayKey,
  toLocalTime,
  type DateKey,
  type MonthKey,
} from '@/shared/utils/date';
import { useThemeColors } from '@/theme';

function greeting(now: Date): string {
  const hour = Number(toLocalTime(now).slice(0, 2));
  if (hour < 12) return es.agenda.greetingMorning;
  if (hour < 19) return es.agenda.greetingAfternoon;
  return es.agenda.greetingEvening;
}

/** The part of a range already gone, whose results the server can tell. */
function pastWindow(range: { from: DateKey; to: DateKey }, today: DateKey) {
  const yesterday = addDays(today, -1);
  if (range.from > yesterday) return null;
  const last = range.to < yesterday ? range.to : yesterday;
  return { from: dayRange(range.from).from, to: dayRange(last).to };
}

/**
 * Home: the user's own agenda as a calendar of days with their tasks by type and how each day
 * went, like the CRM agenda. Pressing a day opens its tasks. Figures come from the device
 * database (works offline); the results of past days, from the server.
 */
export default function AgendaScreen() {
  const router = useRouter();
  const colors = useThemeColors();
  const now = useNow(60_000);
  const today = todayKey(now);
  const { user } = useAuthSession();
  const [month, setMonth] = useState<MonthKey>(monthOf(today));

  const range = useMemo(() => visibleMonthRange(`${month}-01`), [month]);
  const filter = useMemo(
    () => ({ from: dayRange(range.from).from, to: dayRange(range.to).to }),
    [range],
  );
  const todayFilter = useMemo(() => dayRange(today), [today]);
  const { visits: monthVisits } = useVisits(filter);
  // Apart from the month on screen: today's card does not follow the calendar.
  const { visits: todayVisits, isLoading } = useVisits(todayFilter);
  const { results, refetch: refetchResults } = useVisitResults(
    useMemo(() => pastWindow(range, today), [range, today]),
  );
  const { visit: inProgress } = useVisitInProgress();
  const { syncNow, isSyncing } = useSyncNow();

  const visits = useMemo(
    () => monthVisits.filter((visit) => visit.isAssignedTo(user?.id)),
    [monthVisits, user?.id],
  );
  const marks = useMemo(() => buildCalendarMarks(visits, colors), [visits, colors]);
  const summaries = useMemo(() => summarizeDays(visits, results, today), [visits, results, today]);
  const ownToday = useMemo(
    () =>
      todayVisits.filter(
        (visit) => visit.isAssignedTo(user?.id) && toDateKey(visit.scheduledAt) === today,
      ),
    [todayVisits, today, user?.id],
  );

  const firstName = user?.name.split(' ')[0] ?? '';

  const openDay = (date: DateKey) =>
    router.push({ pathname: '/(app)/day/[date]', params: { date } });

  const refresh = () => {
    void refetchResults();
    void syncNow();
  };

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader
        showLogo
        title={`${greeting(now)}${firstName ? `, ${firstName}` : ''}`}
        subtitle={formatDayLabel(today)}
        rightElement={<SyncStatusPill onPress={() => router.push('/(app)/sync')} />}
      />
      <OfflineBanner />
      {inProgress ? (
        <VisitInProgressBanner
          visit={inProgress}
          onPress={(visit) =>
            router.push({ pathname: '/(app)/visit/[id]', params: { id: visit.id } })
          }
        />
      ) : null}

      <ScrollView
        contentContainerStyle={{ paddingBottom: 96 }}
        refreshControl={
          <RefreshControl
            refreshing={isSyncing}
            onRefresh={refresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
            progressBackgroundColor={colors.card}
          />
        }
      >
        <AgendaCalendar
          month={month}
          today={today}
          summaries={summaries}
          marks={marks}
          onMonthChange={setMonth}
          onOpenDay={openDay}
        />

        <View className="gap-3 px-4 pt-2">
          {isLoading ? (
            <Skeleton className="h-28" />
          ) : (
            <AgendaSummary summary={countStatuses(ownToday)} />
          )}
          <Button
            testID="agenda-view-today"
            size="lg"
            leftIcon={<ListChecks size={18} color={colors.primaryForeground} />}
            onPress={() => openDay(today)}
          >
            {es.agenda.viewTodayTasks(ownToday.length)}
          </Button>
        </View>
      </ScrollView>

      <FloatingActionButton
        testID="agenda-new-visit"
        label={es.agenda.newVisit}
        icon={<Plus size={22} color={colors.primaryForeground} />}
        onPress={() => router.push({ pathname: '/(app)/visit/new', params: { date: today } })}
      />
    </View>
  );
}
