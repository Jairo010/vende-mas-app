import { useMemo, useState } from 'react';
import { RefreshControl, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { Plus, ShoppingCart } from 'lucide-react-native';
import { useOrders } from '@/application/hooks/orders/use-orders';
import { useFirstLoad } from '@/application/hooks/sync/use-first-load';
import { useSyncNow } from '@/application/hooks/sync/use-sync-now';
import { ScreenHeader } from '@/presentation/components/common/screen-header';
import { OfflineBanner } from '@/presentation/components/feedback/offline-banner';
import { SyncStatusPill } from '@/presentation/components/feedback/sync-status-pill';
import { Chip } from '@/presentation/components/ui/chip';
import { EmptyState } from '@/presentation/components/ui/empty-state';
import { FadeInView } from '@/presentation/components/ui/fade-in-view';
import { FloatingActionButton } from '@/presentation/components/ui/floating-action-button';
import { ListSkeleton } from '@/presentation/components/ui/skeletons';
import { OrderListItem } from '@/presentation/features/orders/order-list-item';
import { es } from '@/shared/i18n/es';
import { useThemeColors } from '@/theme';
import { useAppRouter } from '@/shared/hooks/use-app-router';

type OrdersFilter = 'ALL' | 'PENDING';

const FILTERS: readonly { value: OrdersFilter; label: string }[] = [
  { value: 'ALL', label: es.orders.filterAll },
  { value: 'PENDING', label: es.orders.filterPending },
];

/** Orders on the device, with their sync state (pending number, rejected). */
export default function OrdersScreen() {
  const router = useAppRouter();
  const colors = useThemeColors();
  const [filter, setFilter] = useState<OrdersFilter>('ALL');
  const { orders, isLoading } = useOrders();
  const { syncNow, isSyncing } = useSyncNow();
  const firstLoad = useFirstLoad();
  const loading = isLoading || (firstLoad && orders.length === 0);

  const visible = useMemo(
    () => (filter === 'PENDING' ? orders.filter((order) => order.isPendingSync()) : orders),
    [orders, filter],
  );

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader
        showLogo
        title={es.orders.title}
        rightElement={<SyncStatusPill onPress={() => router.push('/(app)/sync')} />}
      />
      <OfflineBanner />

      <View className="flex-row gap-2 px-4 pt-4">
        {FILTERS.map((option) => (
          <Chip
            key={option.value}
            testID={`orders-filter-${option.value}`}
            label={option.label}
            selected={filter === option.value}
            onPress={() => setFilter(option.value)}
          />
        ))}
      </View>

      {loading ? (
        <View className="flex-1 pt-3">
          <ListSkeleton />
        </View>
      ) : (
        <FadeInView className="flex-1">
          <FlashList
            data={visible}
            keyExtractor={(order) => order.id}
            contentContainerStyle={{ paddingTop: 12, paddingBottom: 96 }}
            ItemSeparatorComponent={() => <View className="h-px bg-border" />}
            renderItem={({ item }) => (
              <OrderListItem
                order={item}
                onPress={(order) =>
                  router.push({ pathname: '/(app)/order/[id]', params: { id: order.id } })
                }
              />
            )}
            refreshControl={
              <RefreshControl
                refreshing={isSyncing}
                onRefresh={() => void syncNow()}
                tintColor={colors.primary}
                colors={[colors.primary]}
                progressBackgroundColor={colors.card}
              />
            }
            ListEmptyComponent={
              <EmptyState
                icon={<ShoppingCart size={32} color={colors.mutedForeground} />}
                title={es.orders.emptyTitle}
                description={es.orders.emptyDescription}
              />
            }
          />
        </FadeInView>
      )}

      <FloatingActionButton
        testID="orders-new"
        label={es.orders.newTitle}
        icon={<Plus size={22} color={colors.primaryForeground} />}
        onPress={() => router.push('/(app)/order/new')}
      />
    </View>
  );
}
