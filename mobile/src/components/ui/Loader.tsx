import React from 'react';
import { ActivityIndicator, StyleSheet, View, ViewStyle } from 'react-native';
import { AppText } from './AppText';
import { colors, spacing } from '@/theme';

export interface LoaderProps {
  message?: string;
  fullScreen?: boolean;
  style?: ViewStyle;
}

/** Centered loading spinner with optional status message. */
export function Loader({ message, fullScreen = false, style }: LoaderProps) {
  return (
    <View style={[styles.container, fullScreen && styles.fullScreen, style]}>
      <ActivityIndicator size="large" color={colors.primary} />
      {message ? (
        <AppText variant="body" color={colors.textMuted} style={styles.message}>
          {message}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  fullScreen: {
    flex: 1,
  },
  message: {
    marginTop: spacing.md,
    textAlign: 'center',
  },
});

