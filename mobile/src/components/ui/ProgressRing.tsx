import React from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { AppText } from './AppText';
import { colors } from '@/theme';

export interface ProgressRingProps {
  /** Completion percentage from 0 to 100. */
  progress: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
  style?: ViewStyle;
}

/** Circular SVG progress ring with centered percentage readout. */
export function ProgressRing({
  progress,
  size = 112,
  strokeWidth = 10,
  label,
  style,
}: ProgressRingProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(progress)));
  const r = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * r;
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <View style={[styles.container, { width: size, height: size }, style]}>
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={colors.primarySoft}
          strokeWidth={strokeWidth}
          fill="none"
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={colors.primary}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={strokeDashoffset}
          rotation="-90"
          origin={`${size / 2}, ${size / 2}`}
          fill="none"
        />
      </Svg>
      <View style={styles.center}>
        <AppText variant="sectionTitle" color={colors.navy}>
          {clamped}%
        </AppText>
        {label ? (
          <AppText variant="caption" color={colors.textMuted} numberOfLines={1}>
            {label}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
});

