import { Text, View } from 'react-native';
import { ArrowRight } from 'lucide-react-native';
import { es } from '@/shared/i18n/es';
import { formatCurrency } from '@/shared/utils/format-currency';
import { useThemeColors } from '@/theme';

const t = es.collections.balances;

/** One document of a collection: what it owed, what it got and what is left. */
export interface CollectionSplitRow {
  key: string;
  label: string;
  before: number;
  amount: number;
  after: number;
}

export interface CollectionSplitViewProps {
  rows: readonly CollectionSplitRow[];
  total: number;
  customerBefore: number | null;
  customerAfter: number | null;
}

/**
 * How one collection was split across the customer's documents (API ADR 0053): each one before →
 * payment → after, then the customer's whole debt. Used before collecting and in the receipt.
 */
export function CollectionSplitView({
  rows,
  total,
  customerBefore,
  customerAfter,
}: CollectionSplitViewProps) {
  const colors = useThemeColors();
  return (
    <View>
      <Text className="mb-1 text-xs font-medium uppercase text-muted-foreground">
        {t.byDocument}
      </Text>
      {rows.map((row) => (
        <View
          key={row.key}
          testID={`collection-split-${row.key}`}
          className="flex-row items-center justify-between py-1.5"
        >
          <Text className="mr-2 flex-1 text-sm font-medium text-foreground" numberOfLines={1}>
            {row.label}
          </Text>
          <View className="flex-row items-center gap-1.5">
            <Text className="text-xs text-muted-foreground">{formatCurrency(row.before)}</Text>
            <ArrowRight size={12} color={colors.mutedForeground} />
            <Text className="text-xs font-semibold text-success">
              −{formatCurrency(row.amount)}
            </Text>
            <ArrowRight size={12} color={colors.mutedForeground} />
            <Text
              className={`text-sm font-bold ${row.after === 0 ? 'text-success' : 'text-foreground'}`}
            >
              {row.after === 0 ? t.settled : formatCurrency(row.after)}
            </Text>
          </View>
        </View>
      ))}
      <View className="mt-1 border-t border-border pt-1">
        <View className="flex-row items-center justify-between py-1">
          <Text className="text-sm font-semibold text-foreground">{t.paid}</Text>
          <Text className="text-base font-bold text-success">−{formatCurrency(total)}</Text>
        </View>
        {customerBefore !== null && customerAfter !== null ? (
          <>
            <View className="flex-row items-center justify-between py-1">
              <Text className="text-sm text-muted-foreground">{t.customerBefore}</Text>
              <Text className="text-sm font-medium text-foreground">
                {formatCurrency(customerBefore)}
              </Text>
            </View>
            <View className="flex-row items-center justify-between py-1">
              <Text className="text-sm text-muted-foreground">{t.customerAfter}</Text>
              <Text className="text-sm font-medium text-foreground">
                {formatCurrency(customerAfter)}
              </Text>
            </View>
          </>
        ) : null}
      </View>
    </View>
  );
}
