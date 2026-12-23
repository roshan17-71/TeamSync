import React from 'react';
import { Text, TextProps, StyleSheet } from 'react-native';
import { colors, typography, TypographyVariant } from '@/theme';

export interface AppTextProps extends TextProps {
  variant?: TypographyVariant;
  color?: string;
}

/** Typography primitive that applies theme font family, size, line height, and default navy color. */
export function AppText({
  variant = 'body',
  color = colors.navy,
  style,
  ...rest
}: AppTextProps) {
  return (
    <Text
      style={[styles.base, typography[variant], { color }, style]}
      {...rest}
    />
  );
}

const styles = StyleSheet.create({
  base: {
    includeFontPadding: false,
  },
});

