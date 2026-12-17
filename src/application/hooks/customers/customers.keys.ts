import type { CustomerFilter } from '@/core/types/customer.types';

export const customersKeys = {
  all: ['customers'] as const,
  lists: () => [...customersKeys.all, 'list'] as const,
  list: (filter: CustomerFilter) => [...customersKeys.lists(), filter] as const,
  /** Apart from `list`: the same filter holds its pages, not a plain list. */
  pages: (filter: CustomerFilter) => [...customersKeys.lists(), 'pages', filter] as const,
  reach: () => [...customersKeys.all, 'reach'] as const,
  details: () => [...customersKeys.all, 'detail'] as const,
  detail: (id: string) => [...customersKeys.details(), id] as const,
  zones: () => [...customersKeys.all, 'zones'] as const,
  products: (customerId: string) => [...customersKeys.all, 'products', customerId] as const,
};
