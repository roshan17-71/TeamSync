import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppText, Button, Card, Screen } from '@/components/ui';
import { colors, spacing } from '@/theme';

export default function IndexScreen() {
  const router = useRouter();

  return (
    <Screen contentStyle={styles.container}>
      <Card style={styles.card}>
        <AppText variant="screenTitle">TeamSync</AppText>
        <AppText variant="body" color={colors.textMuted}>
          Phase 2 Design System is ready. Open the preview screen to inspect all
          theme colors, typography, and components.
        </AppText>
        <View style={styles.actions}>
          <Button
            label="Open Design System Preview"
            onPress={() => router.push('./preview')}
          />
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    justifyContent: 'center',
  },
  card: {
    gap: spacing.md,
  },
  actions: {
    marginTop: spacing.sm,
  },
});
