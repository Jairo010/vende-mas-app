import { ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import { ReceiptText } from 'lucide-react-native';
import { usePayment } from '@/application/hooks/collections/use-payment';
import { useReceiptPayments } from '@/application/hooks/collections/use-receipt-payments';
import { useReceivable } from '@/application/hooks/collections/use-receivable';
import { usePhotoSource } from '@/application/hooks/files/use-photo-source';
import { DetailRow } from '@/presentation/components/common/detail-row';
import { ScreenHeader } from '@/presentation/components/common/screen-header';
import { BottomEdge, useBottomScrollPadding } from '@/presentation/components/ui/bottom-edge';
import { Badge } from '@/presentation/components/ui/badge';
import { Card } from '@/presentation/components/ui/card';
import { EmptyState } from '@/presentation/components/ui/empty-state';
import { Skeleton } from '@/presentation/components/ui/skeleton';
import { PAYMENT_METHOD_VISUALS } from '@/presentation/features/collections/payment-method-visuals';
import { CollectionSplitView } from '@/presentation/features/collections/collection-split-view';
import { PaymentBalancesView } from '@/presentation/features/collections/payment-balances';
import { ReceivableEntity } from '@/core/entities/receivable.entity';
import { es } from '@/shared/i18n/es';
import { formatDate, formatDateTime } from '@/shared/utils/date';
import { formatCurrency } from '@/shared/utils/format-currency';
import { fromCents, toCents } from '@/core/value-objects/payment-schedule';
import { useThemeColors } from '@/theme';
import { useAppRouter } from '@/shared/hooks/use-app-router';

const PHOTO_HEIGHT = 200;

/**
 * Receipt of a collection: what, how, and how it went to the documents or installments. The
 * customer gets it by email and WhatsApp on their own once synced (API ADR 0048, 0053).
 */
export default function PaymentDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useAppRouter();
  const colors = useThemeColors();
  const bottomPadding = useBottomScrollPadding();
  const { payment, isLoading } = usePayment(id);
  const { payments: parts } = useReceiptPayments(payment?.receiptId);
  const { receivable } = useReceivable(payment?.receivableId);
  const photo = usePhotoSource(payment?.photoUrl ?? payment?.photoLocalUri);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/(app)/collections'));

  if (isLoading || !payment) {
    return (
      <View className="flex-1 bg-background">
        <ScreenHeader title={es.collections.receipt.title} onBack={goBack} />
        {isLoading ? (
          <View className="gap-3 p-4">
            <Skeleton className="h-32" />
            <Skeleton className="h-48" />
          </View>
        ) : (
          <EmptyState
            icon={<ReceiptText size={32} color={colors.mutedForeground} />}
            title={es.collections.noPayments}
          />
        )}
      </View>
    );
  }

  const method = PAYMENT_METHOD_VISUALS[payment.method];
  const Icon = method.icon;
  const pending = (receivable?.installments ?? []).filter(
    (installment) => ReceivableEntity.remainingOf(installment) > 0,
  );
  // Several documents in one collection (API ADR 0053): the receipt shows all of them.
  const several = parts.length > 1;
  const total = several
    ? fromCents(parts.reduce((sum, part) => sum + toCents(part.amount), 0))
    : payment.amount;
  const first = parts[0];
  const last = parts[parts.length - 1];

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader
        title={es.collections.receipt.title}
        subtitle={payment.customerName ?? undefined}
        onBack={goBack}
      />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: bottomPadding }}>
        <Card className="items-center gap-2 p-5">
          <View className="h-12 w-12 items-center justify-center rounded-2xl bg-muted">
            <Icon size={22} color={colors.foreground} />
          </View>
          <Text className="text-3xl font-bold text-foreground">{formatCurrency(total)}</Text>
          <Text className="text-sm text-muted-foreground">
            {method.label} · {formatDateTime(payment.paidAt)}
          </Text>
          {payment.syncStatus !== 'SYNCED' ? (
            <Badge
              variant={payment.syncStatus === 'REJECTED' ? 'destructive' : 'warning'}
              label={
                payment.syncStatus === 'REJECTED' ? es.orders.rejected : es.orders.pendingNumber
              }
            />
          ) : null}
        </Card>

        <Card className="px-4 py-2">
          <DetailRow label={es.collections.receipt.customer} value={payment.customerName} />
          <DetailRow
            label={es.collections.receipt.document}
            value={
              several
                ? es.collections.balances.documents(parts.length)
                : payment.documentNumber || es.collections.pendingNumber
            }
          />
          {payment.reference ? (
            <DetailRow label={es.collections.receipt.reference} value={payment.reference} />
          ) : null}
          {payment.bankName ? (
            <DetailRow label={es.collections.form.bank} value={payment.bankName} />
          ) : null}
          {payment.checkDate ? (
            <DetailRow
              label={es.collections.form.checkDate}
              value={formatDate(payment.checkDate)}
            />
          ) : null}
          <DetailRow label={es.collections.form.notes} value={payment.notes} isLast />
        </Card>

        <Card className="gap-1 p-4">
          <Text className="text-sm font-semibold text-foreground">
            {es.collections.balances.title}
          </Text>
          {several ? (
            <CollectionSplitView
              rows={parts.map((part) => ({
                key: part.id,
                label: part.documentNumber || es.collections.pendingNumber,
                before: part.balances?.receivableBefore ?? part.amount,
                amount: part.amount,
                after: part.balances?.receivableAfter ?? 0,
              }))}
              total={total}
              customerBefore={first?.balances?.customerBefore ?? null}
              customerAfter={last?.balances?.customerAfter ?? null}
            />
          ) : (
            <PaymentBalancesView
              amount={payment.amount}
              balances={payment.balances}
              allocations={payment.allocations}
            />
          )}
        </Card>

        {receivable && !several ? (
          <Card className="gap-1 p-4">
            <Text className="text-sm font-semibold text-foreground">
              {es.collections.balances.pendingTitle}
            </Text>
            {pending.length === 0 ? (
              <Text className="text-sm text-success">{es.collections.balances.allPaid}</Text>
            ) : (
              pending.map((installment) => (
                <View key={installment.id} className="flex-row items-center justify-between py-1.5">
                  <View>
                    <Text className="text-sm font-medium text-foreground">
                      {es.collections.balances.installment(installment.number)}
                    </Text>
                    <Text className="text-xs text-muted-foreground">
                      {es.collections.balances.dueOn(formatDate(installment.dueDate))}
                    </Text>
                  </View>
                  <Text className="text-sm font-bold text-foreground">
                    {formatCurrency(ReceivableEntity.remainingOf(installment))}
                  </Text>
                </View>
              ))
            )}
          </Card>
        ) : null}

        {photo ? (
          <Image
            source={photo}
            style={{ width: '100%', height: PHOTO_HEIGHT, borderRadius: 16 }}
            contentFit="cover"
            accessibilityLabel={es.collections.form.photo}
          />
        ) : null}
      </ScrollView>
      <BottomEdge />
    </View>
  );
}
