import React from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import { AlertCircle } from 'lucide-react-native';
import { AppText } from './AppText';
import { Button } from './Button';
import { colors, radius, sizes, spacing } from '@/theme';

export interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  style?: ViewStyle;
}

/** Error display with retry button for failed network or screen loads. */
export function ErrorState({
  title = 'Something went wrong',
  message,
  onRetry,
  retryLabel = 'Try again',
  style,
}: ErrorStateProps) {
  return (
    <View style={[styles.container, style]}>
      <View style={styles.iconCircle}>
        <AlertCircle size={sizes.iconLg} color={colors.red} />
      </View>
      <AppText variant="sectionTitle" color={colors.navy} style={styles.title}>
        {title}
      </AppText>
      <AppText variant="body" color={colors.textMuted} style={styles.message}>
        {message}
      </AppText>
      {onRetry ? (
        <Button
          label={retryLabel}
          variant="secondary"
          onPress={onRetry}
          style={styles.retryBtn}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.sm,
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: radius.pill,
    backgroundColor: colors.redSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  title: {
    textAlign: 'center',
  },
  message: {
    textAlign: 'center',
    maxWidth: 300,
  },
  retryBtn: {
    marginTop: spacing.md,
    minWidth: 160,
  },
});

