import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

/** Stand-in for the themed sheet: shows its title, description and content while open. */
export function BottomSheet({
  open,
  title,
  description,
  children,
}: {
  open: boolean;
  title?: string;
  description?: string;
  children: ReactNode;
}) {
  if (!open) return null;
  return (
    <View>
      <Text>{title}</Text>
      <Text>{description}</Text>
      {children}
    </View>
  );
}
