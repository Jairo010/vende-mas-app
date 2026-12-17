import { useEffect, useState } from 'react';
import { View } from 'react-native';
import {
  CUSTOMER_LOST_REASONS,
  MIN_LOST_DETAIL_LENGTH,
  type CustomerLoss,
  type CustomerLostReason,
} from '@/core/types/visit.types';
import { BottomSheet } from '@/presentation/components/ui/bottom-sheet';
import { Button } from '@/presentation/components/ui/button';
import { SheetNotesInput } from '@/presentation/components/ui/sheet-notes-input';
import { es } from '@/shared/i18n/es';
import { ChoiceGroup } from './choice-group';

const MAX_DETAIL_LENGTH = 500;

export interface LoseCustomerSheetProps {
  open: boolean;
  /** `finish`: closes the visit in progress; `remove`: from a visit not started (API ADR 0055). */
  mode?: 'finish' | 'remove';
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
  mode = 'finish',
  isProspect,
  onClose,
  onConfirm,
  isSubmitting = false,
}: LoseCustomerSheetProps) {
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

  const removes = mode === 'remove';
  const detailIsValid = detail.trim().length >= MIN_LOST_DETAIL_LENGTH;

  const confirm = () => {
    setShowErrors(true);
    if (reason && detailIsValid) void onConfirm({ reason, detail: detail.trim() });
  };

  return (
    <BottomSheet
      scrollable
      open={open}
      onClose={onClose}
      title={removes ? es.visits.remove.title : es.visits.lose.title}
      description={`${
        removes ? es.visits.remove.description : es.visits.lose.description(isProspect)
      } ${es.visits.lose.owesNote}`}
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
        <SheetNotesInput
          testID="lose-customer-detail"
          value={detail}
          onChangeText={setDetail}
          placeholder={es.visits.lose.detailPlaceholder}
          maxLength={MAX_DETAIL_LENGTH}
          error={showErrors && !detailIsValid ? es.visits.lose.detailRequired : undefined}
        />
        <Button
          testID="lose-customer-confirm"
          variant="destructive"
          isLoading={isSubmitting}
          onPress={confirm}
        >
          {removes ? es.visits.remove.confirm : es.visits.lose.confirm}
        </Button>
        <Button variant="ghost" onPress={onClose}>
          {es.visits.lose.keep}
        </Button>
      </View>
    </BottomSheet>
  );
}
