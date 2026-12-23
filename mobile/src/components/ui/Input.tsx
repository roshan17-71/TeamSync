import React, { useState } from 'react';
import {
  StyleSheet,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import { AppText } from './AppText';
import { colors, fonts, radius, sizes, spacing } from '@/theme';

export interface InputProps extends TextInputProps {
  label?: string;
  error?: string;
  helperText?: string;
  containerStyle?: ViewStyle;
}

/** Labeled text input with focus highlight and inline error state. */
export function Input({
  label,
  error,
  helperText,
  containerStyle,
  style,
  editable = true,
  multiline = false,
  ...rest
}: InputProps) {
  const [focused, setFocused] = useState(false);

  const borderColor = error
    ? colors.red
    : focused
      ? colors.primary
      : colors.border;

  return (
    <View style={[styles.container, containerStyle]}>
      {label ? (
        <AppText variant="captionMedium" color={colors.navy} style={styles.label}>
          {label}
        </AppText>
      ) : null}

      <TextInput
        editable={editable}
        multiline={multiline}
        placeholderTextColor={colors.textMuted}
        onFocus={(e) => {
          setFocused(true);
          rest.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          rest.onBlur?.(e);
        }}
        style={[
          styles.input,
          multiline && styles.multiline,
          !editable && styles.disabled,
          { borderColor },
          style,
        ]}
        {...rest}
      />

      {error ? (
        <AppText variant="caption" color={colors.red} style={styles.message}>
          {error}
        </AppText>
      ) : helperText ? (
        <AppText variant="caption" color={colors.textMuted} style={styles.message}>
          {helperText}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  label: {
    marginBottom: spacing.xs,
  },
  input: {
    minHeight: sizes.buttonHeight,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderRadius: radius.control,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    color: colors.navy,
  },
  multiline: {
    minHeight: 96,
    textAlignVertical: 'top',
    paddingTop: spacing.md,
  },
  disabled: {
    backgroundColor: colors.background,
    color: colors.textMuted,
  },
  message: {
    marginTop: spacing.xs,
  },
});

