import { useCallback, useEffect, useRef, type ReactNode } from 'react';
import { Keyboard, Text, View } from 'react-native';
import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetScrollView,
  BottomSheetView,
  type BottomSheetBackdropProps,
  type BottomSheetScrollViewMethods,
} from '@gorhom/bottom-sheet';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeyboardHeight } from '@/shared/hooks/use-keyboard-height';
import { useThemeColors } from '@/theme';

/** The sheet finishes growing over the keyboard before its content scrolls. */
const SETTLE_MS = 350;

export interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  /** Omit to size the sheet to its content. */
  snapPoints?: (string | number)[];
  /** Long content (lists of options): it scrolls inside the sheet instead of being cut. */
  scrollable?: boolean;
  children: ReactNode;
  testID?: string;
}

/**
 * Themed sheet over @gorhom/bottom-sheet (replaces the copied `Modal` sheets). Controlled
 * with `open` / `onClose`; requires `BottomSheetModalProvider` (in AppProviders).
 */
export function BottomSheet({
  open,
  onClose,
  title,
  description,
  snapPoints,
  scrollable = false,
  children,
  testID,
}: BottomSheetProps) {
  const ref = useRef<BottomSheetModal>(null);
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const isPresented = useRef(false);
  const scrollRef = useRef<BottomSheetScrollViewMethods>(null);
  const keyboardHeight = useKeyboardHeight();

  useEffect(() => {
    if (open) {
      isPresented.current = true;
      ref.current?.present();
    } else if (isPresented.current) {
      // Only a presented sheet: the library leaves any other one marked as dismissing, and a sheet
      // marked that way silently refuses to render when it is presented later.
      ref.current?.dismiss();
    }
  }, [open]);

  const handleDismiss = useCallback(() => {
    isPresented.current = false;
    onClose();
  }, [onClose]);

  // Too tall to fit above the keyboard: its end (what is typed and the buttons) is what matters.
  useEffect(() => {
    if (!open || keyboardHeight === 0) return;
    const timer = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [open, keyboardHeight]);

  // Its keyboard leaves with it: otherwise Android hands it to the first field of the screen below.
  const handleAnimate = useCallback((_from: number, to: number) => {
    if (to === -1) Keyboard.dismiss();
  }, []);

  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...props}
        appearsOnIndex={0}
        disappearsOnIndex={-1}
        opacity={0.6}
        pressBehavior="close"
      />
    ),
    [],
  );

  const contentStyle = { paddingHorizontal: 20, paddingBottom: Math.max(insets.bottom, 16) + 8 };
  // The sheet grows by the keyboard's height, so its content sits above it. Fields inside must be
  // React Native's: with gorhom's own input the sheet would also move by itself.
  const keyboardSpace =
    open && keyboardHeight > 0 ? (
      <View style={{ height: Math.max(0, keyboardHeight - insets.bottom) }} />
    ) : null;
  const header = title ? (
    <View className="mb-4">
      <Text className="text-lg font-bold text-foreground">{title}</Text>
      {description ? (
        <Text className="mt-1 text-sm text-muted-foreground">{description}</Text>
      ) : null}
    </View>
  ) : null;

  return (
    <BottomSheetModal
      ref={ref}
      snapPoints={snapPoints}
      enableDynamicSizing={!snapPoints}
      topInset={insets.top}
      onAnimate={handleAnimate}
      onDismiss={handleDismiss}
      backdropComponent={renderBackdrop}
      backgroundStyle={{ backgroundColor: colors.card }}
      handleIndicatorStyle={{ backgroundColor: colors.mutedForeground, width: 40 }}
    >
      {scrollable ? (
        <BottomSheetScrollView
          ref={scrollRef}
          testID={testID}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={contentStyle}
        >
          {header}
          {children}
          {keyboardSpace}
        </BottomSheetScrollView>
      ) : (
        <BottomSheetView testID={testID} style={contentStyle}>
          {header}
          {children}
          {keyboardSpace}
        </BottomSheetView>
      )}
    </BottomSheetModal>
  );
}
