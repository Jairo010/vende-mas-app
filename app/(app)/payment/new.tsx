import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { HandCoins } from 'lucide-react-native';
import { useCollectionsSettings } from '@/application/hooks/collections/use-collections-settings';
import { useReceivables } from '@/application/hooks/collections/use-receivables';
import { useRegisterPayment } from '@/application/hooks/collections/use-register-payment';
import { useCustomer } from '@/application/hooks/customers/use-customer';
import { useStorePhotoCapture } from '@/application/hooks/device/use-store-photo-capture';
import { useVisit } from '@/application/hooks/visits/use-visit';
import type { PaymentFormData } from '@/application/schemas/payment.schema';
import type { ReceivableEntity } from '@/core/entities/receivable.entity';
import { splitCollection, type CollectionPart } from '@/core/value-objects/collection-split';
import { fromCents, toCents } from '@/core/value-objects/payment-schedule';
import { ScreenHeader } from '@/presentation/components/common/screen-header';
import { BottomEdge, useBottomScrollPadding } from '@/presentation/components/ui/bottom-edge';
import { notify } from '@/presentation/components/feedback/toast';
import { EmptyState } from '@/presentation/components/ui/empty-state';
import { KeyboardDoneBar, KeyboardFormScroll } from '@/presentation/components/ui/keyboard-form';
import { Skeleton } from '@/presentation/components/ui/skeleton';
import { PaymentForm, type PaymentTarget } from '@/presentation/features/collections/payment-form';
import { es } from '@/shared/i18n/es';
import { zonedInstant } from '@/shared/utils/date';
import { useVisitDraftStore } from '@/stores/visit-draft.store';
import { useThemeColors } from '@/theme';
import { useAppRouter } from '@/shared/hooks/use-app-router';
import { usePermissionGate } from '@/presentation/features/permissions/use-permission-gate';

type NewPaymentParams = {
  customerId: string;
  visitId?: string;
  receivableId?: string;
};

/** Local time stored for a check date (only the day matters). */
const CHECK_DATE_TIME = '12:00';

/**
 * Registers money collected from a customer (offline): for all their documents, the one due
 * first first (API ADR 0053), or for one chosen; the amount and the method. Inside a collection
 * visit it also suggests the visit outcome.
 */
export default function NewPaymentScreen() {
  const router = useAppRouter();
  const colors = useThemeColors();
  const bottomPadding = useBottomScrollPadding();
  const params = useLocalSearchParams<NewPaymentParams>();
  const { customer } = useCustomer(params.customerId);
  const { visit } = useVisit(params.visitId);
  const { settings } = useCollectionsSettings();
  const filter = useMemo(
    () => ({ customerId: params.customerId, onlyOpen: true }),
    [params.customerId],
  );
  const { receivables, isLoading } = useReceivables(filter, Boolean(params.customerId));
  const { registerPayment, isPending } = useRegisterPayment();
  const photo = useStorePhotoCapture();
  const allowedTo = usePermissionGate();
  const updateVisitDraft = useVisitDraftStore((state) => state.updateDraft);

  const [selectedId, setSelectedId] = useState<string | null>(params.receivableId ?? null);
  // Opened from one document: that one. Otherwise the customer's whole debt.
  const [target, setTarget] = useState<PaymentTarget>(params.receivableId ? 'ONE' : 'ALL');
  const all = target === 'ALL' && receivables.length > 1;
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const photoRef = useRef<string | null>(null);
  const savedRef = useRef(false);

  const overdueOf = useCallback(
    (receivable: ReceivableEntity) =>
      receivable.overdueAmount(new Date(), settings.overdueGraceDays),
    [settings.overdueGraceDays],
  );

  // By default the oldest overdue document, otherwise the oldest open one.
  const receivableId =
    selectedId && receivables.some((item) => item.id === selectedId)
      ? selectedId
      : ((receivables.find((item) => overdueOf(item) > 0) ?? receivables[0])?.id ?? '');

  // A receipt photo that was never saved with a payment is deleted when leaving.
  const { discard } = photo;
  useEffect(() => {
    photoRef.current = photoUri;
  }, [photoUri]);
  useEffect(
    () => () => {
      if (!savedRef.current && photoRef.current) discard(photoRef.current);
    },
    [discard],
  );

  const takePhoto = async () => {
    if (!(await allowedTo('camera', 'photo'))) return;
    try {
      const uri = await photo.capture();
      if (!uri) return;
      if (photoUri) photo.discard(photoUri);
      setPhotoUri(uri);
    } catch (error) {
      notify.error(error);
    }
  };

  /** Where the money goes: split across the documents, or the one chosen. */
  const partsOf = (amount: number): CollectionPart[] => {
    if (all) return splitCollection(receivables, amount);
    const selected = receivables.find((item) => item.id === receivableId);
    return selected ? [{ receivable: selected, amount }] : [];
  };

  /** Outcome of a collection visit from what is still overdue after this payment. */
  const suggestVisitOutcome = (amount: number) => {
    if (!visit || visit.type !== 'COLLECTION' || !visit.canComplete()) return;
    if (useVisitDraftStore.getState().drafts[visit.id]?.outcome) return;
    const overdueBefore = receivables.reduce((sum, item) => sum + toCents(overdueOf(item)), 0);
    const covered = partsOf(amount).reduce(
      (sum, part) => sum + Math.min(toCents(part.amount), toCents(overdueOf(part.receivable))),
      0,
    );
    updateVisitDraft(visit.id, {
      outcome: fromCents(overdueBefore - covered) <= 0 ? 'COLLECTED' : 'PARTIALLY_COLLECTED',
    });
  };

  const submit = async (data: PaymentFormData & { amountValue: number }) => {
    try {
      const payment = await registerPayment({
        ...(all ? { customerId: params.customerId } : { receivableId }),
        amount: data.amountValue,
        method: data.method,
        reference: data.reference || undefined,
        bankName: data.bankName || undefined,
        checkDate: data.checkDate
          ? zonedInstant(data.checkDate, CHECK_DATE_TIME).toISOString()
          : undefined,
        photoLocalUri: photoUri ?? undefined,
        notes: data.notes || undefined,
        visitId: params.visitId,
      });
      savedRef.current = true;
      suggestVisitOutcome(data.amountValue);
      notify.success(es.collections.registered, es.visits.toasts.queued);
      router.replace({ pathname: '/(app)/payment/[id]', params: { id: payment.id } });
    } catch (error) {
      notify.error(error);
    }
  };

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader
        title={es.collections.register}
        subtitle={customer?.tradeName}
        onBack={() => router.back()}
      />
      {isLoading ? (
        <View className="gap-3 p-4">
          <Skeleton className="h-24" />
          <Skeleton className="h-40" />
        </View>
      ) : receivables.length === 0 ? (
        <EmptyState
          icon={<HandCoins size={32} color={colors.mutedForeground} />}
          title={es.collections.noDebt}
          description={es.collections.noReceivables}
        />
      ) : (
        <View className="flex-1">
          <KeyboardFormScroll contentContainerStyle={{ padding: 16, paddingBottom: bottomPadding }}>
            <PaymentForm
              receivables={receivables}
              target={target}
              onChangeTarget={setTarget}
              receivableId={receivableId}
              onChangeReceivable={setSelectedId}
              overdueOf={overdueOf}
              photoUri={photoUri}
              onTakePhoto={() => void takePhoto()}
              isCapturingPhoto={photo.isCapturing}
              onSubmit={submit}
              isSubmitting={isPending}
            />
          </KeyboardFormScroll>
        </View>
      )}
      <BottomEdge />
      <KeyboardDoneBar />
    </View>
  );
}
