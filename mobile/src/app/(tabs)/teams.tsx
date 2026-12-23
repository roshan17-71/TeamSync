import React from 'react';
import { StyleSheet } from 'react-native';
import { AppText, EmptyState, Screen } from '@/components/ui';
import { spacing } from '@/theme';

export default function TeamsTabScreen() {
  return (
    <Screen contentStyle={styles.container}>
      <AppText variant="screenTitle">Teams</AppText>
      <EmptyState
        title="Teams coming in Phase 5"
        description="You'll be able to create teams, share invite codes, and manage members here."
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

