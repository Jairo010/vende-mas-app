import type { VisitFilter } from '@/core/types/visit.types';

export const visitsKeys = {
  all: ['visits'] as const,
  lists: () => [...visitsKeys.all, 'list'] as const,
  list: (filter: VisitFilter) => [...visitsKeys.lists(), filter] as const,
  rescheduled: (range: { from: string; to: string }) =>
    [...visitsKeys.all, 'rescheduled', range] as const,
  details: () => [...visitsKeys.all, 'detail'] as const,
  detail: (id: string) => [...visitsKeys.details(), id] as const,
  byCustomer: (customerId: string) => [...visitsKeys.all, 'by-customer', customerId] as const,
  active: (customerId: string) => [...visitsKeys.all, 'active', customerId] as const,
  inProgress: (sellerId: string) => [...visitsKeys.all, 'in-progress', sellerId] as const,
  routeDays: () => [...visitsKeys.all, 'route-days'] as const,
};
