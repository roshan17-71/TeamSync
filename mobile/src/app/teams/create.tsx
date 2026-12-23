import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Href, useRouter } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { AppText, Button, Card, Input, Screen } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { colors, radius, sizes, spacing } from '@/theme';

export default function CreateTeamScreen() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleCreate = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Team name is required.');
      return;
    }
    if (trimmed.length > 60) {
      setError('Team name must be 60 characters or fewer.');
      return;
    }

    setError(null);
    setLoading(true);
    try {
      const created = await api.createTeam(trimmed, description.trim());
      router.replace(`/teams/${created.id}` as Href);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to create team.',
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
        <AppText variant="sectionTitle">Create Team</AppText>
      </View>

      <Card style={styles.card}>
        <AppText variant="body" color={colors.textMuted}>
          You will become the team leader automatically and receive an 8-character
          invite code to share with teammates.
        </AppText>

        {error ? (
          <View style={styles.errorBanner}>
            <AppText variant="caption" color={colors.red}>
              {error}
            </AppText>
          </View>
        ) : null}

        <Input
          label="Team Name"
          placeholder="e.g. CS Capstone Group 4"
          value={name}
          onChangeText={setName}
          maxLength={60}
          editable={!loading}
        />

        <Input
          label="Description (optional)"
          placeholder="What is this team working on?"
          value={description}
          onChangeText={setDescription}
          multiline
          editable={!loading}
        />

        <Button
          label="Create Team"
          onPress={handleCreate}
          loading={loading}
        />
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

