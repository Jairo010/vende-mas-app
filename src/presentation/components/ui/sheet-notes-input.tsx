import { useState } from 'react';
import { Keyboard, Pressable, Text, TextInput, View } from 'react-native';
import { useKeyboardHeight } from '@/shared/hooks/use-keyboard-height';
import { es } from '@/shared/i18n/es';
import { FONT_FAMILY, useThemeColors } from '@/theme';

export interface SheetNotesInputProps {
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
  maxLength: number;
  error?: string;
  testID?: string;
}

/** Notes inside a (scrollable) sheet, with a "Listo" that closes the keyboard. */
export function SheetNotesInput({
  value,
  onChangeText,
  placeholder,
  maxLength,
  error,
  testID,
}: SheetNotesInputProps) {
  const colors = useThemeColors();
  const keyboardHeight = useKeyboardHeight();
  const [isFocused, setIsFocused] = useState(false);

  const borderColor = error ? colors.destructive : isFocused ? colors.primary : colors.border;

  return (
    <View>
      <TextInput
        testID={testID}
        value={value}
        onChangeText={onChangeText}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        placeholder={placeholder}
        placeholderTextColor={colors.mutedForeground}
        maxLength={maxLength}
        multiline
        returnKeyType="done"
        submitBehavior="blurAndSubmit"
        style={{
          minHeight: 88,
          maxHeight: 140,
          borderWidth: 1,
          borderColor,
          borderRadius: 12,
          backgroundColor: colors.background,
          color: colors.foreground,
          fontFamily: FONT_FAMILY,
          fontSize: 15,
          paddingHorizontal: 14,
          paddingVertical: 12,
          textAlignVertical: 'top',
        }}
      />
      {isFocused && keyboardHeight > 0 ? (
        <Pressable
          testID={testID ? `${testID}-done` : undefined}
          accessibilityRole="button"
          onPress={() => Keyboard.dismiss()}
          className="self-end px-3 py-2 active:opacity-70"
        >
          <Text className="text-base font-semibold text-primary">{es.common.done}</Text>
        </Pressable>
      ) : null}
      {error ? <Text className="mt-2 text-xs font-medium text-destructive">{error}</Text> : null}
    </View>
  );
}
