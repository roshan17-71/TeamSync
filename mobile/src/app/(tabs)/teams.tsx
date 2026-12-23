import React, { useCallback, useState } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';
import { Href, useFocusEffect, useRouter } from 'expo-router';
import { Plus, UserPlus } from 'lucide-react-native';
import {
  AppText,
  Button,
  EmptyState,
  ErrorState,
  Loader,
  Screen,
  TeamRow,
} from '@/components/ui';
import { api, ApiError, TeamSummary } from '@/lib/api';
import { colors, sizes, spacing } from '@/theme';

export default function TeamsTabScreen() {
  const router = useRouter();
  const [teams, setTeams] = useState<TeamSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadTeams = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const data = await api.listTeams();
      setTeams(data);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to load your teams.',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadTeams();
    }, [loadTeams]),
  );

  if (loading && teams.length === 0) {
    return (
      <Screen>
        <Loader fullScreen message="Loading teams..." />
      </Screen>
    );
  }

  return (
    <Screen
      scroll
      contentStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => loadTeams(true)}
          tintColor={colors.primary}
        />
      }
    >
      <View style={styles.header}>
        <AppText variant="screenTitle">Teams</AppText>
        <AppText variant="body" color={colors.textMuted}>
          Create a project team or join one with an invite code.
        </AppText>
      </View>

      <View style={styles.actionsRow}>
        <Button
          label="Create Team"
          onPress={() => router.push('/teams/create' as Href)}
          leftIcon={<Plus size={sizes.iconMd} color={colors.white} />}
          style={styles.actionBtn}
        />
        <Button
          label="Join Team"
          variant="secondary"
          onPress={() => router.push('/teams/join' as Href)}
          leftIcon={<UserPlus size={sizes.iconMd} color={colors.primary} />}
          style={styles.actionBtn}
        />
      </View>

      {error ? (
        <ErrorState message={error} onRetry={() => loadTeams()} />
      ) : teams.length === 0 ? (
        <EmptyState
          title="No teams yet"
          description="Create a new team to invite classmates, or join an existing team with an 8-character code."
          actionLabel="Create Team"
          onAction={() => router.push('/teams/create' as Href)}
          secondaryActionLabel="Join Team"
          onSecondaryAction={() => router.push('/teams/join' as Href)}
        />
      ) : (
        <View style={styles.list}>
          {teams.map((team) => (
            <TeamRow
              key={team.id}
              name={team.name}
              description={team.description || undefined}
              memberCount={team.member_count}
              role={team.role}
              onPress={() => router.push(`/teams/${team.id}` as Href)}
            />
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingTop: spacing.lg,
    gap: spacing.lg,
  },
  header: {
    gap: spacing.xs,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  actionBtn: {
    flex: 1,
  },
  list: {
    gap: spacing.md,
  },
});
