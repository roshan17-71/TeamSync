import React, { useCallback, useState } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';
import { Href, useFocusEffect, useRouter } from 'expo-router';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Clock,
  FolderKanban,
} from 'lucide-react-native';
import {
  AppText,
  Card,
  EmptyState,
  ErrorState,
  Loader,
  Screen,
  StatCard,
  TaskRow,
} from '@/components/ui';
import { api, ApiError, DashboardData } from '@/lib/api';
import { colors, radius, sizes, spacing } from '@/theme';

export default function HomeTabScreen() {
  const router = useRouter();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const res = await api.getDashboard();
      setData(res);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Could not load dashboard.',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadDashboard();
    }, [loadDashboard]),
  );

  if (loading && !data) {
    return (
      <Screen>
        <Loader fullScreen message="Loading your workspace..." />
      </Screen>
    );
  }

  if (error && !data) {
    return (
      <Screen contentStyle={styles.centered}>
        <ErrorState message={error} onRetry={() => loadDashboard()} />
      </Screen>
    );
  }

  const counts = data?.counts ?? {
    teams: 0,
    pending: 0,
    completed: 0,
    overdue: 0,
  };
  const dueSoon = data?.due_soon_tasks ?? [];
  const upcoming = data?.upcoming_deadlines ?? [];
  const recent = data?.recent_tasks ?? [];

  return (
    <Screen
      scroll
      contentStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => loadDashboard(true)}
          tintColor={colors.primary}
        />
      }
    >
      <View style={styles.header}>
        <AppText variant="screenTitle">
          Hi, {data?.user_name ?? 'Student'}
        </AppText>
        <AppText variant="body" color={colors.textMuted}>
          Here is your team workspace at a glance.
        </AppText>
      </View>

      {/* Four Stat Cards */}
      <View style={styles.grid}>
        <StatCard
          label="Teams"
          value={counts.teams}
          tone="blue"
          icon={<FolderKanban size={sizes.iconMd} color={colors.blue} />}
        />
        <StatCard
          label="Pending"
          value={counts.pending}
          tone="orange"
          icon={<Clock size={sizes.iconMd} color={colors.orange} />}
        />
      </View>

      <View style={styles.grid}>
        <StatCard
          label="Completed"
          value={counts.completed}
          tone="green"
          icon={<CheckCircle2 size={sizes.iconMd} color={colors.green} />}
        />
        <StatCard
          label="Overdue"
          value={counts.overdue}
          tone="red"
          icon={<AlertTriangle size={sizes.iconMd} color={colors.red} />}
        />
      </View>

      {/* New user empty state */}
      {counts.teams === 0 ? (
        <EmptyState
          title="Welcome to TeamSync"
          description="Create your first project team or join an existing team with an invite code."
          actionLabel="Create Team"
          onAction={() => router.push('/teams/create' as Href)}
          secondaryActionLabel="Join Team"
          onSecondaryAction={() => router.push('/teams/join' as Href)}
        />
      ) : (
        <>
          {/* Due-soon in-app reminder banner */}
          {dueSoon.length > 0 ? (
            <Card
              style={styles.bannerCard}
              onPress={() => router.push('/(tabs)/tasks' as Href)}
              accessibilityLabel="Due soon tasks reminder"
            >
              <View style={styles.bannerRow}>
                <View style={styles.bannerIcon}>
                  <Bell size={sizes.iconMd} color={colors.orange} />
                </View>
                <View style={styles.bannerText}>
                  <AppText variant="cardTitle" color={colors.navy}>
                    {dueSoon.length}{' '}
                    {dueSoon.length === 1 ? 'task' : 'tasks'} due soon
                  </AppText>
                  <AppText
                    variant="caption"
                    color={colors.orange}
                    numberOfLines={2}
                  >
                    Due today or tomorrow: {dueSoon.map((t) => t.title).join(', ')}
                  </AppText>
                </View>
              </View>
            </Card>
          ) : null}

          {/* Upcoming Deadlines */}
          <View style={styles.section}>
            <AppText variant="sectionTitle">Upcoming Deadlines</AppText>
            {upcoming.length === 0 ? (
              <Card>
                <AppText variant="body" color={colors.textMuted}>
                  No upcoming deadlines assigned to you.
                </AppText>
              </Card>
            ) : (
              upcoming.map((task) => (
                <TaskRow
                  key={task.id}
                  teamName={task.team_name ?? undefined}
                  title={task.title}
                  status={task.status}
                  priority={task.priority}
                  assigneeName={task.assignee_name}
                  dueDateLabel={task.due_date}
                  isOverdue={task.is_overdue}
                  onPress={() => router.push(`/tasks/${task.id}` as Href)}
                />
              ))
            )}
          </View>

          {/* Recently Updated */}
          <View style={styles.section}>
            <AppText variant="sectionTitle">Recently Updated</AppText>
            {recent.length === 0 ? (
              <Card>
                <AppText variant="body" color={colors.textMuted}>
                  No tasks assigned to you yet.
                </AppText>
              </Card>
            ) : (
              recent.map((task) => (
                <TaskRow
                  key={task.id}
                  teamName={task.team_name ?? undefined}
                  title={task.title}
                  status={task.status}
                  priority={task.priority}
                  assigneeName={task.assignee_name}
                  dueDateLabel={task.due_date}
                  isOverdue={task.is_overdue}
                  onPress={() => router.push(`/tasks/${task.id}` as Href)}
                />
              ))
            )}
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingTop: spacing.lg,
    gap: spacing.lg,
  },
  centered: {
    justifyContent: 'center',
  },
  header: {
    gap: spacing.xs,
  },
  grid: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  bannerCard: {
    backgroundColor: colors.orangeSoft,
    borderColor: colors.orangeSoft,
  },
  bannerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  bannerIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  bannerText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  section: {
    gap: spacing.md,
  },
});
