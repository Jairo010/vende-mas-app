import { fireEvent, render } from '@testing-library/react-native';
import { OrderEntity, type OrderProps } from '@/core/entities/order.entity';
import { Input } from '@/presentation/components/ui/input';
import { VisitOrdersCard } from '@/presentation/features/visits/visit-orders-card';
import { es } from '@/shared/i18n/es';

const order = (overrides: Partial<OrderProps> = {}) =>
  OrderEntity.create({
    id: 'order-1',
    orderNumber: null,
    sellerOrderNumber: null,
    customerId: 'customer-1',
    customerName: 'Lubricadora El Pana',
    visitId: 'visit-1',
    sellerId: 'seller-1',
    status: 'CONFIRMED',
    subtotal: 10,
    discountTotal: 0,
    taxTotal: 1.5,
    total: 11.5,
    estimatedDeliveryDate: null,
    paymentPlan: { type: 'CASH' } as unknown as OrderProps['paymentPlan'],
    notes: null,
    billingSyncStatus: 'PENDING' as OrderProps['billingSyncStatus'],
    invoiceNumber: null,
    invoicedAt: null,
    priceAdjustments: [],
    items: [],
    syncStatus: 'PENDING',
    createdAt: '2026-12-07T15:00:00.000Z',
    updatedAt: '2026-12-07T15:00:00.000Z',
    ...overrides,
  });

describe('One sale per visit (app ADR 0025)', () => {
  it('lets the first sale be taken', async () => {
    const onTakeOrder = jest.fn();
    const utils = await render(<VisitOrdersCard orders={[]} onTakeOrder={onTakeOrder} />);

    await fireEvent.press(utils.getByTestId('visit-take-order'));

    expect(onTakeOrder).toHaveBeenCalledTimes(1);
  });

  it('blocks a second sale and says how to correct the first', async () => {
    const onTakeOrder = jest.fn();
    const utils = await render(<VisitOrdersCard orders={[order()]} onTakeOrder={onTakeOrder} />);

    await fireEvent.press(utils.getByTestId('visit-take-order'));

    expect(onTakeOrder).not.toHaveBeenCalled();
    expect(utils.getByText(es.visits.order.alreadyTaken)).toBeTruthy();
  });

  it('does not count cancelled sales nor those refused before being numbered', () => {
    expect(order().isStanding()).toBe(true);
    expect(order({ status: 'CANCELLED' }).isStanding()).toBe(false);
    expect(order({ syncStatus: 'REJECTED' }).isStanding()).toBe(false);
    // Only the correction was refused: the sale itself is on the server.
    expect(order({ syncStatus: 'REJECTED', orderNumber: 'ORD-000231' }).isStanding()).toBe(true);
  });
});

describe('Notes', () => {
  it('close the keyboard with its own "done" key', async () => {
    const utils = await render(<Input testID="notes" multiline />);

    expect(utils.getByTestId('notes').props).toMatchObject({
      returnKeyType: 'done',
      submitBehavior: 'blurAndSubmit',
    });
  });
});
