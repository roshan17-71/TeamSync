import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Href, useRouter } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { AppText, Button, Card, Input, Screen } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { colors, radius, sizes, spacing } from '@/theme';

export default function JoinTeamScreen() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleJoin = async () => {
    const cleaned = code.trim().toUpperCase();
    if (cleaned.length !== 8) {
      setError('Enter the 8-character invite code.');
      return;
    }

    setError(null);
    setLoading(true);
    try {
      const joined = await api.joinTeam(cleaned);
      router.replace(`/teams/${joined.id}` as Href);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Could not join team.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen scroll keyboardAvoiding contentStyle={styles.container}>
      <View style={styles.topBar}>
        <Pressable
          onPress={() => router.back()}
          style={styles.backBtn}
          accessibilityLabel="Go back"
        >
          <ArrowLeft size={sizes.iconLg} color={colors.navy} />
        </Pressable>
        <AppText variant="sectionTitle">Join Team</AppText>
      </View>

      <Card style={styles.card}>
        <AppText variant="body" color={colors.textMuted}>
          Ask your team leader for their 8-character invite code.
        </AppText>

        {error ? (
          <View style={styles.errorBanner}>
            <AppText variant="caption" color={colors.red}>
              {error}
            </AppText>
          </View>
        ) : null}

        <Input
          label="Invite Code"
          placeholder="e.g. AB3K9P2Q"
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={8}
          value={code}
          onChangeText={(value) => {
            setCode(value.toUpperCase());
            setError(null);
          }}
          editable={!loading}
        />

        <Button label="Join Team" onPress={handleJoin} loading={loading} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingTop: spacing.md,
    gap: spacing.lg,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  backBtn: {
    width: sizes.minTapTarget,
    height: sizes.minTapTarget,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -spacing.sm,
  },
  card: {
    gap: spacing.md,
  },
  errorBanner: {
    backgroundColor: colors.redSoft,
    borderRadius: radius.control,
    padding: spacing.md,
  },
});

