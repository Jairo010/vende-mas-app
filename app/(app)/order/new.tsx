import { useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { FileText, ShoppingCart } from 'lucide-react-native';
import { useActivePromotions } from '@/application/hooks/catalog/use-active-promotions';
import { useCartProducts } from '@/application/hooks/catalog/use-cart-products';
import { useCustomer } from '@/application/hooks/customers/use-customer';
import { useCreateOrder } from '@/application/hooks/orders/use-create-order';
import { useOrder } from '@/application/hooks/orders/use-order';
import { useUpdateOrder } from '@/application/hooks/orders/use-update-order';
import { useVisit } from '@/application/hooks/visits/use-visit';
import { useRouteDays } from '@/application/hooks/route/use-route-days';
import { routeWeekdaysOf } from '@/application/route/route-days';
import { collectionDates } from '@/core/value-objects/collection-calendar';
import type { ProductEntity } from '@/core/entities/product.entity';
import type { SaleVehicle } from '@/core/types/catalog.types';
import { priceOrder } from '@/core/value-objects/order-pricing';
import { ScreenHeader } from '@/presentation/components/common/screen-header';
import { AlertBanner } from '@/presentation/components/feedback/alert-banner';
import { notify } from '@/presentation/components/feedback/toast';
import { Button } from '@/presentation/components/ui/button';
import { KeyboardDoneBar, KeyboardFormScroll } from '@/presentation/components/ui/keyboard-form';
import { Skeleton } from '@/presentation/components/ui/skeleton';
import { StickyFooter } from '@/presentation/components/ui/sticky-footer';
import { OrderCatalog } from '@/presentation/features/orders/order-catalog';
import type { SaleFilters } from '@/presentation/features/orders/sale-filters';
import { OrderCustomerPicker } from '@/presentation/features/orders/order-customer-picker';
import { OrderReview } from '@/presentation/features/orders/order-review';
import {
  defaultPaymentPlan,
  toPaymentPlanInput,
} from '@/presentation/features/orders/payment-plan-picker';
import { CustomerBalanceCard } from '@/presentation/features/collections/customer-balance-card';
import { useCanCollect } from '@/application/hooks/collections/use-can-collect';
import { useCollectionsSettings } from '@/application/hooks/collections/use-collections-settings';
import { useCustomerBalance } from '@/application/hooks/collections/use-customer-balance';
import { es } from '@/shared/i18n/es';
import { toDateKey, toZonedIsoString, zonedInstant, type DateKey } from '@/shared/utils/date';
import { formatCurrency } from '@/shared/utils/format-currency';
import {
  orderDraftKey,
  orderEditKey,
  useOrderDraftStore,
  type OrderDraft,
} from '@/stores/order-draft.store';
import { useVisitDraftStore } from '@/stores/visit-draft.store';
import { useThemeColors } from '@/theme';
import { useAppRouter } from '@/shared/hooks/use-app-router';

type Step = 'customer' | 'catalog' | 'review';

type NewOrderParams = {
  customerId?: string;
  visitId?: string;
  /** Corrects this sale during its visit instead of taking a new one (API ADR 0048). */
  orderId?: string;
};

/** Space the sticky cart footer takes over the catalog list. */
const FOOTER_INSET = 120;

/**
 * Takes an order offline: (customer) → catalog with steppers → review → confirm. The cart
 * is a persisted draft; prices and promotions are estimated with the server's rules. With
 * `orderId` it corrects that sale while its visit is in progress (API ADR 0048).
 */
export default function NewOrderScreen() {
  const router = useAppRouter();
  const colors = useThemeColors();
  const params = useLocalSearchParams<NewOrderParams>();
  const visitId = params.visitId ?? null;

  const [customerId, setCustomerId] = useState<string | null>(params.customerId ?? null);
  const [step, setStep] = useState<Step>(params.customerId ? 'catalog' : 'customer');

  const { customer } = useCustomer(customerId ?? undefined);
  const { visit } = useVisit(visitId ?? undefined);
  const { promotions } = useActivePromotions();
  const { createOrder, isPending: isCreating } = useCreateOrder();
  const { updateOrder, isPending: isUpdating } = useUpdateOrder();
  const isPending = isCreating || isUpdating;
  const editingId = params.orderId ?? null;
  const { order: editing } = useOrder(editingId ?? undefined);

  const key = editingId
    ? orderEditKey(editingId)
    : customerId
      ? orderDraftKey(customerId, visitId)
      : null;
  const draft = useOrderDraftStore((state) => (key ? state.drafts[key] : undefined));
  const setQuantity = useOrderDraftStore((state) => state.setQuantity);
  const updateDraft = useOrderDraftStore((state) => state.updateDraft);
  const clearDraft = useOrderDraftStore((state) => state.clearDraft);
  const seedDraft = useOrderDraftStore((state) => state.seedDraft);
  // The sale being edited starts as it was saved.
  useEffect(() => {
    if (!editing || !key) return;
    seedDraft(key, {
      customerId: editing.customerId,
      visitId: editing.visitId,
      quantities: Object.fromEntries(editing.items.map((item) => [item.productId, item.quantity])),
      notes: editing.notes ?? '',
      deliveryDate: editing.estimatedDeliveryDate ? toDateKey(editing.estimatedDeliveryDate) : null,
      paymentPlan: {
        type: editing.paymentPlan.type,
        installments: editing.paymentPlan.installments,
      },
    });
  }, [editing, key, seedDraft]);
  const updateVisitDraft = useVisitDraftStore((state) => state.updateDraft);
  const quantities = useMemo(() => draft?.quantities ?? {}, [draft]);
  // Catalog filters live here so they survive going to the review and back.
  const [filters, setFilters] = useState<SaleFilters>({});
  const vehicle = useOrderDraftStore((state) => (key ? state.vehicles[key] : undefined)) ?? null;
  const setVehicle = useOrderDraftStore((state) => state.setVehicle);
  const changeVehicle = (next: SaleVehicle | null) => {
    if (key) setVehicle(key, next);
  };

  const productIds = useMemo(() => Object.keys(quantities), [quantities]);
  const { products: cartProducts, isReady: cartReady } = useCartProducts(productIds);

  // Priced cart: active products only; the rest must be removed before confirming.
  const { priced, pricedProducts, unavailable } = useMemo(() => {
    const byId = new Map(cartProducts.map((product) => [product.id, product]));
    const available: ProductEntity[] = [];
    const missing: { productId: string; name: string; quantity: number }[] = [];
    for (const productId of productIds) {
      const product = byId.get(productId);
      if (product?.isActive) available.push(product);
      else if (cartReady) {
        missing.push({ productId, name: product?.name ?? '—', quantity: quantities[productId] });
      }
    }
    return {
      priced: priceOrder(
        available.map((product) => ({ product, quantity: quantities[product.id] })),
        promotions,
        new Date(),
      ),
      pricedProducts: available,
      unavailable: missing,
    };
  }, [cartProducts, cartReady, productIds, quantities, promotions]);

  const itemCount = priced.lines.reduce((sum, line) => sum + line.quantity, 0);
  const { settings } = useCollectionsSettings();
  const { balance } = useCustomerBalance(customerId ?? undefined);
  const canCollect = useCanCollect(customerId ?? undefined, visitId);
  // Credit rule (server setting): overdue installments stop new orders. An edit is the same
  // sale, not a new one.
  const hasOverdue = !editingId && settings.blockOrdersWhenOverdue && balance.overdue > 0;
  // The seller may sell anyway, and the office sees it (API ADR 0070).
  const [acceptedOverdueOf, setAcceptedOverdueOf] = useState<string | null>(null);
  const sellsWithOverdue = hasOverdue && acceptedOverdueOf === customerId;
  const blockedByOverdue = hasOverdue && !sellsWithOverdue;
  const canTakeOrders = (customer?.canTakeOrders() ?? false) && !blockedByOverdue;
  const paymentPlan = draft?.paymentPlan ?? defaultPaymentPlan();
  // Collected from the week after the delivery, on the customer's route day (API ADR 0046).
  const { routeDays } = useRouteDays();
  const routeWeekdays = routeWeekdaysOf(customer?.zoneId, routeDays);
  const firstDueDate = draft?.deliveryDate
    ? (collectionDates(draft.deliveryDate, routeWeekdays, 1)[0] as DateKey)
    : null;
  const [deliveryError, setDeliveryError] = useState<string | undefined>(undefined);

  const changeQuantity = (productId: string, quantity: number) => {
    if (!customerId || !key) return;
    const base: Pick<OrderDraft, 'customerId' | 'visitId'> = { customerId, visitId };
    setQuantity(key, base, productId, Math.max(0, quantity));
  };

  const changeCatalogQuantity = (product: ProductEntity, quantity: number) =>
    changeQuantity(product.id, quantity);

  const back = () => {
    if (step === 'review') setStep('catalog');
    else if (step === 'catalog' && !params.customerId) setStep('customer');
    else router.back();
  };

  const confirm = async () => {
    if (!customerId || !key || priced.lines.length === 0 || unavailable.length > 0) return;
    if (!draft?.deliveryDate) {
      setDeliveryError(es.orders.review.deliveryRequired);
      notify.warning(es.orders.review.deliveryRequired);
      return;
    }
    const input = {
      items: priced.lines.map((line) => ({ productId: line.productId, quantity: line.quantity })),
      estimatedDeliveryDate: toZonedIsoString(zonedInstant(draft.deliveryDate, '12:00')),
      notes: draft?.notes.trim() || undefined,
      paymentPlan: toPaymentPlanInput(paymentPlan),
    };
    if (editingId) {
      try {
        await updateOrder({ id: editingId, input });
        clearDraft(key);
        notify.success(es.orders.edit.saved, es.visits.toasts.queued);
        router.back();
      } catch (error) {
        notify.error(error);
      }
      return;
    }
    try {
      const order = await createOrder({
        customerId,
        visitId: visitId ?? undefined,
        items: priced.lines.map((line) => ({ productId: line.productId, quantity: line.quantity })),
        estimatedDeliveryDate: toZonedIsoString(zonedInstant(draft.deliveryDate, '12:00')),
        notes: draft?.notes.trim() || undefined,
        paymentPlan: toPaymentPlanInput(paymentPlan),
        ...(sellsWithOverdue && { acceptOverdueBalance: true }),
      });
      clearDraft(key);
      // An order visit now has its natural outcome preselected for the check-out.
      if (visit?.type === 'ORDER' && visit.canComplete()) {
        const current = useVisitDraftStore.getState().drafts[visit.id];
        if (!current?.outcome) updateVisitDraft(visit.id, { outcome: 'ORDER_TAKEN' });
      }
      notify.success(es.orders.created, es.visits.toasts.queued);
      router.replace({ pathname: '/(app)/order/[id]', params: { id: order.id } });
    } catch (error) {
      notify.error(error);
    }
  };

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader
        title={
          step === 'review'
            ? es.orders.review.title
            : editingId
              ? es.orders.edit.title
              : es.orders.newTitle
        }
        subtitle={customer?.tradeName}
        onBack={back}
      />

      {step === 'customer' ? (
        <OrderCustomerPicker
          onPick={(picked) => {
            setCustomerId(picked.id);
            setStep('catalog');
          }}
        />
      ) : null}

      {step !== 'customer' && !customer ? (
        <View className="gap-3 p-4">
          <Skeleton className="h-12" />
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
        </View>
      ) : null}

      {step !== 'customer' && customer?.canTakeOrders() && blockedByOverdue ? (
        <View className="gap-3 p-4">
          <AlertBanner
            variant="warning"
            title={es.collections.overdueBlock.title}
            message={es.collections.overdueBlock.description}
          />
          <CustomerBalanceCard
            balance={balance}
            onCollect={
              canCollect
                ? () =>
                    router.push({
                      pathname: '/(app)/payment/new',
                      params: { customerId: customer.id, ...(visitId && { visitId }) },
                    })
                : undefined
            }
          />
          <Button
            testID="order-sell-with-overdue"
            variant="outline"
            onPress={() => setAcceptedOverdueOf(customer.id)}
          >
            {es.collections.overdueBlock.sellAnyway}
          </Button>
        </View>
      ) : null}

      {step !== 'customer' && customer && !customer.canTakeOrders() ? (
        <View className="gap-3 p-4">
          <AlertBanner variant="warning" message={es.orders.onlyActive} />
          {customer.isProspect() ? (
            <Button
              leftIcon={<FileText size={16} color={colors.primaryForeground} />}
              onPress={() =>
                router.push({
                  pathname: '/(app)/customer/[id]/billing',
                  params: { id: customer.id },
                })
              }
            >
              {es.visits.actions.completeBilling}
            </Button>
          ) : null}
        </View>
      ) : null}

      {step === 'catalog' && canTakeOrders ? (
        <>
          <OrderCatalog
            quantities={quantities}
            onChangeQuantity={changeCatalogQuantity}
            promotions={promotions}
            customerId={customer?.id}
            customerName={customer?.tradeName}
            filters={filters}
            onChangeFilters={setFilters}
            vehicle={vehicle}
            onChangeVehicle={changeVehicle}
            bottomInset={FOOTER_INSET}
          />
          <StickyFooter>
            <View className="mb-3 flex-row items-center justify-between">
              <View className="flex-row items-center">
                <ShoppingCart size={18} color={colors.foreground} />
                <Text className="ml-2 text-sm text-muted-foreground">
                  {itemCount > 0 ? `${itemCount} ${es.orders.items}` : es.orders.cart.empty}
                </Text>
              </View>
              <Text className="text-lg font-bold text-foreground">
                {formatCurrency(priced.totals.total)}
              </Text>
            </View>
            <Button
              testID="order-review"
              disabled={itemCount === 0 && unavailable.length === 0}
              onPress={() => setStep('review')}
            >
              {es.orders.cart.review}
            </Button>
          </StickyFooter>
        </>
      ) : null}

      {step === 'review' && canTakeOrders ? (
        <View className="flex-1">
          <KeyboardFormScroll contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
            {sellsWithOverdue ? (
              <AlertBanner
                variant="warning"
                title={es.collections.overdueBlock.title}
                message={es.collections.overdueBlock.accepted(formatCurrency(balance.overdue))}
                className="mb-4"
              />
            ) : null}
            <OrderReview
              priced={priced}
              products={pricedProducts}
              unavailable={unavailable}
              onChangeQuantity={changeQuantity}
              deliveryDate={draft?.deliveryDate ?? null}
              onChangeDeliveryDate={(date) => {
                setDeliveryError(undefined);
                if (key) updateDraft(key, { deliveryDate: date });
              }}
              notes={draft?.notes ?? ''}
              onChangeNotes={(notes) => key && updateDraft(key, { notes })}
              paymentPlan={paymentPlan}
              onChangePaymentPlan={(plan) => key && updateDraft(key, { paymentPlan: plan })}
              firstDueDate={firstDueDate}
              provisionalDates={routeWeekdays.length === 0}
              deliveryError={deliveryError}
            />
          </KeyboardFormScroll>
          <StickyFooter>
            <View className="flex-row gap-2">
              <Button variant="outline" className="flex-1" onPress={() => setStep('catalog')}>
                {es.orders.review.backToCatalog}
              </Button>
              <Button
                testID="order-confirm"
                className="flex-1"
                isLoading={isPending}
                disabled={priced.lines.length === 0 || unavailable.length > 0}
                onPress={() => void confirm()}
              >
                {editingId ? es.orders.edit.confirm : es.orders.review.confirm}
              </Button>
            </View>
          </StickyFooter>
        </View>
      ) : null}
      <KeyboardDoneBar />
    </View>
  );
}
