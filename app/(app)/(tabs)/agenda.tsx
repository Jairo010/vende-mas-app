import { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { ListChecks, Plus } from 'lucide-react-native';
import { useAuthSession } from '@/application/hooks/auth/use-auth-session';
import { useFirstLoad } from '@/application/hooks/sync/use-first-load';
import { useSyncNow } from '@/application/hooks/sync/use-sync-now';
import { useVisitInProgress } from '@/application/hooks/visits/use-visit-in-progress';
import { useVisits } from '@/application/hooks/visits/use-visits';
import { ScreenHeader } from '@/presentation/components/common/screen-header';
import { OfflineBanner } from '@/presentation/components/feedback/offline-banner';
import { SyncStatusPill } from '@/presentation/components/feedback/sync-status-pill';
import { Button } from '@/presentation/components/ui/button';
import { FloatingActionButton } from '@/presentation/components/ui/floating-action-button';
import { FadeInView } from '@/presentation/components/ui/fade-in-view';
import { SummarySkeleton } from '@/presentation/components/ui/skeletons';
import { AgendaCalendar } from '@/presentation/features/agenda/agenda-calendar';
import { countStatuses } from '@/presentation/features/agenda/agenda-marks';
import { AgendaDayOverview } from '@/presentation/features/agenda/agenda-day-overview';
import { AgendaSummary } from '@/presentation/features/agenda/agenda-summary';
import { useAgendaMonth } from '@/presentation/features/agenda/use-agenda-month';
import { VisitInProgressBanner } from '@/presentation/features/visits/visit-in-progress-banner';
import { useNow } from '@/shared/hooks/use-now';
import { es } from '@/shared/i18n/es';
import {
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
import { useAppRouter } from '@/shared/hooks/use-app-router';

function greeting(now: Date): string {
  const hour = Number(toLocalTime(now).slice(0, 2));
  if (hour < 12) return es.agenda.greetingMorning;
  if (hour < 19) return es.agenda.greetingAfternoon;
  return es.agenda.greetingEvening;
}

/**
 * Home: the user's own agenda as a calendar of days with their tasks by type and how each day
 * went, like the CRM agenda. Pressing a day shows its summary under the calendar, from where its
 * tasks open. Figures come from the device
 * database (works offline); the results of past days, from the server.
 */
export default function AgendaScreen() {
  const router = useAppRouter();
  const colors = useThemeColors();
  const now = useNow(60_000);
  const today = todayKey(now);
  const { user } = useAuthSession();
  const [month, setMonth] = useState<MonthKey>(monthOf(today));
  // The day whose summary shows under the calendar: today until another one is pressed.
  const [selected, setSelected] = useState<DateKey>(today);

  const { summaries, refetchResults, isLoading: isLoadingMonth } = useAgendaMonth(month);
  const todayFilter = useMemo(() => dayRange(today), [today]);
  // Apart from the month on screen: today's card does not follow the calendar.
  const { visits: todayVisits, isLoading } = useVisits(todayFilter);
  const { visit: inProgress } = useVisitInProgress();
  const { syncNow, isSyncing } = useSyncNow();
  const firstLoad = useFirstLoad();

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
          loading={isLoadingMonth || (firstLoad && summaries.size === 0)}
          onMonthChange={(next) => {
            setMonth(next);
            // A day of the month on screen: its summary is the one known.
            setSelected(next === monthOf(today) ? today : `${next}-01`);
          }}
          selectedDate={selected}
          onSelectDay={setSelected}
          onOpenMonth={(shown) =>
            router.push({ pathname: '/(app)/month', params: { month: shown } })
          }
        />

        <View className="gap-3 px-4 pt-2">
          {selected !== today ? (
            <AgendaDayOverview
              date={selected}
              today={today}
              summary={summaries.get(selected)}
              onOpenDay={openDay}
            />
          ) : (
            <>
              {isLoading || (firstLoad && ownToday.length === 0) ? (
                <SummarySkeleton />
              ) : (
                <FadeInView>
                  <AgendaSummary summary={countStatuses(ownToday)} />
                </FadeInView>
              )}
              <Button
                testID="agenda-view-today"
                size="lg"
                leftIcon={<ListChecks size={18} color={colors.primaryForeground} />}
                onPress={() => openDay(today)}
              >
                {es.agenda.viewTodayTasks(ownToday.length)}
              </Button>
            </>
          )}
        </View>
      </ScrollView>

      <FloatingActionButton
        testID="agenda-new-visit"
        label={es.agenda.newVisit}
        icon={<Plus size={22} color={colors.primaryForeground} />}
        onPress={() =>
          // On the day pressed, unless it is already gone.
          router.push({
            pathname: '/(app)/visit/new',
            params: { date: selected > today ? selected : today },
          })
        }
      />
    </View>
  );
}
