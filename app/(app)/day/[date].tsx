import { useMemo, useState } from 'react';
import { useCompanyModules } from '@/application/hooks/auth/use-company-modules';
import { FlatList, RefreshControl, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { CalendarDays, Plus, Route } from 'lucide-react-native';
import { useAuthSession } from '@/application/hooks/auth/use-auth-session';
import { isPendingForRoute } from '@/application/route/route-plan';
import { useSyncNow } from '@/application/hooks/sync/use-sync-now';
import { useCheckInVisit } from '@/application/hooks/visits/use-check-in-visit';
import { useVisitInProgress } from '@/application/hooks/visits/use-visit-in-progress';
import { useVisits } from '@/application/hooks/visits/use-visits';
import type { VisitEntity } from '@/core/entities/visit.entity';
import type { VisitType } from '@/core/types/visit.types';
import { VisitAlreadyInProgressError } from '@/core/errors/visit.errors';
import { ScreenHeader } from '@/presentation/components/common/screen-header';
import { Button } from '@/presentation/components/ui/button';
import { OfflineBanner } from '@/presentation/components/feedback/offline-banner';
import { notify } from '@/presentation/components/feedback/toast';
import { EmptyState } from '@/presentation/components/ui/empty-state';
import { FloatingActionButton } from '@/presentation/components/ui/floating-action-button';
import { Skeleton } from '@/presentation/components/ui/skeleton';
import { countStatuses } from '@/presentation/features/agenda/agenda-marks';
import { groupVisitsByType } from '@/presentation/features/agenda/agenda-groups';
import { AgendaSummary } from '@/presentation/features/agenda/agenda-summary';
import { AgendaTypeGroup } from '@/presentation/features/agenda/agenda-type-group';
import { VisitCard } from '@/presentation/features/visits/visit-card';
import { VisitInProgressBanner } from '@/presentation/features/visits/visit-in-progress-banner';
import { useNow } from '@/shared/hooks/use-now';
import { es } from '@/shared/i18n/es';
import { dayRange, formatDayLabel, toDateKey, todayKey } from '@/shared/utils/date';
import { useThemeColors } from '@/theme';

/** A day with this many visits or fewer shows them all at once, with no group to open. */
const FEW_VISITS = 5;

/**
 * The user's tasks of one day: its summary, the visits grouped by type and, today, the optimal
 * route. Everything reads the device database (works offline).
 */
export default function DayScreen() {
  const { date } = useLocalSearchParams<{ date: string }>();
  const router = useRouter();
  const colors = useThemeColors();
  const modules = useCompanyModules();
  const now = useNow(60_000);
  const today = todayKey(now);
  const { user, canSeeLocationTracking } = useAuthSession();
  const [startingId, setStartingId] = useState<string | null>(null);
  // What the seller opened or closed by hand; the rest follows the size of the day.
  const [toggledTypes, setToggledTypes] = useState<ReadonlyMap<VisitType, boolean>>(
    () => new Map(),
  );

  const filter = useMemo(() => dayRange(date), [date]);
  const { visits, isLoading } = useVisits(filter);
  const { visit: inProgress } = useVisitInProgress();
  const { syncNow, isSyncing } = useSyncNow();
  const { checkIn } = useCheckInVisit();

  const dayVisits = useMemo(
    () =>
      visits.filter(
        (visit) => visit.isAssignedTo(user?.id) && toDateKey(visit.scheduledAt) === date,
      ),
    [visits, date, user?.id],
  );
  const summary = useMemo(() => countStatuses(dayVisits), [dayVisits]);
  const groups = useMemo(() => groupVisitsByType(dayVisits), [dayVisits]);
  // The optimal route covers today's own pending visits.
  const hasRouteToday = date === today && dayVisits.some(isPendingForRoute);

  // A busy day starts with its groups closed: the seller opens the type they work on.
  const isExpanded = (type: VisitType) => toggledTypes.get(type) ?? dayVisits.length <= FEW_VISITS;

  const toggleGroup = (type: VisitType) =>
    setToggledTypes((current) => new Map(current).set(type, !isExpanded(type)));

  const openVisit = (visit: VisitEntity) =>
    router.push({ pathname: '/(app)/visit/[id]', params: { id: visit.id } });

  const canStartFromAgenda = (visit: VisitEntity) =>
    visit.canStartOn(today, toDateKey) && (!inProgress || inProgress.id === visit.id);

  const startVisit = async (visit: VisitEntity) => {
    if (startingId) return;
    if (inProgress && inProgress.id !== visit.id) {
      notify.error(new VisitAlreadyInProgressError(inProgress.id));
      return;
    }
    setStartingId(visit.id);
    try {
      const { reading } = await checkIn(visit.id);
      if (reading.ok || !canSeeLocationTracking) notify.success(es.visits.toasts.started);
      else notify.warning(es.visits.toasts.started, es.visits.gps.failures[reading.reason]);
      openVisit(visit);
    } catch (error) {
      notify.error(error);
    } finally {
      setStartingId(null);
    }
  };

  const newVisit = () => {
    router.push({
      pathname: '/(app)/visit/new',
      params: { date: date < today ? today : date },
    });
  };

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader
        title={formatDayLabel(date)}
        subtitle={date === today ? es.agenda.dayCard.today : undefined}
        onBack={() => router.back()}
      />
      <OfflineBanner />
      {inProgress ? <VisitInProgressBanner visit={inProgress} onPress={openVisit} /> : null}

      <View className="flex-1">
        {isLoading ? (
          <View className="gap-3 p-4">
            <Skeleton className="h-16" />
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
          </View>
        ) : (
          <FlatList
            data={groups}
            keyExtractor={(group) => group.type}
            contentContainerStyle={{ padding: 16, gap: 12, flexGrow: 1, paddingBottom: 96 }}
            ListHeaderComponent={
              <View className="gap-3">
                <AgendaSummary summary={summary} />
                {hasRouteToday && modules.has('ROUTES') ? (
                  <Button
                    testID="agenda-optimal-route"
                    variant="outline"
                    leftIcon={<Route size={16} color={colors.foreground} />}
                    onPress={() => router.push('/(app)/route')}
                  >
                    {es.agenda.optimalRoute}
                  </Button>
                ) : null}
              </View>
            }
            renderItem={({ item: group }) => (
              <AgendaTypeGroup
                group={group}
                expanded={isExpanded(group.type)}
                onToggle={toggleGroup}
              >
                {group.visits.map((visit) => (
                  <VisitCard
                    key={visit.id}
                    visit={visit}
                    showType={false}
                    onPress={openVisit}
                    onStart={canStartFromAgenda(visit) ? startVisit : undefined}
                    isStarting={startingId === visit.id}
                  />
                ))}
              </AgendaTypeGroup>
            )}
            refreshControl={
              <RefreshControl
                refreshing={isSyncing}
                onRefresh={() => void syncNow()}
                tintColor={colors.primary}
                colors={[colors.primary]}
                progressBackgroundColor={colors.card}
              />
            }
            ListEmptyComponent={
              <EmptyState
                icon={<CalendarDays size={32} color={colors.mutedForeground} />}
                title={es.agenda.emptyTitle}
                description={es.agenda.emptyDescription}
                actionLabel={es.agenda.newVisit}
                onActionPress={newVisit}
              />
            }
          />
        )}
      </View>

      <FloatingActionButton
        testID="agenda-new-visit"
        label={es.agenda.newVisit}
        icon={<Plus size={22} color={colors.primaryForeground} />}
        onPress={newVisit}
      />
    </View>
  );
}
