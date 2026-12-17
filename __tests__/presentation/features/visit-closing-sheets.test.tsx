import { fireEvent, render } from '@testing-library/react-native';
import { CancelVisitSheet } from '@/presentation/features/visits/cancel-visit-sheet';
import { LoseCustomerSheet } from '@/presentation/features/visits/lose-customer-sheet';
import { es } from '@/shared/i18n/es';

jest.mock('@/presentation/components/ui/bottom-sheet', () =>
  jest.requireActual('../../helpers/bottom-sheet-mock'),
);

describe('Cancelling a visit (app ADR 0032)', () => {
  it('offers only "no time on the route" and "other", and needs the notes', async () => {
    const onConfirm = jest.fn();
    const utils = await render(<CancelVisitSheet open onClose={jest.fn()} onConfirm={onConfirm} />);

    expect(utils.getAllByTestId(/^visit-failure-reason-/)).toHaveLength(2);
    await fireEvent.press(utils.getByText(es.visits.failureReasons.NO_TIME_ON_ROUTE));
    await fireEvent.press(utils.getByTestId('cancel-visit-confirm'));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(utils.getByText(es.visits.validation.notesRequired)).toBeTruthy();

    await fireEvent.changeText(utils.getByTestId('cancel-visit-reason'), 'No alcancé a llegar');
    await fireEvent.press(utils.getByTestId('cancel-visit-confirm'));
    expect(onConfirm).toHaveBeenCalledWith('NO_TIME_ON_ROUTE', 'No alcancé a llegar');
  });
});

describe('Removing the customer from a visit (app ADR 0032)', () => {
  it('asks why and the detail before confirming', async () => {
    const onConfirm = jest.fn();
    const utils = await render(
      <LoseCustomerSheet
        mode="remove"
        open
        isProspect={false}
        onClose={jest.fn()}
        onConfirm={onConfirm}
      />,
    );

    await fireEvent.press(utils.getByTestId('lose-customer-confirm'));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(utils.getByText(es.visits.lose.reasonRequired)).toBeTruthy();
    expect(utils.getByText(es.visits.lose.detailRequired)).toBeTruthy();

    await fireEvent.press(utils.getByText(es.visits.lose.reasons.BUSINESS_CLOSED));
    await fireEvent.changeText(utils.getByTestId('lose-customer-detail'), 'Cerró el local');
    await fireEvent.press(utils.getByTestId('lose-customer-confirm'));
    expect(onConfirm).toHaveBeenCalledWith({
      reason: 'BUSINESS_CLOSED',
      detail: 'Cerró el local',
    });
  });
});
