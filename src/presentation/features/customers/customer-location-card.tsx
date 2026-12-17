import { useState } from 'react';
import { Text, View } from 'react-native';
import { Crosshair, MapPin, Navigation } from 'lucide-react-native';
import { useCurrentLocation } from '@/application/hooks/device/use-current-location';
import { usePermissionGate } from '@/presentation/features/permissions/use-permission-gate';
import { useSetCustomerLocation } from '@/application/hooks/customers/use-set-customer-location';
import type { CustomerEntity } from '@/core/entities/customer.entity';
import type { GeoPoint } from '@/core/types/geo.types';
import { AlertBanner } from '@/presentation/components/feedback/alert-banner';
import { notify } from '@/presentation/components/feedback/toast';
import { BottomSheet } from '@/presentation/components/ui/bottom-sheet';
import { Button } from '@/presentation/components/ui/button';
import { Card } from '@/presentation/components/ui/card';
import { es } from '@/shared/i18n/es';
import { useThemeColors } from '@/theme';

/** Beyond this, the point may fall on the street or the next block. */
export const MAX_GOOD_ACCURACY_METERS = 50;

const t = es.customers.location;

export interface CustomerLocationCardProps {
  customer: CustomerEntity;
  /** Only who takes care of the customer registers it (API ADR 0065). */
  canEdit?: boolean;
  onOpenMap: () => void;
}

/**
 * The store's location (API ADR 0049): the seller stands at the store and registers it with the
 * phone's GPS, or replaces the one it had after confirming. The reading is shown before saving,
 * with a warning when it is not precise.
 */
export function CustomerLocationCard({
  customer,
  canEdit = true,
  onOpenMap,
}: CustomerLocationCardProps) {
  const colors = useThemeColors();
  const { capture, isCapturing } = useCurrentLocation();
  const allowedTo = usePermissionGate();
  const { setLocation, isPending } = useSetCustomerLocation();
  const [reading, setReading] = useState<GeoPoint | null>(null);
  const hasLocation = customer.hasLocation();

  const read = async () => {
    if (!(await allowedTo('location', 'storeLocation'))) return;
    const result = await capture();
    if (!result.ok) {
      notify.error(t.failures[result.reason]);
      return;
    }
    setReading(result.point);
  };

  const save = async () => {
    if (!reading) return;
    try {
      await setLocation({ id: customer.id, point: reading });
      setReading(null);
      notify.success(hasLocation ? t.replaced : t.saved, es.visits.toasts.queued);
    } catch (error) {
      notify.error(error);
    }
  };

  const accuracy = reading?.accuracyMeters;
  const imprecise = accuracy !== undefined && accuracy > MAX_GOOD_ACCURACY_METERS;

  return (
    <Card className="gap-3 p-4">
      <View className="flex-row items-center">
        <MapPin size={18} color={hasLocation ? colors.success : colors.mutedForeground} />
        <View className="ml-2 flex-1">
          <Text className="text-base font-semibold text-foreground">{t.title}</Text>
          <Text className="text-xs text-muted-foreground">
            {canEdit
              ? hasLocation
                ? t.registered
                : t.missing
              : hasLocation
                ? t.registeredByOther
                : t.missingByOther}
          </Text>
        </View>
      </View>
      <View className="flex-row flex-wrap gap-2">
        {hasLocation ? (
          <Button
            testID="customer-location-map"
            variant="outline"
            size="sm"
            className="flex-1"
            leftIcon={<Navigation size={16} color={colors.foreground} />}
            onPress={onOpenMap}
          >
            {t.openMap}
          </Button>
        ) : null}
        {canEdit ? (
          <Button
            testID="customer-location-capture"
            variant={hasLocation ? 'secondary' : 'default'}
            size="sm"
            className="flex-1"
            isLoading={isCapturing}
            leftIcon={
              <Crosshair
                size={16}
                color={hasLocation ? colors.secondaryForeground : colors.primaryForeground}
              />
            }
            onPress={() => void read()}
          >
            {isCapturing ? es.visits.gps.capturing : hasLocation ? t.update : t.register}
          </Button>
        ) : null}
      </View>

      <BottomSheet
        open={reading !== null}
        onClose={() => setReading(null)}
        title={hasLocation ? t.replaceTitle : t.confirmTitle}
        description={hasLocation ? t.replaceDescription : t.confirmDescription}
      >
        <View className="gap-3">
          {accuracy !== undefined ? (
            <Text className="text-sm text-muted-foreground">
              {t.accuracy(Math.round(accuracy))}
            </Text>
          ) : null}
          {imprecise ? <AlertBanner variant="warning" message={t.imprecise} /> : null}
          <Button testID="customer-location-save" isLoading={isPending} onPress={() => void save()}>
            {hasLocation ? t.replaceConfirm : t.confirm}
          </Button>
          <Button variant="outline" isLoading={isCapturing} onPress={() => void read()}>
            {t.retry}
          </Button>
          <Button variant="ghost" onPress={() => setReading(null)}>
            {es.common.cancel}
          </Button>
        </View>
      </BottomSheet>
    </Card>
  );
}
