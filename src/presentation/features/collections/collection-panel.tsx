import { useMemo } from 'react';
import { Text, View } from 'react-native';
import { useCanCollect } from '@/application/hooks/collections/use-can-collect';
import { useCustomerBalance } from '@/application/hooks/collections/use-customer-balance';
import { usePayments } from '@/application/hooks/collections/use-payments';
import type { PaymentEntity } from '@/core/entities/payment.entity';
import { Card } from '@/presentation/components/ui/card';
import { FadeInView } from '@/presentation/components/ui/fade-in-view';
import { CardsSkeleton } from '@/presentation/components/ui/skeletons';
import { es } from '@/shared/i18n/es';
import { BillingDifferenceNotice } from './billing-difference-notice';
import { CustomerBalanceCard } from './customer-balance-card';
import { OpenReceivables } from './open-receivables';
import { PaymentListItem } from './payment-list-item';

export interface CollectionPanelProps {
  customerId: string;
  /** Payments registered in this visit are listed apart. */
  visitId?: string;
  /** Collect from the customer: the oldest document is settled first. */
  onCollect: () => void;
  onOpenPayment?: (payment: PaymentEntity) => void;
}

/** What the customer owes in all, document by document, and what was collected in this visit. */
export function CollectionPanel({
  customerId,
  visitId,
  onCollect,
  onOpenPayment,
}: CollectionPanelProps) {
  const { balance, isLoading } = useCustomerBalance(customerId);
  const canCollect = useCanCollect(customerId, visitId);
  const paymentFilter = useMemo(() => ({ visitId }), [visitId]);
  const { payments } = usePayments(paymentFilter, Boolean(visitId));

  return (
    <View className="gap-4">
      {isLoading ? (
        <CardsSkeleton cards={[1]} />
      ) : (
        <FadeInView className="gap-3">
          <CustomerBalanceCard balance={balance} onCollect={canCollect ? onCollect : undefined} />
          <BillingDifferenceNotice difference={balance.billingDifference} />
        </FadeInView>
      )}

      <OpenReceivables customerId={customerId} />

      {visitId ? (
        <Card className="overflow-hidden p-0">
          <View className="p-4">
            <Text className="text-base font-semibold text-foreground">
              {es.collections.paymentsOfVisit}
            </Text>
            <Text className="mt-1 text-xs text-muted-foreground">
              {payments.length > 0 ? es.collections.visitHint : es.collections.noPaymentsOfVisit}
            </Text>
          </View>
          {payments.map((payment) => (
            <View key={payment.id} className="border-t border-border">
              <PaymentListItem payment={payment} onPress={onOpenPayment} />
            </View>
          ))}
        </Card>
      ) : null}
    </View>
  );
}
