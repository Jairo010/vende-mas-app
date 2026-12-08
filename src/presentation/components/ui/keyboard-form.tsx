import { KeyboardAwareScrollView, KeyboardStickyView } from 'react-native-keyboard-controller';
import { Keyboard, Pressable, Text, View, type ScrollViewProps } from 'react-native';
import { es } from '@/shared/i18n/es';

const DONE_BAR_HEIGHT = 48;
/** Room between what is being typed and the keyboard: the "Listo" bar plus some air. */
const CARET_OFFSET = DONE_BAR_HEIGHT + 72;

/**
 * Scroll of a form: it follows the keyboard so the field being typed stays in sight. Pair it with
 * a `KeyboardDoneBar` at the end of the screen.
 */
export function KeyboardFormScroll(props: ScrollViewProps) {
  return (
    <KeyboardAwareScrollView
      style={{ flex: 1 }}
      bottomOffset={CARET_OFFSET}
      keyboardShouldPersistTaps="handled"
      {...props}
    />
  );
}

/**
 * "Listo" bar over the keyboard, which closes it. It must be the last child of the screen's root
 * view: it sticks to the bottom of the window, out of sight while the keyboard is closed.
 */
export function KeyboardDoneBar() {
  return (
    <KeyboardStickyView
      offset={{ closed: DONE_BAR_HEIGHT, opened: 0 }}
      style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: DONE_BAR_HEIGHT }}
    >
      <View className="flex-1 flex-row justify-end border-t border-border bg-card">
        <Pressable
          testID="keyboard-done"
          accessibilityRole="button"
          onPress={() => Keyboard.dismiss()}
          className="justify-center px-5 active:opacity-70"
        >
          <Text className="text-base font-semibold text-primary">{es.common.done}</Text>
        </Pressable>
      </View>
    </KeyboardStickyView>
  );
}
