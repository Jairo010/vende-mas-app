import { useEffect, useState } from 'react';
import { View } from 'react-native';
import type { VisitEntity } from '@/core/entities/visit.entity';
import { MAX_RESCHEDULE_MONTHS } from '@/core/types/visit.types';
import { BottomSheet } from '@/presentation/components/ui/bottom-sheet';
import { Button } from '@/presentation/components/ui/button';
import { DatePickerField } from '@/presentation/components/ui/date-time-picker-field';
import { es } from '@/shared/i18n/es';
import {
  formatDayLabel,
  shiftMonth,
  todayKey,
  toDateKey,
  toLocalTime,
  zonedInstant,
} from '@/shared/utils/date';
import { OptionalTimeField } from './optional-time-field';

const DEFAULT_TIME = '09:00';

/** The visit's agreed time, or `null` when it is planned for the day only. */
const timeOf = (visit: VisitEntity): string | null =>
  visit.hasScheduledTime ? toLocalTime(visit.scheduledAt) : null;

export interface RescheduleVisitSheetProps {
  visit: VisitEntity;
  open: boolean;
  onClose: () => void;
  /** Receives the new ISO instant (local midnight when there is no agreed time). */
  onConfirm: (scheduledAt: string, hasScheduledTime: boolean) => Promise<void> | void;
  isSubmitting?: boolean;
}

/** Its own day, or today for an overdue visit (API ADR 0048). */
function initialDay(visit: VisitEntity): string {
  const day = toDateKey(visit.scheduledAt);
  const today = todayKey();
  return day < today ? today : day;
}

/**
 * Moves a scheduled visit to another local date, with or without an agreed time: any day, on the
 * customer's route or not (API ADR 0047), up to one month ahead (API ADR 0059).
 */
export function RescheduleVisitSheet({
  visit,
  open,
  onClose,
  onConfirm,
  isSubmitting = false,
}: RescheduleVisitSheetProps) {
  const [date, setDate] = useState<string | null>(() => initialDay(visit));
  const [time, setTime] = useState<string | null>(() => timeOf(visit));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setDate(initialDay(visit));
    setTime(timeOf(visit));
    setError(null);
  }, [open, visit.scheduledAt, visit.hasScheduledTime]);

  const lastDay = shiftMonth(todayKey(), MAX_RESCHEDULE_MONTHS);

  const confirm = () => {
    if (date === null) {
      setError(es.visits.reschedule.chooseDay);
      return;
    }
    if (time === null && date < todayKey()) {
      setError(es.newVisit.pastDayError);
      return;
    }
    // Another time of its own day is fine however far it is.
    if (date > lastDay && date !== toDateKey(visit.scheduledAt)) {
      setError(es.visits.reschedule.tooFar(formatDayLabel(lastDay)));
      return;
    }
    const instant = zonedInstant(date, time ?? '00:00');
    if (time !== null && instant.getTime() <= Date.now()) {
      setError(es.newVisit.pastDateError);
      return;
    }
    void onConfirm(instant.toISOString(), time !== null);
  };

  return (
    <BottomSheet open={open} onClose={onClose} title={es.visits.reschedule.title}>
      <View className="gap-4">
        <DatePickerField
          testID="reschedule-date"
          label={es.newVisit.date}
          value={date ?? undefined}
          minDate={todayKey()}
          maxDate={lastDay}
          onChange={(value) => {
            setDate(value);
            setError(null);
          }}
        />
        <OptionalTimeField
          testID="reschedule-time"
          value={time}
          suggestedTime={timeOf(visit) ?? DEFAULT_TIME}
          onChange={(value) => {
            setTime(value);
            setError(null);
          }}
          error={error}
        />
        <Button testID="reschedule-confirm" isLoading={isSubmitting} onPress={confirm}>
          {es.visits.reschedule.confirm}
        </Button>
      </View>
    </BottomSheet>
  );
}
