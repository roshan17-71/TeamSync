import React from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import { AppText } from './AppText';
import { colors, radius, spacing } from '@/theme';

export type TaskPriority = 'low' | 'medium' | 'high';

export interface PriorityBadgeProps {
  priority: TaskPriority;
  style?: ViewStyle;
}

const PRIORITY_STYLES: Record<
  TaskPriority,
  { label: string; bg: string; fg: string }
> = {
  low: { label: 'Low', bg: colors.greenSoft, fg: colors.green },
  medium: { label: 'Medium', bg: colors.orangeSoft, fg: colors.orange },
  high: { label: 'High', bg: colors.redSoft, fg: colors.red },
};

/** Priority pill combining color and explicit text label. */
export function PriorityBadge({ priority, style }: PriorityBadgeProps) {
  const cfg = PRIORITY_STYLES[priority];

  return (
    <View style={[styles.badge, { backgroundColor: cfg.bg }, style]}>
      <View style={[styles.dot, { backgroundColor: cfg.fg }]} />
      <AppText variant="captionMedium" color={cfg.fg} numberOfLines={1}>
        {cfg.label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.xs + 2,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: radius.pill,
  },
});

