import { useEffect, useMemo, useRef } from 'react';
import { Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Camera, Images } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { usePhotoSource } from '@/application/hooks/files/use-photo-source';
import {
  createPaymentSchema,
  parseAmount,
  type PaymentFormData,
} from '@/application/schemas/payment.schema';
import { ReceivableEntity } from '@/core/entities/receivable.entity';
import {
  COLLECTION_METHODS,
  METHODS_REQUIRING_BANK,
  METHODS_REQUIRING_PHOTO,
  METHODS_REQUIRING_REFERENCE,
  METHODS_WITH_PHOTO,
  type PaymentMethod,
} from '@/core/types/collection.types';
import { splitCollection, totalDebt } from '@/core/value-objects/collection-split';
import { allocatePayment, fromCents, toCents } from '@/core/value-objects/payment-schedule';
import { CollectionSplitView } from './collection-split-view';
import { PaymentBalancesView } from './payment-balances';
import { Button } from '@/presentation/components/ui/button';
import { Card } from '@/presentation/components/ui/card';
import { Chip } from '@/presentation/components/ui/chip';
import { DatePickerField } from '@/presentation/components/ui/date-time-picker-field';
import { Input } from '@/presentation/components/ui/input';
import { es } from '@/shared/i18n/es';
import { formatCurrency } from '@/shared/utils/format-currency';
import { useThemeColors } from '@/theme';
import { PAYMENT_METHOD_VISUALS } from './payment-method-visuals';

/** Label of a document in lists: "Factura 001-001-000040". */
export const documentLabel = (receivable: ReceivableEntity) =>
  `${es.collections.sources[receivable.source]} ${
    receivable.documentNumber || es.collections.pendingNumber
  }`;
const PREVIEW_HEIGHT = 160;

export interface PaymentFormProps {
  receivables: readonly ReceivableEntity[];
  overdueOf: (receivable: ReceivableEntity) => number;
  photoUri: string | null;
  onTakePhoto: () => void;
  onPickPhoto: () => void;
  onChangeMethod: (method: PaymentMethod) => void;
  isCapturingPhoto: boolean;
  onSubmit: (data: PaymentFormData & { amountValue: number }) => Promise<void> | void;
  isSubmitting: boolean;
}

/**
 * Money from a customer, whatever documents they owe: it settles the oldest one first and goes on
 * with the next (app ADR 0033), and shows how each is left. Amount (with shortcuts), method, the
 * data that method needs and a photo of the receipt. Never more than what is owed.
 */
export function PaymentForm({
  receivables,
  overdueOf,
  photoUri,
  onTakePhoto,
  onPickPhoto,
  onChangeMethod,
  isCapturingPhoto,
  onSubmit,
  isSubmitting,
}: PaymentFormProps) {
  const colors = useThemeColors();
  const all = receivables.length > 1;
  const receivable = all ? null : (receivables[0] ?? null);
  const debt = useMemo(() => totalDebt(receivables), [receivables]);
  const balanceRef = useRef(0);
  const balance = all ? debt : (receivable?.balance ?? 0);
  useEffect(() => {
    // The schema reads the balance when it validates.
    balanceRef.current = balance;
  }, [balance]);
  const schema = useMemo(() => createPaymentSchema(() => balanceRef.current), []);
  const photo = usePhotoSource(photoUri);

  const {
    control,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitted },
    trigger,
  } = useForm<PaymentFormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      amount: '',
      method: 'CASH',
      reference: '',
      bankName: '',
      checkDate: null,
      notes: '',
    },
    mode: 'onTouched',
  });

  const method = watch('method');
  const photoMissing = METHODS_REQUIRING_PHOTO.includes(method) && !photoUri;
  const amountText = watch('amount');
  const amount = parseAmount(amountText ?? '');
  const remaining =
    (all || receivable) && Number.isFinite(amount)
      ? fromCents(Math.max(0, toCents(balance) - toCents(amount)))
      : null;
  // How it is split across the documents, as the receipt will show it (API ADR 0053).
  const split = useMemo(() => {
    if (!all || !Number.isFinite(amount) || toCents(amount) <= 0) return null;
    if (toCents(amount) > toCents(debt)) return null;
    return {
      rows: splitCollection(receivables, amount).map((part) => ({
        key: part.receivable.id,
        label: documentLabel(part.receivable),
        before: part.receivable.balance,
        amount: part.amount,
        after: fromCents(toCents(part.receivable.balance) - toCents(part.amount)),
      })),
      customerBefore: debt,
      customerAfter: fromCents(toCents(debt) - toCents(amount)),
    };
  }, [all, receivables, debt, amount]);
  // What the customer will see on the receipt (API ADR 0044): before → payment → after.
  const preview = useMemo(() => {
    if (!receivable || !Number.isFinite(amount) || toCents(amount) <= 0) return null;
    if (toCents(amount) > toCents(receivable.balance)) return null;
    const { allocations } = allocatePayment(receivable.installments, amount);
    // The documents listed are the customer's open ones when they all belong to one customer.
    const sameCustomer = receivables.every((item) => item.customerId === receivable.customerId);
    const debtCents = receivables.reduce((sum, item) => sum + toCents(item.balance), 0);
    return {
      allocations,
      balances: {
        receivableBefore: receivable.balance,
        receivableAfter: fromCents(toCents(receivable.balance) - toCents(amount)),
        customerBefore: sameCustomer ? fromCents(debtCents) : null,
        customerAfter: sameCustomer ? fromCents(Math.max(0, debtCents - toCents(amount))) : null,
      },
    };
  }, [receivable, receivables, amount]);

  const quickAmounts = useMemo(() => {
    if (all) {
      const overdue = fromCents(
        receivables.reduce((sum, item) => sum + toCents(overdueOf(item)), 0),
      );
      return [
        ...(overdue > 0 && toCents(overdue) < toCents(debt)
          ? [{ key: 'overdue', label: es.collections.form.quickOverdue, value: overdue }]
          : []),
        { key: 'balance', label: es.collections.form.quickBalance, value: debt },
      ];
    }
    if (!receivable) return [];
    const next = receivable.nextInstallment();
    const overdue = overdueOf(receivable);
    const options = [
      ...(next
        ? [
            {
              key: 'installment',
              label: `${es.collections.form.quickInstallment} ${next.number}`,
              value: ReceivableEntity.remainingOf(next),
            },
          ]
        : []),
      ...(overdue > 0
        ? [{ key: 'overdue', label: es.collections.form.quickOverdue, value: overdue }]
        : []),
      { key: 'balance', label: es.collections.form.quickBalance, value: receivable.balance },
    ];
    // The same amount twice is noise (e.g. a single installment equal to the balance).
    return options.filter(
      (option, index) =>
        options.findIndex((other) => toCents(other.value) === toCents(option.value)) === index,
    );
  }, [all, receivables, debt, receivable, overdueOf]);

  const setAmount = (value: number) => {
    Haptics.selectionAsync().catch(() => {});
    setValue('amount', value.toFixed(2), { shouldValidate: isSubmitted });
  };

  return (
    <View className="gap-4">
      {all ? (
        <Card className="gap-1 p-4">
          <View className="flex-row items-center justify-between">
            <Text className="text-sm font-medium text-foreground">
              {es.collections.balances.documents(receivables.length)}
            </Text>
            <Text className="text-sm font-bold text-foreground">{formatCurrency(debt)}</Text>
          </View>
          <Text className="text-xs text-muted-foreground">{es.collections.form.allHint}</Text>
        </Card>
      ) : null}

      <Card className="gap-3 p-4">
        <Controller
          control={control}
          name="amount"
          render={({ field: { value, onChange, onBlur } }) => (
            <Input
              testID="payment-amount"
              label={es.collections.form.amount}
              placeholder={es.collections.form.amountPlaceholder}
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              keyboardType="decimal-pad"
              leftIcon={<Text className="text-base font-semibold text-muted-foreground">$</Text>}
              error={errors.amount?.message}
            />
          )}
        />
        <View className="flex-row flex-wrap gap-2">
          {quickAmounts.map((option) => (
            <Chip
              key={option.key}
              testID={`payment-quick-${option.key}`}
              label={`${option.label} · ${formatCurrency(option.value)}`}
              onPress={() => setAmount(option.value)}
            />
          ))}
        </View>
        {split ? (
          <View className="rounded-xl border border-border bg-muted/40 p-3">
            <Text className="mb-1 text-xs font-medium uppercase text-muted-foreground">
              {es.collections.form.preview}
            </Text>
            <CollectionSplitView
              rows={split.rows}
              total={amount}
              customerBefore={split.customerBefore}
              customerAfter={split.customerAfter}
            />
          </View>
        ) : preview ? (
          <View className="rounded-xl border border-border bg-muted/40 p-3">
            <Text className="mb-1 text-xs font-medium uppercase text-muted-foreground">
              {es.collections.form.preview}
            </Text>
            <PaymentBalancesView
              amount={amount}
              balances={preview.balances}
              allocations={preview.allocations}
            />
          </View>
        ) : remaining !== null ? (
          <Text className="text-xs text-muted-foreground">
            {all ? es.collections.form.remainingDebt : es.collections.form.remaining}:{' '}
            {formatCurrency(remaining)}
          </Text>
        ) : null}
      </Card>

      <Card className="gap-3 p-4">
        <Text className="text-sm font-medium text-foreground">{es.collections.form.method}</Text>
        <View className="flex-row flex-wrap gap-2">
          {COLLECTION_METHODS.map((option) => {
            const visual = PAYMENT_METHOD_VISUALS[option];
            const Icon = visual.icon;
            const selected = option === method;
            return (
              <Chip
                key={option}
                testID={`payment-method-${option}`}
                label={visual.label}
                selected={selected}
                icon={
                  <Icon size={14} color={selected ? colors.primaryForeground : colors.foreground} />
                }
                onPress={() => {
                  setValue('method', option);
                  onChangeMethod(option);
                  if (option !== 'CHECK') setValue('checkDate', null);
                  if (isSubmitted) void trigger(['reference', 'bankName']);
                }}
              />
            );
          })}
        </View>

        {METHODS_REQUIRING_REFERENCE.includes(method) ? (
          <Controller
            control={control}
            name="reference"
            render={({ field: { value, onChange, onBlur } }) => (
              <Input
                testID="payment-reference"
                label={
                  es.collections.form.reference[method as 'TRANSFER' | 'DEPOSIT' | 'CHECK' | 'CARD']
                }
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                autoCapitalize="characters"
                autoCorrect={false}
                error={errors.reference?.message}
              />
            )}
          />
        ) : null}

        {METHODS_REQUIRING_BANK.includes(method) ? (
          <Controller
            control={control}
            name="bankName"
            render={({ field: { value, onChange, onBlur } }) => (
              <Input
                testID="payment-bank"
                label={es.collections.form.bank}
                placeholder={es.collections.form.bankPlaceholder}
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                autoCapitalize="words"
                error={errors.bankName?.message}
              />
            )}
          />
        ) : null}

        {method === 'CHECK' ? (
          <Controller
            control={control}
            name="checkDate"
            render={({ field: { value, onChange } }) => (
              <View>
                <DatePickerField
                  testID="payment-check-date"
                  label={es.collections.form.checkDate}
                  value={value}
                  onChange={onChange}
                />
                <Text className="mt-1.5 text-xs text-muted-foreground">
                  {es.collections.form.checkDateHint}
                </Text>
              </View>
            )}
          />
        ) : null}
      </Card>

      {METHODS_WITH_PHOTO.includes(method) ? (
        <Card className="gap-3 p-4">
          <View>
            <Text className="text-sm font-medium text-foreground">{es.collections.form.photo}</Text>
            <Text className="mt-0.5 text-xs text-muted-foreground">
              {es.collections.form.photoHint[method as 'TRANSFER' | 'CHECK']}
            </Text>
          </View>
          {photo ? (
            <Image
              source={photo}
              style={{ width: '100%', height: PREVIEW_HEIGHT, borderRadius: 12 }}
              contentFit="cover"
              accessibilityLabel={es.collections.form.photo}
            />
          ) : null}
          <View className="flex-row gap-2">
            <Button
              testID="payment-take-photo"
              variant="outline"
              className="flex-1"
              isLoading={isCapturingPhoto}
              leftIcon={<Camera size={16} color={colors.foreground} />}
              onPress={onTakePhoto}
            >
              {photoUri ? es.collections.form.retakePhoto : es.collections.form.takePhoto}
            </Button>
            <Button
              testID="payment-pick-photo"
              variant="outline"
              className="flex-1"
              disabled={isCapturingPhoto}
              leftIcon={<Images size={16} color={colors.foreground} />}
              onPress={onPickPhoto}
            >
              {es.collections.form.pickPhoto}
            </Button>
          </View>
          {photoMissing && isSubmitted ? (
            <Text testID="payment-photo-error" className="text-xs text-destructive">
              {es.collections.validation.photoRequired}
            </Text>
          ) : null}
        </Card>
      ) : null}

      <Card className="p-4">
        <Controller
          control={control}
          name="notes"
          render={({ field: { value, onChange, onBlur } }) => (
            <Input
              testID="payment-notes"
              label={`${es.collections.form.notes} (${es.common.optional.toLowerCase()})`}
              placeholder={es.collections.form.notesPlaceholder}
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              multiline
              textAlignVertical="top"
              inputClassName="min-h-[64px]"
              error={errors.notes?.message}
            />
          )}
        />
      </Card>

      <Button
        testID="payment-submit"
        size="lg"
        isLoading={isSubmitting}
        disabled={!all && !receivable}
        onPress={handleSubmit((data) => {
          // Said in the photo card: the payment waits for it.
          if (photoMissing) return;
          return onSubmit({ ...data, amountValue: parseAmount(data.amount) });
        })}
      >
        {es.collections.form.submit}
      </Button>
    </View>
  );
}
