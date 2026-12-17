import { useMemo } from 'react';
import { Text } from 'react-native';
import { useCollectionsSettings } from '@/application/hooks/collections/use-collections-settings';
import { useReceivables } from '@/application/hooks/collections/use-receivables';
import { FadeInView } from '@/presentation/components/ui/fade-in-view';
import { CardsSkeleton } from '@/presentation/components/ui/skeletons';
import { es } from '@/shared/i18n/es';
import { ReceivableCard } from './receivable-card';

/** Every document the customer still owes, oldest first; nothing when there is no debt. */
export function OpenReceivables({ customerId }: { customerId: string }) {
  const { settings } = useCollectionsSettings();
  const filter = useMemo(() => ({ customerId, onlyOpen: true }), [customerId]);
  const { receivables, isLoading } = useReceivables(filter);
  const now = new Date();

  if (isLoading) return <CardsSkeleton cards={[2]} />;
  if (receivables.length === 0) return null;
  return (
    <FadeInView className="gap-3">
      <Text className="text-base font-semibold text-foreground">
        {es.collections.receivables} ({receivables.length})
      </Text>
      {receivables.map((receivable) => (
        <ReceivableCard
          key={receivable.id}
          receivable={receivable}
          overdue={receivable.overdueAmount(now, settings.overdueGraceDays)}
        />
      ))}
    </FadeInView>
  );
}
