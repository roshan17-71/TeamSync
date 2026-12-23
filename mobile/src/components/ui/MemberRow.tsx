import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { Avatar } from './Avatar';
import { Card } from './Card';
import { Chip } from './Chip';
import { colors, spacing } from '@/theme';

export interface MemberRowProps {
  name: string;
  role: 'leader' | 'member';
  subtitle?: string;
  rightElement?: React.ReactNode;
}

/** Member row with initials avatar, name, role badge, and optional trailing action. */
export function MemberRow({
  name,
  role,
  subtitle,
  rightElement,
}: MemberRowProps) {
  return (
    <Card style={styles.card}>
      <View style={styles.row}>
        <Avatar name={name} size={40} />

        <View style={styles.info}>
          <AppText variant="bodyMedium" color={colors.navy} numberOfLines={1}>
            {name}
          </AppText>
          {subtitle ? (
            <AppText variant="caption" color={colors.textMuted} numberOfLines={1}>
              {subtitle}
            </AppText>
          ) : null}
        </View>

        <View style={styles.trailing}>
          <Chip
            label={role === 'leader' ? 'Leader' : 'Member'}
            tone={role === 'leader' ? 'primary' : 'neutral'}
          />
          {rightElement}
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  info: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  trailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flexShrink: 0,
  },
});

