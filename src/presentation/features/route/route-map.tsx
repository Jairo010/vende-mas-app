import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import type { VisitEntity } from '@/core/entities/visit.entity';
import type { GeoPoint } from '@/core/types/geo.types';
import type { RouteLeg, RoutePlan } from '@/core/types/route.types';
import { decodePolyline } from '@/shared/utils/polyline';
import { googleMapStyle, useAppColorScheme, useThemeColors } from '@/theme';
import { VISIT_TYPE_VISUALS } from '../visits/visit-visuals';

const FIT_PADDING = { top: 72, right: 72, bottom: 72, left: 72 };
/** Custom marker views are snapshotted: track changes only until they have rendered. */
const MARKER_RENDER_MS = 800;
const INITIAL_DELTA = 0.05;
const NUMBER_SIZE = 32;
const LABEL_WIDTH = 132;
/** Where the number's center sits in the marker (number on top, name under it). */
const MARKER_ANCHOR = { x: 0.5, y: 0.3 };

export interface RouteMapItem {
  visit: VisitEntity;
  leg: RouteLeg;
  position: number;
}

export interface RouteMapProps {
  plan: RoutePlan;
  items: readonly RouteMapItem[];
  onSelect?: (visit: VisitEntity) => void;
}

/**
 * Route of the day: a point per store with its number on the route and its name (colored by
 * task type), and the way between them. Google Maps on Android (free mobile SDK), Apple Maps on
 * iPhone. An estimated route is drawn as dashed straight lines between stops.
 */
export function RouteMap({ plan, items, onSelect }: RouteMapProps) {
  const colors = useThemeColors();
  const scheme = useAppColorScheme();
  const mapRef = useRef<MapView>(null);
  const [isReady, setIsReady] = useState(false);
  const [tracksViewChanges, setTracksViewChanges] = useState(true);

  const path = useMemo<GeoPoint[]>(
    () =>
      plan.encodedPolyline
        ? decodePolyline(plan.encodedPolyline)
        : [plan.origin, ...plan.legs.map((leg) => leg.point)],
    [plan],
  );

  // The provider's drive does not reach the visits left for later: straight dashes to them.
  const laterPath = useMemo<GeoPoint[]>(() => {
    if (!plan.encodedPolyline || plan.postponedFrom === undefined) return [];
    const from = plan.legs[plan.postponedFrom - 1]?.point ?? plan.origin;
    return [from, ...plan.legs.slice(plan.postponedFrom).map((leg) => leg.point)];
  }, [plan]);

  const markersKey = items.map((item) => `${item.visit.id}:${item.position}`).join('|');
  useEffect(() => {
    setTracksViewChanges(true);
    const timer = setTimeout(() => setTracksViewChanges(false), MARKER_RENDER_MS);
    return () => clearTimeout(timer);
  }, [markersKey, scheme]);

  const fit = useCallback(() => {
    const coordinates = [plan.origin, ...items.map((item) => item.leg.point)];
    if (coordinates.length > 1) {
      mapRef.current?.fitToCoordinates(coordinates, { edgePadding: FIT_PADDING, animated: true });
    }
  }, [plan.origin, items]);

  useEffect(() => {
    if (isReady) fit();
  }, [isReady, fit]);

  return (
    <MapView
      ref={mapRef}
      testID="route-map"
      style={{ flex: 1 }}
      initialRegion={{
        latitude: plan.origin.latitude,
        longitude: plan.origin.longitude,
        latitudeDelta: INITIAL_DELTA,
        longitudeDelta: INITIAL_DELTA,
      }}
      onMapReady={() => setIsReady(true)}
      onLayout={() => {
        // The map grows to full screen and back: keep every stop in view.
        if (isReady) fit();
      }}
      showsUserLocation
      showsMyLocationButton={false}
      toolbarEnabled={false}
      userInterfaceStyle={scheme}
      customMapStyle={Platform.OS === 'android' ? googleMapStyle(scheme) : undefined}
    >
      {path.length > 1 ? (
        <Polyline
          coordinates={path}
          strokeColor={colors.primary}
          strokeWidth={4}
          lineDashPattern={plan.encodedPolyline ? undefined : [10, 8]}
        />
      ) : null}
      {laterPath.length > 1 ? (
        <Polyline
          coordinates={laterPath}
          strokeColor={colors.primary}
          strokeWidth={4}
          lineDashPattern={[10, 8]}
        />
      ) : null}

      {items.map(({ visit, leg, position }) => {
        const typeColor = colors[VISIT_TYPE_VISUALS[visit.type].token];
        const name = visit.customer?.tradeName ?? '';
        return (
          <Marker
            key={visit.id}
            identifier={visit.id}
            coordinate={leg.point}
            anchor={MARKER_ANCHOR}
            title={`${position}. ${name}`}
            onCalloutPress={() => onSelect?.(visit)}
            tracksViewChanges={tracksViewChanges}
          >
            <View className="items-center" style={{ width: LABEL_WIDTH }}>
              <View
                className="items-center justify-center rounded-full border-2"
                style={{
                  width: NUMBER_SIZE,
                  height: NUMBER_SIZE,
                  backgroundColor: typeColor,
                  borderColor: colors.card,
                }}
              >
                <Text className="text-sm font-bold" style={{ color: colors.primaryForeground }}>
                  {position}
                </Text>
              </View>
              {/* The store's name next to its point, so the seller knows each place. */}
              <View
                className="mt-0.5 rounded-md border px-1.5 py-0.5"
                style={{
                  backgroundColor: colors.card,
                  borderColor: typeColor,
                  maxWidth: LABEL_WIDTH,
                }}
              >
                <Text
                  className="text-[11px] font-semibold"
                  style={{ color: colors.foreground }}
                  numberOfLines={1}
                >
                  {name}
                </Text>
              </View>
            </View>
          </Marker>
        );
      })}
    </MapView>
  );
}
