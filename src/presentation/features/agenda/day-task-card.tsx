import { Pressable, Text, View } from 'react-native';
import { CloudUpload, MapPin } from 'lucide-react-native';
import type { VisitEntity } from '@/core/entities/visit.entity';
import { Badge } from '@/presentation/components/ui/badge';
import { es } from '@/shared/i18n/es';
import { formatDayLabel, toDateKey, todayKey } from '@/shared/utils/date';
import { useThemeColors } from '@/theme';
import { postponedLabel } from '../visits/postponed-label';
import { VISIT_STATUS_VISUALS, VISIT_TYPE_VISUALS } from '../visits/visit-visuals';

export interface DayTaskCardProps {
  visit: VisitEntity;
  /** Zone of the store, shown when it has no address. */
  zoneName?: string | null;
  /** Left out for a done task: it is struck through and does not open. */
  onPress?: (visit: VisitEntity) => void;
  /** In the day it left: struck through, with the day or the seller it went to. */
  rescheduled?: boolean;
}

function whereItWent(visit: VisitEntity): string {
  const { movedTo, handedTo } = es.visits.reschedule;
  if (visit.status === 'REASSIGNED') {
    const seller = visit.replacedBy?.sellerName;
    return seller ? handedTo(seller) : es.visits.statuses.REASSIGNED;
  }
  // Moved before API ADR 0059, the visit itself has the new date.
  const at = visit.replacedBy?.scheduledAt ?? (visit.isReplaced() ? null : visit.scheduledAt);
  return at ? movedTo(formatDayLabel(toDateKey(at))) : es.visits.statuses.RESCHEDULED;
}

/**
 * One task of the day: what kind it is, which store and where. No time and no buttons: the
 * seller opens it to act, and the route sets the order.
 */
export function DayTaskCard({ visit, zoneName, onPress, rescheduled = false }: DayTaskCardProps) {
  const colors = useThemeColors();
  const type = VISIT_TYPE_VISUALS[visit.type];
  const TypeIcon = type.icon;
  const closed = visit.isClosed();
  const struck = closed || rescheduled;
  const place = visit.customer?.address || zoneName || null;
  const postponed = rescheduled ? null : postponedLabel(visit);
  // Not done on its day: it waits to be rescheduled (API ADR 0048).
  const overdue = !rescheduled && visit.isOverdueOn(todayKey(), toDateKey);

  return (
    <Pressable
      testID={`${rescheduled ? 'day-rescheduled' : 'day-task'}-${visit.id}`}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityState={{ disabled: !onPress }}
      disabled={!onPress}
      onPress={() => onPress?.(visit)}
      className={`flex-row items-center rounded-2xl border border-border border-l-4 bg-card p-4 active:opacity-80 ${
        type.borderClass
      } ${struck ? 'opacity-60' : ''}`}
    >
      <View className="mr-3 h-9 w-9 items-center justify-center rounded-xl bg-muted">
        <TypeIcon size={18} color={colors[type.token]} />
      </View>

      <View className="flex-1">
        <Text
          className={`text-base font-semibold text-foreground ${struck ? 'line-through' : ''}`}
          numberOfLines={1}
        >
          {visit.customer?.tradeName ?? '—'}
        </Text>
        {place ? (
          <View className="mt-1 flex-row items-center">
            <MapPin size={12} color={colors.mutedForeground} />
            <Text className="ml-1 flex-1 text-xs text-muted-foreground" numberOfLines={1}>
              {place}
            </Text>
          </View>
        ) : null}
        <View className="mt-2 flex-row flex-wrap items-center gap-2">
          <Badge size="sm" variant={type.badgeVariant} label={type.label} />
          {rescheduled ? (
            <Badge size="sm" variant="info" label={whereItWent(visit)} />
          ) : closed || visit.status === 'IN_PROGRESS' ? (
            <Badge
              size="sm"
              variant={VISIT_STATUS_VISUALS[visit.status].badgeVariant}
              label={VISIT_STATUS_VISUALS[visit.status].label}
            />
          ) : null}
          {!rescheduled && visit.removedCustomer() ? (
            <Badge size="sm" variant="destructive" label={es.visits.remove.badge} />
          ) : null}
          {postponed ? <Badge size="sm" variant="warning" label={postponed} /> : null}
          {overdue ? (
            <Badge size="sm" variant="destructive" label={es.visits.day.overdueBadge} />
          ) : null}
          {visit.syncStatus !== 'SYNCED' ? (
            <CloudUpload
              testID="day-task-pending-sync"
              size={14}
              color={visit.syncStatus === 'REJECTED' ? colors.destructive : colors.warning}
            />
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}
