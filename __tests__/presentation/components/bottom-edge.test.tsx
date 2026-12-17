import { StyleSheet, Text } from 'react-native';
import { fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import {
  BOTTOM_FADE_HEIGHT,
  BottomEdge,
  useBottomScrollPadding,
} from '@/presentation/components/ui/bottom-edge';
import { FloatingActionButton } from '@/presentation/components/ui/floating-action-button';

/** A phone with three-button navigation: 48 px of buttons at the bottom. */
const SYSTEM_BAR = 48;
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 48, left: 0, right: 0 }),
}));

describe('bottom of a screen without a footer', () => {
  it('a list ends above the phone buttons and the fade', async () => {
    const { result } = await renderHook(() => useBottomScrollPadding(16));
    expect(result.current).toBe(SYSTEM_BAR + BOTTOM_FADE_HEIGHT + 16);
  });

  it('the edge never takes a touch', async () => {
    await render(<BottomEdge />);
    expect(screen.getByTestId('bottom-edge').props.pointerEvents).toBe('none');
  });

  it('the round "+" shows only its icon, keeps its name for screen readers and clears the buttons', async () => {
    const onPress = jest.fn();
    await render(
      <FloatingActionButton
        testID="fab"
        label="Nueva visita"
        icon={<Text>+</Text>}
        onPress={onPress}
        iconOnly
        overSystemBar
      />,
    );
    expect(screen.queryByText('Nueva visita')).toBeNull();
    const button = screen.getByTestId('fab');
    expect(button.props.accessibilityLabel).toBe('Nueva visita');
    expect(StyleSheet.flatten(button.props.style).bottom).toBe(24 + SYSTEM_BAR);
    fireEvent.press(button);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('over a tab bar the button keeps its label and its usual place', async () => {
    await render(
      <FloatingActionButton testID="fab" label="Nuevo pedido" icon={null} onPress={() => {}} />,
    );
    expect(screen.getByText('Nuevo pedido')).toBeTruthy();
    expect(StyleSheet.flatten(screen.getByTestId('fab').props.style).bottom).toBe(24);
  });
});
