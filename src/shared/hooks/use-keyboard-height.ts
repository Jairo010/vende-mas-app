import { useEffect, useState } from 'react';
import { KeyboardEvents } from 'react-native-keyboard-controller';

/** Height of the keyboard over the window (0 while closed), known as soon as it starts to move. */
export function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0);

  useEffect(() => {
    const subscriptions = [
      KeyboardEvents.addListener('keyboardWillShow', (event) => setHeight(event.height)),
      // Its final size: suggestions or another input type may have changed it.
      KeyboardEvents.addListener('keyboardDidShow', (event) => setHeight(event.height)),
      KeyboardEvents.addListener('keyboardWillHide', () => setHeight(0)),
      KeyboardEvents.addListener('keyboardDidHide', () => setHeight(0)),
    ];
    return () => subscriptions.forEach((subscription) => subscription.remove());
  }, []);

  return height;
}
