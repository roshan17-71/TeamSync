import React from 'react';
import { StyleSheet } from 'react-native';
import { AppText, EmptyState, Screen } from '@/components/ui';
import { spacing } from '@/theme';

export default function TasksTabScreen() {
  return (
    <Screen contentStyle={styles.container}>
      <AppText variant="screenTitle">My Tasks</AppText>
      <EmptyState
        title="Tasks coming in Phase 6"
        description="Tasks assigned to you across all your teams will appear here."
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingTop: spacing.lg,
    gap: spacing.lg,
  },
});

