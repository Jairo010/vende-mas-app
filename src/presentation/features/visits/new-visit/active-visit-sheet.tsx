import { Text, View } from 'react-native';
import type { VisitEntity } from '@/core/entities/visit.entity';
import type { ActiveVisitPlan } from '@/core/value-objects/active-visits';
import { BottomSheet } from '@/presentation/components/ui/bottom-sheet';
import { Button } from '@/presentation/components/ui/button';
import { es } from '@/shared/i18n/es';
import { formatDayLabel, toDateKey } from '@/shared/utils/date';

const t = es.newVisit.active;

export interface ActiveVisitSheetProps {
  open: boolean;
  plan: ActiveVisitPlan;
  onClose: () => void;
  onConfirm: () => void;
}

function VisitLines({ title, visits }: { title: string; visits: readonly VisitEntity[] }) {
  if (visits.length === 0) return null;
  return (
    <View className="gap-1 rounded-xl border border-border bg-card p-3">
      <Text className="text-xs font-semibold text-muted-foreground">{title}</Text>
      {visits.map((visit) => (
        <Text key={visit.id} className="text-sm text-foreground">
          {t.line(
            es.visits.types[visit.type],
            visit.status === 'IN_PROGRESS'
              ? t.inProgress
              : formatDayLabel(toDateKey(visit.scheduledAt)),
            visit.sellerName,
          )}
        </Text>
      ))}
    </View>
  );
}

/** The customer already has an active visit: what happens to it if the seller goes on. */
export function ActiveVisitSheet({ open, plan, onClose, onConfirm }: ActiveVisitSheetProps) {
  return (
    <BottomSheet
      scrollable
      open={open}
      onClose={onClose}
      title={t.title}
      description={plan.replaced.length > 0 ? t.replaceDescription : t.keepDescription}
    >
      <View className="gap-3">
        <VisitLines title={t.replaced} visits={plan.replaced} />
        <VisitLines title={t.kept} visits={plan.kept} />
        <Button testID="active-visit-confirm" onPress={onConfirm}>
          {plan.replaced.length > 0 ? t.confirmReplace : t.confirmKeep}
        </Button>
        <Button variant="ghost" onPress={onClose}>
          {t.cancel}
        </Button>
      </View>
    </BottomSheet>
  );
}
