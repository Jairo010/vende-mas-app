import { useQuery } from '@tanstack/react-query';
import type { CustomerEntity } from '@/core/entities/customer.entity';
import type { ICustomerRepositoryPort } from '@/core/ports/customer.repository.port';
import { canManageCustomer, type CustomerReach } from '@/core/value-objects/customer-reach';
import { sqliteCustomerRepository } from '@/infrastructure/database/repositories/sqlite-customer.repository';
import { customersKeys } from './customers.keys';

/** Whether the user may edit a customer, or another seller takes care of it (API ADR 0065). */
export function useCanManageCustomer(
  customer: CustomerEntity | null | undefined,
  repository: ICustomerRepositoryPort = sqliteCustomerRepository,
): boolean {
  const { data } = useQuery<CustomerReach | null, Error>({
    queryKey: customersKeys.reach(),
    queryFn: () => repository.getReach(),
  });
  return !customer || canManageCustomer(data ?? null, customer);
}
