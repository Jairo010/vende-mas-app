import { useState } from 'react';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MapPinOff, Maximize2, Minimize2, Route } from 'lucide-react-native';
import { useRoutePlan } from '@/application/hooks/route/use-route-plan';
import type { VisitEntity } from '@/core/entities/visit.entity';
import { ScreenHeader } from '@/presentation/components/common/screen-header';
import { BottomEdge, useBottomScrollPadding } from '@/presentation/components/ui/bottom-edge';
import { AlertBanner } from '@/presentation/components/feedback/alert-banner';
import { OfflineBanner } from '@/presentation/components/feedback/offline-banner';
import { Card } from '@/presentation/components/ui/card';
import { EmptyState } from '@/presentation/components/ui/empty-state';
import { Skeleton } from '@/presentation/components/ui/skeleton';
import { TaskCardsSkeleton } from '@/presentation/components/ui/skeletons';
import { DayTaskCard } from '@/presentation/features/agenda/day-task-card';
import { RouteMap } from '@/presentation/features/route/route-map';
import { RouteStopRow } from '@/presentation/features/route/route-stop-row';
import { RouteSummaryCard } from '@/presentation/features/route/route-summary-card';
import { ENV } from '@/shared/config/env.config';
import { es } from '@/shared/i18n/es';
import { formatDayLabel, todayKey } from '@/shared/utils/date';
import { googleMapsDirectionsUrl } from '@/shared/utils/maps-links';
import { useThemeColors } from '@/theme';
import { useAppRouter } from '@/shared/hooks/use-app-router';

/**
 * Optimal route of a day's pending tasks (today by default): the map with a numbered point and
 * the name of each store, the order with travel times, and shortcuts to drive with Google Maps.
 * Tasks left for later go last; done ones leave the route. Each stop opens its task. Another day
 * is a preview (see `useRoutePlan`).
 */
export default function RouteScreen() {
  const params = useLocalSearchParams<{ date?: string }>();
  const router = useAppRouter();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const bottomPadding = useBottomScrollPadding();
  const date = params.date ?? todayKey();
  const {
    plan,
    items,
    unlocated,
    done,
    isPreview,
    hasStops,
    isLoading,
    isComputing,
    error,
    recompute,
  } = useRoutePlan(date);
  const [mapExpanded, setMapExpanded] = useState(false);

  const openVisit = (visit: VisitEntity) =>
    router.push({ pathname: '/(app)/visit/[id]', params: { id: visit.id } });

  const openInGoogleMaps = (navigate: boolean) => {
    const points = (navigate ? items.slice(0, 1) : items).map((item) => item.leg.point);
    const url = googleMapsDirectionsUrl(points, { navigate });
    if (url) Linking.openURL(url).catch(() => {});
  };

  const laterFrom = plan?.postponedFrom;

  const content = (() => {
    // Until the first plan arrives (or fails), the route is being computed.
    if (isLoading || (hasStops && !plan && !error)) {
      return (
        <View className="gap-3 p-4">
          <Text className="text-center text-sm text-muted-foreground">{es.route.computing}</Text>
          <Skeleton className="h-64" />
          <TaskCardsSkeleton cards={3} />
        </View>
      );
    }

    if (!hasStops && unlocated.length === 0) {
      return (
        <EmptyState
          icon={<Route size={32} color={colors.mutedForeground} />}
          title={es.route.emptyTitle}
          description={es.route.emptyDescription}
        />
      );
    }

    if (hasStops && !plan) {
      return (
        <EmptyState
          icon={<Route size={32} color={colors.mutedForeground} />}
          title={es.route.errorTitle}
          actionLabel={es.route.retry}
          onActionPress={() => void recompute()}
        />
      );
    }

    // Without a Maps key (Android build) the list and Google Maps shortcuts still work.
    const showMap = plan !== null && ENV.MAPS_AVAILABLE;

    return (
      <View className="flex-1">
        {showMap ? (
          <View style={mapExpanded ? { flex: 1 } : { height: '42%' }}>
            <RouteMap plan={plan} items={items} onSelect={openVisit} />
            <Pressable
              testID="route-map-expand"
              accessibilityRole="button"
              accessibilityLabel={mapExpanded ? es.route.collapseMap : es.route.expandMap}
              onPress={() => setMapExpanded((current) => !current)}
              className="absolute right-3 top-3 h-11 w-11 items-center justify-center rounded-xl border border-border bg-card active:bg-muted"
            >
              {mapExpanded ? (
                <Minimize2 size={20} color={colors.foreground} />
              ) : (
                <Maximize2 size={20} color={colors.foreground} />
              )}
            </Pressable>
          </View>
        ) : null}

        {showMap && mapExpanded ? null : (
          <ScrollView
            contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: bottomPadding }}
          >
            {isPreview ? <AlertBanner variant="info" message={es.route.preview} /> : null}

            {plan && !isPreview ? (
              <RouteSummaryCard
                plan={plan}
                isComputing={isComputing}
                onRecompute={() => void recompute()}
                onNavigateNext={() => openInGoogleMaps(true)}
                onOpenFullRoute={() => openInGoogleMaps(false)}
              />
            ) : null}

            {items.map(({ visit, leg, position }, index) => (
              <View key={visit.id} className="gap-2">
                {laterFrom !== undefined && index === laterFrom ? (
                  <Text className="text-sm font-bold uppercase text-muted-foreground">
                    {es.route.later}
                  </Text>
                ) : null}
                <RouteStopRow
                  position={position}
                  visit={visit}
                  leg={leg}
                  isNext={index === 0 && !isPreview}
                  onPress={openVisit}
                />
              </View>
            ))}

            {unlocated.length > 0 ? (
              <Card className="gap-2 p-4">
                <View className="flex-row items-center">
                  <MapPinOff size={16} color={colors.mutedForeground} />
                  <Text className="ml-2 text-sm font-semibold text-foreground">
                    {es.route.unlocatedTitle}
                  </Text>
                </View>
                <Text className="text-xs leading-4 text-muted-foreground">
                  {es.route.unlocatedDescription}
                </Text>
                {unlocated.map((visit) => (
                  <Text
                    key={visit.id}
                    testID={`route-unlocated-${visit.id}`}
                    className="text-sm text-foreground"
                    onPress={() => openVisit(visit)}
                  >
                    • {visit.customer?.tradeName ?? '—'}
                  </Text>
                ))}
              </Card>
            ) : null}

            {done.length > 0 ? (
              <View className="gap-2">
                <Text className="text-sm font-bold uppercase text-muted-foreground">
                  {es.route.doneTitle} ({done.length})
                </Text>
                {done.map((visit) => (
                  <DayTaskCard key={visit.id} visit={visit} />
                ))}
              </View>
            ) : null}
          </ScrollView>
        )}
      </View>
    );
  })();

  return (
    // The map spread over the screen stops above the phone's buttons; the list fades out there.
    <View
      className="flex-1 bg-background"
      style={{ paddingBottom: mapExpanded ? insets.bottom : 0 }}
    >
      {/* The date of the route is always on screen, so the seller never follows the wrong day. */}
      <ScreenHeader
        title={es.route.title}
        subtitle={es.route.routeOf(formatDayLabel(date))}
        onBack={() => router.back()}
      />
      <OfflineBanner />
      {content}
      {mapExpanded ? null : <BottomEdge />}
    </View>
  );
}
