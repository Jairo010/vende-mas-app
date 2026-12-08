import { Text, View } from 'react-native';
import { ShoppingCart } from 'lucide-react-native';
import type { OrderEntity } from '@/core/entities/order.entity';
import { Button } from '@/presentation/components/ui/button';
import { Card } from '@/presentation/components/ui/card';
import { es } from '@/shared/i18n/es';
import { useThemeColors } from '@/theme';
import { OrderListItem } from '../orders/order-list-item';

export interface VisitOrdersCardProps {
  orders: readonly OrderEntity[];
  /** Omit to hide the "Armar venta" button (closed visits). */
  onTakeOrder?: () => void;
  description?: string;
  /** Opens a sale of the visit (to see it, or edit it while the visit is in progress). */
  onOpenOrder?: (order: OrderEntity) => void;
}

/** The sale taken in this visit, or the entry point to take it: one sale per visit (app ADR 0025). */
export function VisitOrdersCard({
  orders,
  onTakeOrder,
  description,
  onOpenOrder,
}: VisitOrdersCardProps) {
  const colors = useThemeColors();
  const hasSale = orders.some((order) => order.isStanding());

  return (
    <Card className="overflow-hidden p-0">
      <View className="p-4">
        <Text className="text-base font-semibold text-foreground">
          {orders.length > 0 ? es.visits.order.linked : es.visits.order.title}
        </Text>
        <Text className="mt-1 text-xs text-muted-foreground">
          {orders.length > 0
            ? `${orders.length} ${es.tabs.orders.toLowerCase()}`
            : (description ?? es.visits.order.none)}
        </Text>
      </View>

      {orders.map((order) => (
        <View key={order.id} className="border-t border-border">
          <OrderListItem
            order={order}
            onPress={onOpenOrder ? () => onOpenOrder(order) : undefined}
          />
        </View>
      ))}

      {onTakeOrder ? (
        <View className="gap-2 border-t border-border p-4">
          <Button
            testID="visit-take-order"
            variant="secondary"
            leftIcon={<ShoppingCart size={16} color={colors.secondaryForeground} />}
            disabled={hasSale}
            onPress={onTakeOrder}
          >
            {es.visits.actions.takeOrder}
          </Button>
          {hasSale ? (
            <Text className="text-xs text-muted-foreground">{es.visits.order.alreadyTaken}</Text>
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}
