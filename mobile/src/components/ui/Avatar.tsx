import React from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import { AppText } from './AppText';
import { colors, radius } from '@/theme';

export interface AvatarProps {
  name: string;
  size?: number;
  style?: ViewStyle;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/** Circular initials avatar using soft primary tint. */
export function Avatar({ name, size = 40, style }: AvatarProps) {
  const fontSize = Math.max(12, Math.round(size * 0.38));

  return (
    <View
      style={[
        styles.circle,
        { width: size, height: size, borderRadius: radius.pill },
        style,
      ]}
      accessibilityLabel={`${name} avatar`}
    >
      <AppText
        variant="bodyMedium"
        color={colors.primary}
        style={{ fontSize, lineHeight: fontSize + 4 }}
        numberOfLines={1}
      >
        {getInitials(name)}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

