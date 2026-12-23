import React from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import { AppText } from './AppText';
import { colors, radius, spacing } from '@/theme';

export type StatCardTone = 'blue' | 'orange' | 'green' | 'red' | 'primary';

export interface StatCardProps {
  label: string;
  value: string | number;
  tone?: StatCardTone;
  icon?: React.ReactNode;
  style?: ViewStyle;
}

const TONE_COLORS: Record<StatCardTone, { bg: string; accent: string }> = {
  blue: { bg: colors.blueSoft, accent: colors.blue },
  orange: { bg: colors.orangeSoft, accent: colors.orange },
  green: { bg: colors.greenSoft, accent: colors.green },
  red: { bg: colors.redSoft, accent: colors.red },
  primary: { bg: colors.primarySoft, accent: colors.primary },
};

/** Colored dashboard stat tile displaying a metric, label, and optional icon. */
export function StatCard({
  label,
  value,
  tone = 'primary',
  icon,
  style,
}: StatCardProps) {
  const palette = TONE_COLORS[tone];

  return (
    <View style={[styles.card, { backgroundColor: palette.bg }, style]}>
      <View style={styles.topRow}>
        <AppText variant="screenTitle" color={colors.navy} numberOfLines={1}>
          {value}
        </AppText>
        {icon ? (
          <View style={[styles.iconWrap, { backgroundColor: colors.surface }]}>
            {icon}
          </View>
        ) : null}
      </View>
      <AppText variant="captionMedium" color={palette.accent} numberOfLines={1}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    minWidth: 140,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

