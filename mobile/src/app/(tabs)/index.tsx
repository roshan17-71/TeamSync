import React from 'react';
import { StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { AppText, Button, Card, Screen } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { colors, spacing } from '@/theme';

export default function HomeTabScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const displayName =
    (user?.user_metadata?.name as string | undefined) ?? 'Student';

  return (
    <Screen scroll contentStyle={styles.container}>
      <AppText variant="screenTitle">Hi, {displayName}</AppText>
      <Card style={styles.card}>
        <AppText variant="cardTitle">Dashboard coming in Phase 8</AppText>
        <AppText variant="body" color={colors.textMuted}>
          Your stat cards, due-soon banner, and recent tasks will appear here.
        </AppText>
        <Button
          label="Open Design System Preview"
          variant="secondary"
          onPress={() => router.push('/preview')}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingTop: spacing.lg,
    gap: spacing.lg,
  },
  card: {
    gap: spacing.md,
  },
});

