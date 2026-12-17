import { render, screen } from '@testing-library/react-native';
import { BillingDifferenceNotice } from '@/presentation/features/collections/billing-difference-notice';

describe('BillingDifferenceNotice', () => {
  it('shows nothing when both balances agree', async () => {
    await render(<BillingDifferenceNotice difference={null} />);
    expect(screen.queryByTestId('billing-difference')).toBeNull();
  });

  it('says the payments are not recorded yet', async () => {
    await render(<BillingDifferenceNotice difference={{ toRecord: 30, mismatches: [] }} />);
    expect(screen.getByText(/allá debe .*30.* más/)).toBeTruthy();
    expect(screen.getByText(/aún no se registran en el contable/)).toBeTruthy();
    expect(screen.queryByText(/avisa a la oficina/)).toBeNull();
  });

  it('says by how much an invoice is off', async () => {
    await render(
      <BillingDifferenceNotice
        difference={{
          toRecord: 0,
          mismatches: [{ receivableId: 'a', documentNumber: '001-900', amount: -10 }],
        }}
      />,
    );
    expect(screen.getByText(/allá debe .*10.* menos/)).toBeTruthy();
    expect(screen.getByText(/Factura 001-900: descuadre de .*10/)).toBeTruthy();
    expect(screen.getByText(/avisa a la oficina/)).toBeTruthy();
  });
});
