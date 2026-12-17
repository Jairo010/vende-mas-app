import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import type { ICustomerRepositoryPort } from '@/core/ports/customer.repository.port';
import type { CustomerFilter } from '@/core/types/customer.types';
import { sqliteCustomerRepository } from '@/infrastructure/database/repositories/sqlite-customer.repository';
import { customersKeys } from './customers.keys';

const PAGE_SIZE = 50;

/** Every customer on the phone, read by parts as the list is scrolled. */
export function useCustomerList(
  filter: Pick<CustomerFilter, 'search' | 'status'>,
  repository: ICustomerRepositoryPort = sqliteCustomerRepository,
) {
  const query = useInfiniteQuery({
    queryKey: customersKeys.pages(filter),
    queryFn: ({ pageParam }) =>
      repository.search({ ...filter, limit: PAGE_SIZE, offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (lastPage, pages) =>
      lastPage.length < PAGE_SIZE ? undefined : pages.length * PAGE_SIZE,
    placeholderData: keepPreviousData,
  });

  return {
    customers: query.data?.pages.flat() ?? [],
    isLoading: query.isLoading,
    loadMore: () => {
      if (query.hasNextPage && !query.isFetching) void query.fetchNextPage();
    },
  };
}
