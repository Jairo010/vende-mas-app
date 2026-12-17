import { useState } from 'react';
import { RefreshControl, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { Search, Users } from 'lucide-react-native';
import { useCustomerList } from '@/application/hooks/customers/use-customer-list';
import { useFirstLoad } from '@/application/hooks/sync/use-first-load';
import { useSyncNow } from '@/application/hooks/sync/use-sync-now';
import type { CustomerStatus } from '@/core/types/customer.types';
import { ScreenHeader } from '@/presentation/components/common/screen-header';
import { OfflineBanner } from '@/presentation/components/feedback/offline-banner';
import { Chip } from '@/presentation/components/ui/chip';
import { EmptyState } from '@/presentation/components/ui/empty-state';
import { FadeInView } from '@/presentation/components/ui/fade-in-view';
import { Input } from '@/presentation/components/ui/input';
import { ListSkeleton } from '@/presentation/components/ui/skeletons';
import {
  CustomerLookupCard,
  looksLikeIdentification,
} from '@/presentation/features/customers/customer-lookup-card';
import { CustomerListItem } from '@/presentation/features/customers/customer-list-item';
import { useDebouncedValue } from '@/shared/hooks/use-debounced-value';
import { es } from '@/shared/i18n/es';
import { useThemeColors } from '@/theme';
import { useAppRouter } from '@/shared/hooks/use-app-router';

type StatusFilter = CustomerStatus | 'ALL';

const FILTERS: readonly { value: StatusFilter; label: string }[] = [
  { value: 'ALL', label: es.customers.filterAll },
  { value: 'PROSPECT', label: es.customers.statuses.PROSPECT },
  { value: 'ACTIVE', label: es.customers.statuses.ACTIVE },
];

export default function CustomersScreen() {
  const router = useAppRouter();
  const colors = useThemeColors();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('ALL');
  const debouncedSearch = useDebouncedValue(search);
  const { customers, isLoading, loadMore } = useCustomerList({
    search: debouncedSearch,
    status: status === 'ALL' ? undefined : status,
  });
  const { syncNow, isSyncing } = useSyncNow();
  const firstLoad = useFirstLoad();
  const isFiltering = Boolean(debouncedSearch) || status !== 'ALL';
  const loading = isLoading || (firstLoad && !isFiltering && customers.length === 0);
  const openCustomer = (id: string) =>
    router.push({ pathname: '/(app)/customer/[id]', params: { id } });

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader showLogo title={es.customers.title} />
      <OfflineBanner />

      <View className="gap-3 px-4 pt-4">
        <Input
          testID="customers-search"
          value={search}
          onChangeText={setSearch}
          placeholder={es.customers.searchPlaceholder}
          leftIcon={<Search size={18} color={colors.mutedForeground} />}
          showClearButton
          onClear={() => setSearch('')}
          autoCorrect={false}
        />
        <View className="flex-row gap-2">
          {FILTERS.map((filter) => (
            <Chip
              key={filter.value}
              testID={`customers-filter-${filter.value}`}
              label={filter.label}
              selected={status === filter.value}
              onPress={() => setStatus(filter.value)}
            />
          ))}
        </View>
      </View>

      {loading ? (
        <View className="flex-1 pt-3">
          <ListSkeleton leading />
        </View>
      ) : (
        <FadeInView className="flex-1">
          <FlashList
            data={customers}
            keyExtractor={(customer) => customer.id}
            contentContainerStyle={{ paddingTop: 12 }}
            ItemSeparatorComponent={() => <View className="h-px bg-border" />}
            renderItem={({ item }) => (
              <CustomerListItem customer={item} onPress={(customer) => openCustomer(customer.id)} />
            )}
            keyboardShouldPersistTaps="handled"
            onEndReached={loadMore}
            onEndReachedThreshold={1}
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
              looksLikeIdentification(debouncedSearch) ? (
                <View className="p-4">
                  <CustomerLookupCard
                    identification={debouncedSearch}
                    onFound={(customer) => openCustomer(customer.id)}
                  />
                </View>
              ) : (
                <EmptyState
                  icon={<Users size={32} color={colors.mutedForeground} />}
                  title={isFiltering ? es.customers.noMatchesTitle : es.customers.emptyTitle}
                  description={
                    isFiltering ? es.customers.noMatchesDescription : es.customers.emptyDescription
                  }
                />
              )
            }
          />
        </FadeInView>
      )}
    </View>
  );
}
