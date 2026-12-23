import React from 'react';
import { Pressable, StyleSheet, View, ViewStyle } from 'react-native';
import { AppText } from './AppText';
import { colors, radius, sizes, spacing } from '@/theme';

export type ChipTone = 'primary' | 'neutral' | 'green' | 'orange' | 'red' | 'blue';

export interface ChipProps {
  label: string;
  selected?: boolean;
  tone?: ChipTone;
  onPress?: () => void;
  disabled?: boolean;
  style?: ViewStyle;
}

const TONE_MAP: Record<ChipTone, { bg: string; fg: string; border: string }> = {
  primary: { bg: colors.primarySoft, fg: colors.primary, border: colors.primarySoft },
  neutral: { bg: colors.surface, fg: colors.textMuted, border: colors.border },
  green: { bg: colors.greenSoft, fg: colors.green, border: colors.greenSoft },
  orange: { bg: colors.orangeSoft, fg: colors.orange, border: colors.orangeSoft },
  red: { bg: colors.redSoft, fg: colors.red, border: colors.redSoft },
  blue: { bg: colors.blueSoft, fg: colors.blue, border: colors.blueSoft },
};

/** Pill-shaped filter or status chip. Interactive when onPress is provided. */
export function Chip({
  label,
  selected = false,
  tone = 'neutral',
  onPress,
  disabled = false,
  style,
}: ChipProps) {
  const palette = selected
    ? { bg: colors.primary, fg: colors.white, border: colors.primary }
    : TONE_MAP[tone];

  const content = (
    <AppText variant="captionMedium" color={palette.fg} numberOfLines={1}>
      {label}
    </AppText>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityState={{ selected, disabled }}
        style={({ pressed }) => [
          styles.base,
          styles.interactive,
          { backgroundColor: palette.bg, borderColor: palette.border },
          pressed && !disabled && styles.pressed,
          disabled && styles.disabled,
          style,
        ]}
      >
        {content}
      </Pressable>
    );
  }

  return (
    <View
      style={[
        styles.base,
        { backgroundColor: palette.bg, borderColor: palette.border },
        style,
      ]}
    >
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    alignSelf: 'flex-start',
    alignItems: 'center',
    justifyContent: 'center',
  },
  interactive: {
    minHeight: sizes.minTapTarget,
    paddingHorizontal: spacing.lg,
  },
  pressed: {
    opacity: 0.82,
  },
  disabled: {
    opacity: 0.48,
  },
});

