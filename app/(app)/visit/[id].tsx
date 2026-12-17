import { useEffect, useMemo, useState } from 'react';
import { BackHandler, Text, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import {
  CalendarClock,
  CalendarPlus,
  CalendarX,
  LogIn,
  LogOut,
  Hourglass,
  UserX,
  XCircle,
} from 'lucide-react-native';
import { useAuthSession } from '@/application/hooks/auth/use-auth-session';
import { useCustomer } from '@/application/hooks/customers/use-customer';
import { useStorePhotoCapture } from '@/application/hooks/device/use-store-photo-capture';
import { useOrders } from '@/application/hooks/orders/use-orders';
import { useCustomerVisits } from '@/application/hooks/visits/use-customer-visits';
import { useCancelVisit } from '@/application/hooks/visits/use-cancel-visit';
import { usePostponeVisit } from '@/application/hooks/visits/use-postpone-visit';
import { useRemoveCustomer } from '@/application/hooks/visits/use-remove-customer';
import { useCheckInVisit } from '@/application/hooks/visits/use-check-in-visit';
import { useCheckOutVisit } from '@/application/hooks/visits/use-check-out-visit';
import { useRescheduleVisit } from '@/application/hooks/visits/use-reschedule-visit';
import { useVisit } from '@/application/hooks/visits/use-visit';
import { useVisitInProgress } from '@/application/hooks/visits/use-visit-in-progress';
import { VisitEntity } from '@/core/entities/visit.entity';
import { VisitAlreadyInProgressError } from '@/core/errors/visit.errors';
import {
  hasValidVisitNotes,
  losesCustomer,
  type CustomerLoss,
  type VisitFailureReason,
  type VisitOutcome,
} from '@/core/types/visit.types';
import { DetailRow } from '@/presentation/components/common/detail-row';
import { ScreenHeader } from '@/presentation/components/common/screen-header';
import { BottomEdge, useBottomScrollPadding } from '@/presentation/components/ui/bottom-edge';
import { AlertBanner } from '@/presentation/components/feedback/alert-banner';
import { notify } from '@/presentation/components/feedback/toast';
import { Button } from '@/presentation/components/ui/button';
import { Card } from '@/presentation/components/ui/card';
import { EmptyState } from '@/presentation/components/ui/empty-state';
import { KeyboardDoneBar, KeyboardFormScroll } from '@/presentation/components/ui/keyboard-form';
import { DetailSkeleton } from '@/presentation/components/ui/skeletons';
import { StickyFooter } from '@/presentation/components/ui/sticky-footer';
import { usePermissionGate } from '@/presentation/features/permissions/use-permission-gate';
import { OpenReceivables } from '@/presentation/features/collections/open-receivables';
import { CancelVisitSheet } from '@/presentation/features/visits/cancel-visit-sheet';
import { PostponeVisitSheet } from '@/presentation/features/visits/postpone-visit-sheet';
import { CheckpointCard } from '@/presentation/features/visits/checkpoint-card';
import { LoseCustomerSheet } from '@/presentation/features/visits/lose-customer-sheet';
import { RescheduleVisitSheet } from '@/presentation/features/visits/reschedule-visit-sheet';
import { VisitHeaderCard } from '@/presentation/features/visits/visit-header-card';
import { VisitOrdersCard } from '@/presentation/features/visits/visit-orders-card';
import { VisitSteps } from '@/presentation/features/visits/visit-steps';
import {
  VisitWorkPanel,
  type VisitWorkErrors,
} from '@/presentation/features/visits/visit-work-panel';
import { useNow } from '@/shared/hooks/use-now';
import { formatDate, formatDayLabel, toDateKey, todayKey } from '@/shared/utils/date';
import { followUpNeed, suggestNextVisitType } from '@/core/value-objects/next-visit';
import { useReceivables } from '@/application/hooks/collections/use-receivables';
import { es } from '@/shared/i18n/es';
import { EMPTY_VISIT_DRAFT, useVisitDraftStore } from '@/stores/visit-draft.store';
import { useThemeColors } from '@/theme';
import { useAppRouter } from '@/shared/hooks/use-app-router';

type OpenSheet = 'reschedule' | 'cancel' | 'postpone' | 'lose' | 'remove' | null;

/**
 * The visit, step by step: check-in (GPS) → work by type (photo, outcome, order, notes) →
 * check-out (GPS) → schedule the next one. Everything is written locally (offline-first).
 * A finished visit holds the seller until the next one is scheduled, unless the customer is no
 * longer interested (app ADR 0015).
 */
export default function VisitScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useAppRouter();
  const colors = useThemeColors();
  const bottomPadding = useBottomScrollPadding();
  const now = useNow();
  const { user, isAdmin, isSupervisor, canSeeLocationTracking } = useAuthSession();

  const { visit, isLoading } = useVisit(id);
  const { customer } = useCustomer(visit?.customerId);
  const { visit: inProgress } = useVisitInProgress();
  const ordersFilter = useMemo(() => ({ visitId: id }), [id]);
  const { orders } = useOrders(ordersFilter);

  const storedDraft = useVisitDraftStore((state) => (id ? state.drafts[id] : undefined));
  // Merged over the empty one: a draft saved by an older version lacks the newer fields.
  const draft = { ...EMPTY_VISIT_DRAFT, ...storedDraft };
  const updateDraft = useVisitDraftStore((state) => state.updateDraft);
  const clearDraft = useVisitDraftStore((state) => state.clearDraft);
  const pendingFollowUpId = useVisitDraftStore((state) => state.pendingFollowUpId);
  const requireFollowUp = useVisitDraftStore((state) => state.requireFollowUp);

  const { checkIn, isPending: isCheckingIn, isLocating: isLocatingIn } = useCheckInVisit();
  const { checkOut, isPending: isCheckingOut, isLocating: isLocatingOut } = useCheckOutVisit();
  const { rescheduleVisit, isPending: isRescheduling } = useRescheduleVisit();
  const { cancelVisit, isPending: isCancelling } = useCancelVisit();
  const { removeCustomer, isPending: isRemovingCustomer } = useRemoveCustomer();
  const { postponeVisit, isPending: isPostponing } = usePostponeVisit();
  const { visits: customerVisits } = useCustomerVisits(visit?.customerId);
  const photo = useStorePhotoCapture();
  const allowedTo = usePermissionGate();
  const receivablesFilter = useMemo(
    () => ({ customerId: visit?.customerId, onlyOpen: true }),
    [visit?.customerId],
  );
  const { receivables: openReceivables } = useReceivables(
    receivablesFilter,
    Boolean(visit?.customerId),
  );

  const [openSheet, setOpenSheet] = useState<OpenSheet>(null);
  const [showErrors, setShowErrors] = useState(false);

  // No way out but scheduling the next visit: the Android back button does nothing.
  const holdsSeller = Boolean(
    visit &&
    visit.id === pendingFollowUpId &&
    visit.status === 'COMPLETED' &&
    // Deactivated since: there is no next visit to schedule.
    !customer?.lost,
  );
  useEffect(() => {
    if (!holdsSeller) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => subscription.remove();
  }, [holdsSeller]);

  const goBack = () =>
    router.canGoBack() ? router.back() : router.replace('/(app)/(tabs)/agenda');

  if (isLoading || !visit) {
    return (
      <View className="flex-1 bg-background">
        <ScreenHeader title={es.visits.detailTitle} onBack={goBack} />
        {isLoading ? (
          <DetailSkeleton cards={[2, 4]} />
        ) : (
          <EmptyState
            icon={<CalendarX size={32} color={colors.mutedForeground} />}
            title={es.visits.notFound}
          />
        )}
      </View>
    );
  }

  const isMine = visit.isAssignedTo(user?.id);
  // Started on its own day only; an older one is overdue and is rescheduled first (ADR 0048).
  const today = todayKey(now);
  const startsToday = visit.canStartOn(today, toDateKey);
  const overdue = visit.isOverdueOn(today, toDateKey);
  const canManage = isMine || isAdmin || isSupervisor;
  const customerIsActive = (customer?.status ?? visit.customer?.status) === 'ACTIVE';
  const currentStorePhotoUrl =
    customer?.storePhotoUrl ??
    customer?.storePhotoLocalUri ??
    visit.customer?.storePhotoUrl ??
    null;
  // Sold already: no second sale, nor leaving the visit for later by accident (app ADR 0025).
  const hasSale = orders.some((order) => order.isStanding());
  const photoRequired = visit.needsStorePhoto(Boolean(currentStorePhotoUrl));

  const errors: VisitWorkErrors = {};
  if (!draft.outcome) errors.outcome = es.visits.validation.outcomeRequired;
  if (visit.type === 'OPPORTUNITY' && photoRequired && !draft.photoUri) {
    errors.photo = es.visits.validation.photoRequired;
  }
  if (!hasValidVisitNotes(draft.notes)) errors.notes = es.visits.validation.notesRequired;
  const failureReasons = draft.outcome ? VisitEntity.failureReasonsFor(draft.outcome) : null;
  if (failureReasons && !draft.failureReason) {
    errors.failureReason = es.visits.validation.reasonRequired;
  }
  const billingMissing =
    draft.outcome !== null &&
    VisitEntity.outcomeRequiresActiveCustomer(draft.outcome) &&
    !customerIsActive;

  const openBilling = () =>
    router.push({ pathname: '/(app)/customer/[id]/billing', params: { id: visit.customerId } });

  const openOrder = () =>
    router.push({
      pathname: '/(app)/order/new',
      params: { visitId: visit.id, customerId: visit.customerId },
    });

  const openSale = (order: { id: string }) =>
    router.push({ pathname: '/(app)/order/[id]', params: { id: order.id } });

  const collect = () =>
    router.push({
      pathname: '/(app)/payment/new',
      params: {
        customerId: visit.customerId,
        visitId: visit.id,
      },
    });

  const openPayment = (payment: { id: string }) =>
    router.push({ pathname: '/(app)/payment/[id]', params: { id: payment.id } });

  const scheduleNext = (closed: VisitEntity = visit) =>
    router.push({
      pathname: '/(app)/visit/new',
      params: {
        customerId: closed.customerId,
        type: suggestNextVisitType(closed.type),
        parentVisitId: closed.id,
      },
    });

  const start = async () => {
    if (inProgress && inProgress.id !== visit.id) {
      notify.error(new VisitAlreadyInProgressError(inProgress.id));
      return;
    }
    if (!(await allowedTo('location', 'startVisit'))) return;
    try {
      const { reading } = await checkIn(visit.id);
      if (reading.ok || !canSeeLocationTracking) notify.success(es.visits.toasts.started);
      else notify.warning(es.visits.toasts.started, es.visits.gps.failures[reading.reason]);
    } catch (error) {
      notify.error(error);
    }
  };

  const finish = async () => {
    setShowErrors(true);
    if (!draft.outcome || errors.photo || errors.notes || errors.failureReason) {
      // The field at fault may be out of view: the footer button is far from them.
      notify.warning(es.visits.validation.incomplete);
      return;
    }
    if (billingMissing) {
      notify.warning(es.visits.validation.billingRequired);
      return;
    }
    if (losesCustomer(draft.failureReason)) {
      setOpenSheet('lose');
      return;
    }
    await complete();
  };

  const complete = async (loss?: CustomerLoss) => {
    if (!draft.outcome) return;
    const lost = losesCustomer(draft.failureReason);
    if (!(await allowedTo('location', 'finishVisit'))) return;
    try {
      const { visit: closed, reading } = await checkOut(visit.id, {
        outcome: draft.outcome,
        notes: draft.notes.trim(),
        failureReason: draft.failureReason ?? undefined,
        photoLocalUri: draft.photoUri ?? undefined,
        lost: lost ? loss : undefined,
      });
      clearDraft(visit.id);
      setShowErrors(false);
      setOpenSheet(null);
      if (lost) notify.success(es.visits.toasts.completed, es.visits.toasts.lost);
      else if (reading.ok || !canSeeLocationTracking) {
        notify.success(es.visits.toasts.completed, es.visits.toasts.queued);
      } else notify.warning(es.visits.toasts.completed, es.visits.gps.failures[reading.reason]);
      // A sale brings its collection tasks, and money still owed has one ahead (app ADR 0022).
      const need = followUpNeed({
        type: closed.type,
        outcome: closed.outcome,
        lost,
        ordersTaken: orders.length,
        owes: openReceivables.some((receivable) => receivable.isOpen()),
        otherPendingCollections: customerVisits.filter(
          (other) =>
            other.id !== closed.id &&
            other.type === 'COLLECTION' &&
            (other.status === 'SCHEDULED' || other.status === 'IN_PROGRESS'),
        ).length,
      });
      if (need === 'AUTO_COLLECTION') notify.success(es.visits.followUp.autoCollection);
      if (need === 'ASK') {
        // Kept until the next visit is saved: closing the app does not skip it.
        requireFollowUp(closed.id);
        scheduleNext(closed);
      } else {
        goBack();
      }
    } catch (error) {
      notify.error(error);
    }
  };

  const takePhoto = async () => {
    if (!(await allowedTo('camera', 'photo'))) return;
    try {
      const uri = await photo.capture();
      if (!uri) return;
      if (draft.photoUri) photo.discard(draft.photoUri);
      updateDraft(visit.id, { photoUri: uri });
    } catch (error) {
      notify.error(error);
    }
  };

  const replacement = visit.replacedBy;

  const reschedule = async (scheduledAt: string, hasScheduledTime: boolean) => {
    try {
      await rescheduleVisit({ id: visit.id, scheduledAt, hasScheduledTime });
      setOpenSheet(null);
      notify.success(
        es.visits.toasts.rescheduled,
        es.visits.toasts.rescheduledTo(formatDayLabel(toDateKey(scheduledAt))),
      );
      // Back to the other tasks: the day it left shows it as rescheduled (app ADR 0033).
      goBack();
    } catch (error) {
      notify.error(error);
    }
  };

  const cancel = async (failureReason: VisitFailureReason, notes: string) => {
    try {
      await cancelVisit({ id: visit.id, failureReason, reason: notes });
      if (draft.photoUri) photo.discard(draft.photoUri);
      clearDraft(visit.id);
      setOpenSheet(null);
      notify.success(es.visits.toasts.cancelled);
    } catch (error) {
      notify.error(error);
    }
  };

  const remove = async (loss: CustomerLoss) => {
    try {
      await removeCustomer({ visitId: visit.id, ...loss });
      if (draft.photoUri) photo.discard(draft.photoUri);
      clearDraft(visit.id);
      setOpenSheet(null);
      notify.success(es.visits.toasts.customerRemoved, es.visits.toasts.lost);
    } catch (error) {
      notify.error(error);
    }
  };

  // The draft stays: what the seller wrote or photographed is still there on coming back.
  const postpone = async (notes?: string, returnAt?: string) => {
    try {
      await postponeVisit({ id: visit.id, notes, returnAt });
      setOpenSheet(null);
      notify.success(es.visits.toasts.postponed);
    } catch (error) {
      notify.error(error);
    }
  };

  const footer = (() => {
    if (!isMine) return null;
    if (visit.canStart() && !startsToday) {
      return overdue ? (
        <Button
          testID="visit-reschedule-overdue"
          size="lg"
          leftIcon={<CalendarClock size={18} color={colors.primaryForeground} />}
          onPress={() => setOpenSheet('reschedule')}
        >
          {es.visits.day.rescheduleOverdue}
        </Button>
      ) : null;
    }
    if (visit.canStart()) {
      return (
        <Button
          testID="visit-start"
          size="lg"
          isLoading={isCheckingIn}
          leftIcon={<LogIn size={18} color={colors.primaryForeground} />}
          onPress={() => void start()}
        >
          {isLocatingIn && canSeeLocationTracking
            ? es.visits.gps.capturing
            : es.visits.actions.start}
        </Button>
      );
    }
    if (visit.canComplete()) {
      return (
        <Button
          testID="visit-finish"
          size="lg"
          isLoading={isCheckingOut}
          leftIcon={<LogOut size={18} color={colors.primaryForeground} />}
          onPress={() => void finish()}
        >
          {isLocatingOut && canSeeLocationTracking
            ? es.visits.gps.capturing
            : es.visits.actions.finish}
        </Button>
      );
    }
    return null;
  })();

  return (
    <View className="flex-1 bg-background">
      {/* iOS: no swipe back either while the next visit is missing. */}
      <Stack.Screen options={{ gestureEnabled: !holdsSeller }} />
      <ScreenHeader
        title={es.visits.detailTitle}
        subtitle={visit.customer?.tradeName}
        onBack={holdsSeller ? undefined : goBack}
      />

      <View className="flex-1">
        <KeyboardFormScroll
          contentContainerStyle={{
            padding: 16,
            gap: 16,
            paddingBottom: footer ? 32 : bottomPadding,
          }}
        >
          {visit.status !== 'CANCELLED' && !visit.isReplaced() ? (
            <Card className="px-4 py-3">
              <VisitSteps status={visit.status} />
            </Card>
          ) : null}

          <VisitHeaderCard visit={visit} showSeller={!isMine} />

          {!isMine && !visit.isClosed() ? (
            <AlertBanner variant="info" message={es.visits.readOnly} />
          ) : null}

          {visit.canStart() && !startsToday ? (
            <AlertBanner
              variant={overdue ? 'warning' : 'info'}
              title={overdue ? es.visits.day.overdueBadge : undefined}
              message={
                overdue
                  ? es.visits.day.overdue(formatDate(visit.scheduledAt))
                  : es.visits.day.notYet(formatDate(visit.scheduledAt))
              }
            />
          ) : null}

          {visit.status === 'SCHEDULED' && visit.isPostponedOn(today, toDateKey) ? (
            <AlertBanner variant="info" message={es.visits.postpone.leftForLater} />
          ) : null}

          {visit.status === 'SCHEDULED' && visit.notes ? (
            <Card className="p-4">
              <Text className="mb-1 text-sm text-muted-foreground">{es.visits.fields.notes}</Text>
              <Text className="text-sm text-foreground">{visit.notes}</Text>
            </Card>
          ) : null}

          {/* One task collects everything the customer owes (API ADR 0067). */}
          {visit.status === 'SCHEDULED' && visit.type === 'COLLECTION' ? (
            <OpenReceivables customerId={visit.customerId} />
          ) : null}

          {visit.start ? (
            <CheckpointCard
              kind="checkIn"
              checkpoint={visit.start}
              distanceToCustomerMeters={visit.distanceToCustomerMeters}
              minutes={visit.status === 'IN_PROGRESS' ? visit.elapsedMinutes(now) : null}
              showLocation={canSeeLocationTracking}
            />
          ) : null}

          {visit.status === 'IN_PROGRESS' && isMine ? (
            <VisitWorkPanel
              visit={visit}
              draft={draft}
              customerIsActive={customerIsActive}
              currentStorePhotoUrl={currentStorePhotoUrl}
              photoRequired={photoRequired}
              orders={orders}
              errors={showErrors ? errors : {}}
              isCapturingPhoto={photo.isCapturing}
              onChangeOutcome={(outcome: VisitOutcome) => {
                // A reason chosen for another outcome may not apply to this one.
                const allowed = VisitEntity.failureReasonsFor(outcome);
                const kept =
                  draft.failureReason && allowed?.includes(draft.failureReason)
                    ? draft.failureReason
                    : null;
                updateDraft(visit.id, { outcome, failureReason: kept });
              }}
              onChangeFailureReason={(failureReason) => updateDraft(visit.id, { failureReason })}
              onChangeNotes={(notes) => updateDraft(visit.id, { notes })}
              onTakePhoto={() => void takePhoto()}
              onCompleteBilling={openBilling}
              onTakeOrder={openOrder}
              onOpenOrder={openSale}
              onCollect={collect}
              onOpenPayment={openPayment}
            />
          ) : null}

          {visit.end ? (
            <CheckpointCard
              kind="checkOut"
              checkpoint={visit.end}
              minutes={visit.durationMinutes}
              showLocation={canSeeLocationTracking}
            />
          ) : null}

          {visit.status === 'COMPLETED' ? (
            <Card className="px-4 py-2">
              <DetailRow
                label={es.visits.fields.outcome}
                value={visit.outcome ? es.visits.outcomes[visit.outcome] : null}
              />
              {visit.failureReason ? (
                <DetailRow
                  label={es.visits.fields.failureReason}
                  value={es.visits.failureReasons[visit.failureReason]}
                />
              ) : null}
              <DetailRow label={es.visits.fields.notes} value={visit.notes} isLast />
            </Card>
          ) : null}

          {visit.status === 'COMPLETED' && orders.length > 0 ? (
            <VisitOrdersCard orders={orders} onOpenOrder={openSale} />
          ) : null}

          {visit.removedCustomer() ? (
            <AlertBanner
              variant="warning"
              title={es.visits.remove.bannerTitle}
              message={[
                es.visits.remove.banner,
                visit.cancellationReason && es.visits.remove.reason(visit.cancellationReason),
              ]
                .filter(Boolean)
                .join(' ')}
            />
          ) : null}

          {visit.status === 'CANCELLED' && !visit.removedCustomer() ? (
            <AlertBanner
              variant="warning"
              title={es.visits.statuses.CANCELLED}
              message={
                visit.failureReason || visit.cancellationReason
                  ? `${es.visits.fields.cancellationReason}: ${[
                      visit.failureReason && es.visits.failureReasons[visit.failureReason],
                      visit.cancellationReason,
                    ]
                      .filter(Boolean)
                      .join(' · ')}`
                  : es.visits.toasts.cancelled
              }
            />
          ) : null}

          {visit.isReplaced() ? (
            <AlertBanner
              variant="info"
              title={es.visits.statuses[visit.status]}
              message={
                visit.status === 'REASSIGNED'
                  ? es.visits.reschedule.handedBanner(
                      visit.replacedBy?.sellerName ?? es.visits.reschedule.anotherSeller,
                    )
                  : es.visits.reschedule.movedBanner(
                      visit.replacedBy
                        ? formatDayLabel(toDateKey(visit.replacedBy.scheduledAt))
                        : es.visits.reschedule.anotherDay,
                    )
              }
            />
          ) : null}
          {/* The new seller's visit is not on this phone. */}
          {replacement && visit.status === 'RESCHEDULED' ? (
            <Button
              testID="visit-open-new"
              variant="outline"
              leftIcon={<CalendarClock size={16} color={colors.foreground} />}
              onPress={() =>
                router.push({ pathname: '/(app)/visit/[id]', params: { id: replacement.id } })
              }
            >
              {es.visits.reschedule.openNew}
            </Button>
          ) : null}

          {holdsSeller ? (
            <AlertBanner variant="warning" message={es.visits.followUp.required} />
          ) : null}

          {visit.isClosed() && !visit.isReplaced() && canManage && !customer?.lost ? (
            <Card className="gap-3 p-4">
              <View>
                <Text className="text-base font-semibold text-foreground">
                  {es.visits.followUp.title}
                </Text>
                <Text className="mt-1 text-sm text-muted-foreground">
                  {es.visits.followUp.description}
                </Text>
              </View>
              <Button
                testID="visit-schedule-next"
                variant="secondary"
                leftIcon={<CalendarPlus size={16} color={colors.secondaryForeground} />}
                onPress={() => scheduleNext()}
              >
                {es.visits.actions.scheduleNext}
              </Button>
            </Card>
          ) : null}

          {!visit.isClosed() && canManage ? (
            <View className="gap-2">
              {isMine && visit.canLeaveForLaterOn(today, toDateKey) ? (
                <Button
                  testID="visit-leave-for-later"
                  variant="outline"
                  isLoading={isPostponing}
                  leftIcon={<Hourglass size={16} color={colors.foreground} />}
                  onPress={() => void postpone()}
                >
                  {es.visits.actions.later}
                </Button>
              ) : null}
              {visit.canReschedule() ? (
                <Button
                  testID="visit-reschedule"
                  variant="outline"
                  leftIcon={<CalendarClock size={16} color={colors.foreground} />}
                  onPress={() => setOpenSheet('reschedule')}
                >
                  {es.visits.actions.reschedule}
                </Button>
              ) : null}
              {isMine && visit.canPostpone() ? (
                <Button
                  testID="visit-postpone"
                  variant="outline"
                  disabled={hasSale}
                  leftIcon={<Hourglass size={16} color={colors.foreground} />}
                  onPress={() => setOpenSheet('postpone')}
                >
                  {es.visits.actions.later}
                </Button>
              ) : null}
              {visit.canCancel() ? (
                <Button
                  testID="visit-cancel"
                  variant="ghost"
                  leftIcon={<XCircle size={16} color={colors.destructive} />}
                  textClassName="text-destructive"
                  onPress={() => setOpenSheet('cancel')}
                >
                  {es.visits.actions.cancel}
                </Button>
              ) : null}
              {visit.canCancel() && !customer?.lost ? (
                <Button
                  testID="visit-remove-customer"
                  variant="ghost"
                  leftIcon={<UserX size={16} color={colors.destructive} />}
                  textClassName="text-destructive"
                  onPress={() => setOpenSheet('remove')}
                >
                  {es.visits.actions.removeCustomer}
                </Button>
              ) : null}
            </View>
          ) : null}
        </KeyboardFormScroll>

        {footer ? <StickyFooter>{footer}</StickyFooter> : <BottomEdge />}
      </View>

      <RescheduleVisitSheet
        visit={visit}
        open={openSheet === 'reschedule'}
        onClose={() => setOpenSheet(null)}
        onConfirm={reschedule}
        isSubmitting={isRescheduling}
      />
      <PostponeVisitSheet
        open={openSheet === 'postpone'}
        onClose={() => setOpenSheet(null)}
        onConfirm={postpone}
        isSubmitting={isPostponing}
      />
      <LoseCustomerSheet
        open={openSheet === 'lose'}
        isProspect={!customerIsActive}
        onClose={() => setOpenSheet(null)}
        onConfirm={(loss) => complete(loss)}
        isSubmitting={isCheckingOut}
      />
      <LoseCustomerSheet
        mode="remove"
        open={openSheet === 'remove'}
        isProspect={!customerIsActive}
        onClose={() => setOpenSheet(null)}
        onConfirm={remove}
        isSubmitting={isRemovingCustomer}
      />
      <CancelVisitSheet
        open={openSheet === 'cancel'}
        onClose={() => setOpenSheet(null)}
        onConfirm={cancel}
        isSubmitting={isCancelling}
      />
      <KeyboardDoneBar />
    </View>
  );
}
