import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { HandCoins } from 'lucide-react-native';
import { useCollectionsSettings } from '@/application/hooks/collections/use-collections-settings';
import { useCustomerBalance } from '@/application/hooks/collections/use-customer-balance';
import { useReceivables } from '@/application/hooks/collections/use-receivables';
import { useRegisterPayment } from '@/application/hooks/collections/use-register-payment';
import { useCustomer } from '@/application/hooks/customers/use-customer';
import { useStorePhotoCapture } from '@/application/hooks/device/use-store-photo-capture';
import { useVisit } from '@/application/hooks/visits/use-visit';
import type { PaymentFormData } from '@/application/schemas/payment.schema';
import type { ReceivableEntity } from '@/core/entities/receivable.entity';
import {
  METHODS_REQUIRING_BANK,
  METHODS_REQUIRING_PHOTO,
  METHODS_REQUIRING_REFERENCE,
  METHODS_WITH_PHOTO,
  type PaymentMethod,
} from '@/core/types/collection.types';
import { splitCollection } from '@/core/value-objects/collection-split';
import { fromCents, toCents } from '@/core/value-objects/payment-schedule';
import { ScreenHeader } from '@/presentation/components/common/screen-header';
import { BottomEdge, useBottomScrollPadding } from '@/presentation/components/ui/bottom-edge';
import { notify } from '@/presentation/components/feedback/toast';
import { EmptyState } from '@/presentation/components/ui/empty-state';
import { KeyboardDoneBar, KeyboardFormScroll } from '@/presentation/components/ui/keyboard-form';
import { CardsSkeleton } from '@/presentation/components/ui/skeletons';
import { BillingDifferenceNotice } from '@/presentation/features/collections/billing-difference-notice';
import { PaymentForm } from '@/presentation/features/collections/payment-form';
import { es } from '@/shared/i18n/es';
import { zonedInstant } from '@/shared/utils/date';
import { useVisitDraftStore } from '@/stores/visit-draft.store';
import { useThemeColors } from '@/theme';
import { useAppRouter } from '@/shared/hooks/use-app-router';
import { usePermissionGate } from '@/presentation/features/permissions/use-permission-gate';

type NewPaymentParams = {
  customerId: string;
  visitId?: string;
};

/** Local time stored for a check date (only the day matters). */
const CHECK_DATE_TIME = '12:00';

/**
 * Registers money collected from a customer (offline): the amount and the method. It settles
 * their oldest document first and goes on with the next (app ADR 0033). Inside a collection visit
 * it also suggests the visit outcome. With a transfer chosen there is no way out without its photo
 * (app ADR 0034), unless the method is changed.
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
    // Outside a visit, only what this seller is in charge of (API ADR 0065).
    () => ({ customerId: params.customerId, onlyOpen: true, collectable: !params.visitId }),
    [params.customerId, params.visitId],
  );
  const { receivables, isLoading } = useReceivables(filter, Boolean(params.customerId));
  const { balance } = useCustomerBalance(params.customerId);
  const { registerPayment, isPending } = useRegisterPayment();
  const photo = useStorePhotoCapture();
  const allowedTo = usePermissionGate();
  const updateVisitDraft = useVisitDraftStore((state) => state.updateDraft);

  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const photoRef = useRef<string | null>(null);
  const savedRef = useRef(false);
  const [method, setMethod] = useState<PaymentMethod>('CASH');
  const holdsSeller = METHODS_REQUIRING_PHOTO.includes(method) && !photoUri;

  const warnPhoto = () =>
    notify.warning(es.collections.validation.photoRequired, es.collections.form.photoHold);
  useEffect(() => {
    if (!holdsSeller) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      warnPhoto();
      return true;
    });
    return () => subscription.remove();
  }, [holdsSeller]);

  const overdueOf = useCallback(
    (receivable: ReceivableEntity) =>
      receivable.overdueAmount(new Date(), settings.overdueGraceDays),
    [settings.overdueGraceDays],
  );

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

  const addPhoto = async (source: 'capture' | 'pick') => {
    // The system gallery asks for no permission.
    if (source === 'capture' && !(await allowedTo('camera', 'photo'))) return;
    try {
      const uri = await photo[source]();
      if (!uri) return;
      if (photoUri) photo.discard(photoUri);
      setPhotoUri(uri);
    } catch (error) {
      notify.error(error);
    }
  };

  /** Outcome of a collection visit from what is still overdue after this payment. */
  const suggestVisitOutcome = (amount: number) => {
    if (!visit || visit.type !== 'COLLECTION' || !visit.canComplete()) return;
    if (useVisitDraftStore.getState().drafts[visit.id]?.outcome) return;
    const overdueBefore = receivables.reduce((sum, item) => sum + toCents(overdueOf(item)), 0);
    const covered = splitCollection(receivables, amount).reduce(
      (sum, part) => sum + Math.min(toCents(part.amount), toCents(overdueOf(part.receivable))),
      0,
    );
    updateVisitDraft(visit.id, {
      outcome: fromCents(overdueBefore - covered) <= 0 ? 'COLLECTED' : 'PARTIALLY_COLLECTED',
    });
  };

  const submit = async (data: PaymentFormData & { amountValue: number }) => {
    // A photo taken before changing to cash is not part of this payment.
    const keepsPhoto = METHODS_WITH_PHOTO.includes(data.method);
    const [only, ...others] = receivables;
    try {
      const payment = await registerPayment({
        ...(only && others.length === 0
          ? { receivableId: only.id }
          : { customerId: params.customerId }),
        amount: data.amountValue,
        method: data.method,
        // Typed for a check before changing the method: not part of this payment either.
        reference:
          (METHODS_REQUIRING_REFERENCE.includes(data.method) && data.reference) || undefined,
        bankName: (METHODS_REQUIRING_BANK.includes(data.method) && data.bankName) || undefined,
        checkDate: data.checkDate
          ? zonedInstant(data.checkDate, CHECK_DATE_TIME).toISOString()
          : undefined,
        photoLocalUri: (keepsPhoto && photoUri) || undefined,
        notes: data.notes || undefined,
        visitId: params.visitId,
      });
      savedRef.current = keepsPhoto;
      suggestVisitOutcome(data.amountValue);
      notify.success(es.collections.registered, es.visits.toasts.queued);
      router.replace({ pathname: '/(app)/payment/[id]', params: { id: payment.id } });
    } catch (error) {
      notify.error(error);
    }
  };

  return (
    <View className="flex-1 bg-background">
      {/* iOS: no swipe down either while the photo is missing. */}
      <Stack.Screen options={{ gestureEnabled: !holdsSeller }} />
      <ScreenHeader
        title={es.collections.register}
        subtitle={customer?.tradeName}
        onBack={holdsSeller ? warnPhoto : () => router.back()}
      />
      {isLoading ? (
        <View className="p-4">
          <CardsSkeleton cards={[1, 4]} />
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
            <View className="mb-4">
              <BillingDifferenceNotice difference={balance.billingDifference} />
            </View>
            <PaymentForm
              receivables={receivables}
              overdueOf={overdueOf}
              photoUri={photoUri}
              onTakePhoto={() => void addPhoto('capture')}
              onPickPhoto={() => void addPhoto('pick')}
              onChangeMethod={setMethod}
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
