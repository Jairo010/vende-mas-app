import { useMemo, type ReactNode } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { CalendarCheck, CalendarDays, ListChecks, Plus, Route } from 'lucide-react-native';
import { useAuthSession } from '@/application/hooks/auth/use-auth-session';
import { useCompanyModules } from '@/application/hooks/auth/use-company-modules';
import { useZones } from '@/application/hooks/customers/use-zones';
import { useFirstLoad } from '@/application/hooks/sync/use-first-load';
import { useSyncNow } from '@/application/hooks/sync/use-sync-now';
import { useRescheduledVisits } from '@/application/hooks/visits/use-rescheduled-visits';
import { useVisitInProgress } from '@/application/hooks/visits/use-visit-in-progress';
import { useVisits } from '@/application/hooks/visits/use-visits';
import type { VisitEntity } from '@/core/entities/visit.entity';
import { ScreenHeader } from '@/presentation/components/common/screen-header';
import { OfflineBanner } from '@/presentation/components/feedback/offline-banner';
import { Button } from '@/presentation/components/ui/button';
import { EmptyState } from '@/presentation/components/ui/empty-state';
import { FadeInView } from '@/presentation/components/ui/fade-in-view';
import { BottomEdge, useBottomScrollPadding } from '@/presentation/components/ui/bottom-edge';
import {
  FLOATING_BUTTON_HEIGHT,
  FloatingActionButton,
} from '@/presentation/components/ui/floating-action-button';
import { TaskCardsSkeleton } from '@/presentation/components/ui/skeletons';
import { countStatuses } from '@/presentation/features/agenda/agenda-marks';
import { AgendaSummary } from '@/presentation/features/agenda/agenda-summary';
import { DayTaskCard } from '@/presentation/features/agenda/day-task-card';
import { splitDayTasks, splitLeft } from '@/presentation/features/agenda/day-tasks';
import { usePermissionGate } from '@/presentation/features/permissions/use-permission-gate';
import { VisitInProgressBanner } from '@/presentation/features/visits/visit-in-progress-banner';
import { useNow } from '@/shared/hooks/use-now';
import { es } from '@/shared/i18n/es';
import { dayRange, formatDayLabel, toDateKey, todayKey } from '@/shared/utils/date';
import { useVisitDraftStore } from '@/stores/visit-draft.store';
import { useThemeColors } from '@/theme';
import { useAppRouter } from '@/shared/hooks/use-app-router';

function Section({
  title,
  count,
  children,
}: {
  title: string;
  count: number;
  children: ReactNode;
}) {
  return (
    <View className="gap-2">
      <Text className="text-sm font-bold uppercase text-muted-foreground">
        {title} ({count})
      </Text>
      {children}
    </View>
  );
}

/**
 * The user's tasks of one day in a single list: sales, collections and prospects, each with its
 * store and place. The seller opens a task to act on it. Done ones stay struck through at the end
 * and open from "Terminadas". Everything reads the device database (works offline).
 */
export default function DayScreen() {
  const { date } = useLocalSearchParams<{ date: string }>();
  const router = useAppRouter();
  const colors = useThemeColors();
  const modules = useCompanyModules();
  const today = todayKey(useNow(60_000));
  const { user } = useAuthSession();
  const { zones } = useZones();
  // A finished visit still asking for its next one is the only done task that opens (app ADR 0015).
  const pendingFollowUpId = useVisitDraftStore((state) => state.pendingFollowUpId);

  const filter = useMemo(() => dayRange(date), [date]);
  const { visits, isLoading } = useVisits(filter);
  const { visit: inProgress } = useVisitInProgress();
  const { syncNow, isSyncing } = useSyncNow();
  const firstLoad = useFirstLoad();
  const allowedTo = usePermissionGate();
  const canAdd = date >= today;
  // The last task clears the phone's buttons, and the "+" when there is one.
  const scrollPadding = useBottomScrollPadding(canAdd ? FLOATING_BUTTON_HEIGHT + 16 : 16);

  const dayVisits = useMemo(
    () =>
      visits.filter(
        (visit) => visit.isAssignedTo(user?.id) && toDateKey(visit.scheduledAt) === date,
      ),
    [visits, date, user?.id],
  );
  const { rescheduled } = useRescheduledVisits(useMemo(() => ({ from: date, to: date }), [date]));
  const moved = rescheduled.filter(({ visit }) => visit.isAssignedTo(user?.id));
  const { sections, done } = useMemo(() => splitDayTasks(dayVisits, date), [dayVisits, date]);
  const zoneNames = useMemo(() => new Map(zones.map((zone) => [zone.id, zone.name])), [zones]);
  const zoneOf = (visit: VisitEntity) =>
    visit.customer?.zoneId ? zoneNames.get(visit.customer.zoneId) : null;
  // Today's route, or a preview of a coming day's.
  const hasRoute = date >= today && sections.length > 0 && modules.has('ROUTES');

  const openVisit = (visit: VisitEntity) =>
    router.push({ pathname: '/(app)/visit/[id]', params: { id: visit.id } });

  const openRoute = async () => {
    if (!(await allowedTo('location', 'route'))) return;
    router.push({ pathname: '/(app)/route', params: { date } });
  };

  const newVisit = () =>
    router.push({ pathname: '/(app)/visit/new', params: { date: date < today ? today : date } });

  const content = (() => {
    if (isLoading || (firstLoad && dayVisits.length === 0)) return <TaskCardsSkeleton summary />;
    if (dayVisits.length === 0 && moved.length === 0) {
      return (
        <EmptyState
          icon={<CalendarDays size={32} color={colors.mutedForeground} />}
          title={es.agenda.emptyTitle}
          description={es.agenda.emptyDescription}
          actionLabel={date < today ? undefined : es.agenda.newVisit}
          onActionPress={date < today ? undefined : newVisit}
        />
      );
    }
    return (
      <FadeInView className="gap-4">
        <AgendaSummary summary={countStatuses(dayVisits)} />

        {hasRoute || done.length > 0 ? (
          <View className="flex-row gap-2">
            {hasRoute ? (
              <Button
                testID="day-optimal-route"
                className="flex-1"
                leftIcon={<Route size={16} color={colors.primaryForeground} />}
                onPress={() => void openRoute()}
              >
                {es.agenda.optimalRoute}
              </Button>
            ) : null}
            {done.length > 0 ? (
              <Button
                testID="day-view-done"
                variant="outline"
                className="flex-1"
                leftIcon={<ListChecks size={16} color={colors.foreground} />}
                onPress={() => router.push({ pathname: '/(app)/history', params: { date } })}
              >
                {es.agenda.viewDone(done.length)}
              </Button>
            ) : null}
          </View>
        ) : null}

        {sections.length === 0 ? (
          <View className="flex-row items-center rounded-2xl border border-border bg-card p-4">
            <CalendarCheck size={20} color={colors.success} />
            <Text className="ml-3 flex-1 text-sm font-semibold text-foreground">
              {es.agenda.allDone}
            </Text>
          </View>
        ) : null}

        {sections.map((section) => (
          <Section
            key={section.type}
            title={es.agenda.sections[section.type]}
            count={section.visits.length}
          >
            {section.visits.map((visit) => (
              <DayTaskCard
                key={visit.id}
                visit={visit}
                zoneName={zoneOf(visit)}
                onPress={openVisit}
              />
            ))}
          </Section>
        ))}

        {done.length > 0 ? (
          <Section title={es.agenda.doneSection} count={done.length}>
            <Text className="text-xs text-muted-foreground">{es.agenda.doneHint}</Text>
            {done.map((visit) => (
              <DayTaskCard
                key={visit.id}
                visit={visit}
                zoneName={zoneOf(visit)}
                onPress={visit.id === pendingFollowUpId ? openVisit : undefined}
              />
            ))}
          </Section>
        ) : null}

        {splitLeft(moved).map((section) => (
          <Section key={section.title} title={section.title} count={section.visits.length}>
            {section.visits.map((visit) => (
              <DayTaskCard key={visit.id} visit={visit} zoneName={zoneOf(visit)} rescheduled />
            ))}
          </Section>
        ))}
      </FadeInView>
    );
  })();

  return (
    <View className="flex-1 bg-background">
      {/* The date is always on screen, so the seller never works on the wrong day. */}
      <ScreenHeader
        title={formatDayLabel(date)}
        subtitle={date === today ? es.agenda.dayCard.today : undefined}
        onBack={() => router.back()}
      />
      <OfflineBanner />
      {inProgress ? <VisitInProgressBanner visit={inProgress} onPress={openVisit} /> : null}

      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 16, flexGrow: 1, paddingBottom: scrollPadding }}
        refreshControl={
          <RefreshControl
            refreshing={isSyncing}
            onRefresh={() => void syncNow()}
            tintColor={colors.primary}
            colors={[colors.primary]}
            progressBackgroundColor={colors.card}
          />
        }
      >
        {content}
      </ScrollView>

      <BottomEdge />
      {canAdd ? (
        <FloatingActionButton
          testID="day-new-visit"
          label={es.agenda.newVisit}
          icon={<Plus size={26} color={colors.primaryForeground} />}
          onPress={newVisit}
          iconOnly
          overSystemBar
        />
      ) : null}
    </View>
  );
}
