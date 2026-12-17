import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ReceivableEntity } from '@/core/entities/receivable.entity';
import { PaymentForm } from '@/presentation/features/collections/payment-form';

const invoice = (id: string, total: number, issuedAt: string) =>
  ReceivableEntity.create({
    id,
    customerId: 'customer-1',
    customerName: null,
    sellerId: null,
    orderId: null,
    source: 'BILLING',
    documentNumber: id,
    planType: 'SINGLE',
    issuedAt,
    total,
    paidAmount: 0,
    externalPaidAmount: 0,
    status: 'OPEN',
    installments: [
      {
        id: `${id}-1`,
        number: 1,
        dueDate: '2026-12-20T17:00:00.000Z',
        amount: total,
        paidAmount: 0,
        status: 'PENDING',
      },
    ],
    syncStatus: 'SYNCED',
    updatedAt: issuedAt,
  });

describe('PaymentForm (app ADR 0033)', () => {
  const renderForm = async (photoUri: string | null = null) => {
    const onSubmit = jest.fn();
    await render(
      <PaymentForm
        receivables={[
          invoice('F-OLD', 40, '2026-10-01T17:00:00.000Z'),
          invoice('F-NEW', 200, '2026-11-01T17:00:00.000Z'),
        ]}
        overdueOf={() => 0}
        photoUri={photoUri}
        onTakePhoto={jest.fn()}
        onPickPhoto={jest.fn()}
        onChangeMethod={jest.fn()}
        isCapturingPhoto={false}
        onSubmit={onSubmit}
        isSubmitting={false}
      />,
    );
    return onSubmit;
  };

  it('offers cash, transfer and check, with a photo for the transfer', async () => {
    await renderForm();

    expect(screen.getAllByTestId(/^payment-method-/)).toHaveLength(3);
    expect(screen.queryByTestId('payment-take-photo')).toBeNull();
    await fireEvent.press(screen.getByTestId('payment-method-TRANSFER'));
    expect(screen.getByTestId('payment-take-photo')).toBeTruthy();
    expect(screen.getByTestId('payment-pick-photo')).toBeTruthy();
  });

  const fillTransfer = async () => {
    await fireEvent.press(screen.getByTestId('payment-method-TRANSFER'));
    await fireEvent.changeText(screen.getByTestId('payment-amount'), '60');
    await fireEvent.press(screen.getByTestId('payment-submit'));
  };

  it('does not register a transfer without its photo (app ADR 0034)', async () => {
    const onSubmit = await renderForm();
    await fillTransfer();

    await waitFor(() => expect(screen.getByTestId('payment-photo-error')).toBeTruthy());
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('asks a transfer for no number nor bank; a check still needs them (app ADR 0035)', async () => {
    await renderForm();
    await fireEvent.press(screen.getByTestId('payment-method-TRANSFER'));
    expect(screen.queryByTestId('payment-reference')).toBeNull();
    expect(screen.queryByTestId('payment-bank')).toBeNull();

    await fireEvent.press(screen.getByTestId('payment-method-CHECK'));
    expect(screen.getByTestId('payment-reference')).toBeTruthy();
    expect(screen.getByTestId('payment-bank')).toBeTruthy();
  });

  it('registers it with only the photo', async () => {
    const onSubmit = await renderForm('file:///receipt.jpg');
    await fillTransfer();

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ method: 'TRANSFER' })),
    );
  });

  it('takes one amount for the whole debt, without choosing an invoice', async () => {
    const onSubmit = await renderForm();

    expect(screen.queryByTestId(/^payment-receivable-/)).toBeNull();
    expect(screen.queryByTestId(/^payment-target-/)).toBeNull();
    await fireEvent.changeText(screen.getByTestId('payment-amount'), '60');
    await fireEvent.press(screen.getByTestId('payment-submit'));

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ amountValue: 60, method: 'CASH' }),
      ),
    );
  });
});
