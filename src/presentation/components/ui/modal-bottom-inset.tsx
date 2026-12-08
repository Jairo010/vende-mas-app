import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Last child of a bottom `Modal`: keeps its content above the phone's buttons. A Modal is another
 * window, so wrap it in its own `SafeAreaProvider`: the app's insets may not be the Modal's.
 */
export function ModalBottomInset() {
  const insets = useSafeAreaInsets();
  return <View style={{ height: insets.bottom + 20 }} />;
}
