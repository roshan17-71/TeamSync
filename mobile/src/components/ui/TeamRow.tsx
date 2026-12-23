import React from 'react';
import { StyleSheet, View } from 'react-native';
import { ChevronRight, Users } from 'lucide-react-native';
import { AppText } from './AppText';
import { Card } from './Card';
import { Chip } from './Chip';
import { colors, radius, sizes, spacing } from '@/theme';

export interface TeamRowProps {
  name: string;
  description?: string;
  memberCount: number;
  role: 'leader' | 'member';
  onPress?: () => void;
}

/** Team list card showing team name, description, member count, and user role. */
export function TeamRow({
  name,
  description,
  memberCount,
  role,
  onPress,
}: TeamRowProps) {
  return (
    <Card onPress={onPress} style={styles.card} accessibilityLabel={`Team ${name}`}>
      <View style={styles.row}>
        <View style={styles.iconBox}>
          <Users size={sizes.iconMd} color={colors.primary} />
        </View>

        <View style={styles.body}>
          <View style={styles.titleLine}>
            <AppText
              variant="cardTitle"
              color={colors.navy}
              numberOfLines={1}
              style={styles.name}
            >
              {name}
            </AppText>
            <Chip
              label={role === 'leader' ? 'Leader' : 'Member'}
              tone={role === 'leader' ? 'primary' : 'neutral'}
            />
          </View>

          {description ? (
            <AppText variant="caption" color={colors.textMuted} numberOfLines={1}>
              {description}
            </AppText>
          ) : null}

          <AppText variant="caption" color={colors.textMuted}>
            {memberCount} {memberCount === 1 ? 'member' : 'members'}
          </AppText>
        </View>

        {onPress ? (
          <ChevronRight size={sizes.iconMd} color={colors.textMuted} />
        ) : null}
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
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: radius.control,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  body: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  titleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  name: {
    flex: 1,
    minWidth: 0,
  },
});

