import { Text, View } from 'react-native';
import { TriangleAlert } from 'lucide-react-native';
import type { BillingDifference } from '@/core/types/collection.types';
import { es } from '@/shared/i18n/es';
import { formatCurrency } from '@/shared/utils/format-currency';
import { useThemeColors } from '@/theme';

const t = es.collections.billingDifference;

/**
 * The customer's debt is not the one of the accounting system: by how much and why (API ADR 0068).
 * Only a notice: it never stops a collection.
 */
export function BillingDifferenceNotice({ difference }: { difference: BillingDifference | null }) {
  const colors = useThemeColors();
  if (!difference) return null;
  const { toRecord, mismatches } = difference;
  const total = mismatches.reduce((sum, item) => sum + item.amount, toRecord);

  return (
    <View
      testID="billing-difference"
      accessibilityRole="alert"
      className="flex-row gap-3 rounded-xl border border-warning bg-card p-4"
    >
      <TriangleAlert size={20} color={colors.warning} />
      <View className="flex-1 gap-1.5">
        <Text className="text-sm font-semibold text-foreground">
          {t.title(total, formatCurrency)}
        </Text>
        {toRecord > 0 ? (
          <Text className="text-sm text-muted-foreground">
            {t.toRecord(formatCurrency(toRecord))}
          </Text>
        ) : null}
        {mismatches.map((item) => (
          <Text key={item.receivableId} className="text-sm text-foreground">
            {t.mismatch(item.documentNumber, item.amount, formatCurrency)}
          </Text>
        ))}
        <Text className="text-xs text-muted-foreground">
          {mismatches.length > 0 ? t.tellOffice : t.collectThis}
        </Text>
      </View>
    </View>
  );
}
