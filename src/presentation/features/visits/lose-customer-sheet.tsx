import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import {
  CUSTOMER_LOST_REASONS,
  MIN_LOST_DETAIL_LENGTH,
  type CustomerLoss,
  type CustomerLostReason,
} from '@/core/types/visit.types';
import { BottomSheet } from '@/presentation/components/ui/bottom-sheet';
import { Button } from '@/presentation/components/ui/button';
import { es } from '@/shared/i18n/es';
import { FONT_FAMILY, useThemeColors } from '@/theme';
import { ChoiceGroup } from './choice-group';

const MAX_DETAIL_LENGTH = 500;

export interface LoseCustomerSheetProps {
  open: boolean;
  /** A prospect "rejected"; an active customer "ended the relationship". */
  isProspect: boolean;
  onClose: () => void;
  onConfirm: (loss: CustomerLoss) => Promise<void> | void;
  isSubmitting?: boolean;
}

/**
 * "Not interested" finishes the visit without a next one and deactivates the customer (API ADR
 * 0038 / 0048): the seller says why, from a fixed list, and what the customer said. One wrong tap
 * would lose it, so this sheet is the confirmation too.
 */
export function LoseCustomerSheet({
  open,
  isProspect,
  onClose,
  onConfirm,
  isSubmitting = false,
}: LoseCustomerSheetProps) {
  const colors = useThemeColors();
  const [reason, setReason] = useState<CustomerLostReason | null>(null);
  const [detail, setDetail] = useState('');
  const [showErrors, setShowErrors] = useState(false);

  useEffect(() => {
    if (open) {
      setReason(null);
      setDetail('');
      setShowErrors(false);
    }
  }, [open]);

  const detailIsValid = detail.trim().length >= MIN_LOST_DETAIL_LENGTH;

  const confirm = () => {
    setShowErrors(true);
    if (reason && detailIsValid) void onConfirm({ reason, detail: detail.trim() });
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={es.visits.lose.title}
      description={`${es.visits.lose.description(isProspect)} ${es.visits.lose.owesNote}`}
    >
      <View className="gap-3">
        <ChoiceGroup
          title={es.visits.lose.reasonTitle}
          options={CUSTOMER_LOST_REASONS}
          labelOf={(option) => es.visits.lose.reasons[option]}
          value={reason}
          onChange={setReason}
          testIdPrefix="lose-reason"
          error={showErrors && !reason ? es.visits.lose.reasonRequired : undefined}
        />
        {/* Inside a sheet the keyboard handling needs gorhom's input, styled from the theme. */}
        <BottomSheetTextInput
          testID="lose-customer-detail"
          value={detail}
          onChangeText={setDetail}
          placeholder={es.visits.lose.detailPlaceholder}
          placeholderTextColor={colors.mutedForeground}
          maxLength={MAX_DETAIL_LENGTH}
          multiline
          style={{
            minHeight: 88,
            borderWidth: 1,
            borderColor: showErrors && !detailIsValid ? colors.destructive : colors.border,
            borderRadius: 12,
            backgroundColor: colors.background,
            color: colors.foreground,
            fontFamily: FONT_FAMILY,
            fontSize: 15,
            paddingHorizontal: 14,
            paddingVertical: 12,
            textAlignVertical: 'top',
          }}
        />
        {showErrors && !detailIsValid ? (
          <Text className="text-xs font-medium text-destructive">
            {es.visits.lose.detailRequired}
          </Text>
        ) : null}
        <Button
          testID="lose-customer-confirm"
          variant="destructive"
          isLoading={isSubmitting}
          onPress={confirm}
        >
          {es.visits.lose.confirm}
        </Button>
        <Button variant="ghost" onPress={onClose}>
          {es.visits.lose.keep}
        </Button>
      </View>
    </BottomSheet>
  );
}
