import React from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import { Inbox } from 'lucide-react-native';
import { AppText } from './AppText';
import { Button } from './Button';
import { colors, radius, sizes, spacing } from '@/theme';

export interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  style?: ViewStyle;
}

/** Friendly empty-state placeholder with icon, message, and optional CTAs. */
export function EmptyState({
  title,
  description,
  icon,
  actionLabel,
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
  style,
}: EmptyStateProps) {
  return (
    <View style={[styles.container, style]}>
      <View style={styles.iconCircle}>
        {icon ?? <Inbox size={sizes.iconLg} color={colors.primary} />}
      </View>
      <AppText variant="sectionTitle" color={colors.navy} style={styles.title}>
        {title}
      </AppText>
      {description ? (
        <AppText variant="body" color={colors.textMuted} style={styles.description}>
          {description}
        </AppText>
      ) : null}

      {actionLabel && onAction ? (
        <View style={styles.actions}>
          <Button label={actionLabel} onPress={onAction} />
          {secondaryActionLabel && onSecondaryAction ? (
            <Button
              label={secondaryActionLabel}
              variant="secondary"
              onPress={onSecondaryAction}
            />
          ) : null}
        </View>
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
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  title: {
    textAlign: 'center',
  },
  description: {
    textAlign: 'center',
    maxWidth: 300,
  },
  actions: {
    width: '100%',
    maxWidth: 280,
    marginTop: spacing.md,
    gap: spacing.sm,
  },
});

