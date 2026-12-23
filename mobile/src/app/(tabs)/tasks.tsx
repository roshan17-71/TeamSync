import React, { useCallback, useState } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';
import { Href, useFocusEffect, useRouter } from 'expo-router';
import {
  AppText,
  Chip,
  EmptyState,
  ErrorState,
  Loader,
  Screen,
  TaskRow,
} from '@/components/ui';
import { api, ApiError, TaskItem, TaskPriority, TaskStatus } from '@/lib/api';
import { colors, spacing } from '@/theme';

export default function TasksTabScreen() {
  const router = useRouter();
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<TaskStatus | undefined>(
    undefined,
  );
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | undefined>(
    undefined,
  );
  const [overdueOnly, setOverdueOnly] = useState(false);

  const loadTasks = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const data = await api.listMyTasks({
          status: statusFilter,
          priority: priorityFilter,
          overdue: overdueOnly ? true : undefined,
        });
        setTasks(data);
      } catch (err) {
        setError(
          err instanceof ApiError ? err.message : 'Failed to load your tasks.',
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [statusFilter, priorityFilter, overdueOnly],
  );

  useFocusEffect(
    useCallback(() => {
      loadTasks();
    }, [loadTasks]),
  );

  return (
    <Screen
      scroll
      contentStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => loadTasks(true)}
          tintColor={colors.primary}
        />
      }
    >
      <View style={styles.header}>
        <AppText variant="screenTitle">My Tasks</AppText>
        <AppText variant="body" color={colors.textMuted}>
          Tasks assigned to you across all teams.
        </AppText>
      </View>

      <View style={styles.filtersBlock}>
        <View style={styles.chipsWrap}>
          <Chip
            label="All"
            selected={!statusFilter}
            onPress={() => setStatusFilter(undefined)}
          />
          <Chip
            label="Pending"
            selected={statusFilter === 'pending'}
            onPress={() => setStatusFilter('pending')}
          />
          <Chip
            label="In Progress"
            selected={statusFilter === 'in_progress'}
            onPress={() => setStatusFilter('in_progress')}
          />
          <Chip
            label="Completed"
            selected={statusFilter === 'completed'}
            onPress={() => setStatusFilter('completed')}
          />
        </View>

        <View style={styles.chipsWrap}>
          <Chip
            label="Any priority"
            selected={!priorityFilter}
            onPress={() => setPriorityFilter(undefined)}
          />
          <Chip
            label="High"
            selected={priorityFilter === 'high'}
            onPress={() => setPriorityFilter('high')}
          />
          <Chip
            label="Medium"
            selected={priorityFilter === 'medium'}
            onPress={() => setPriorityFilter('medium')}
          />
          <Chip
            label="Low"
            selected={priorityFilter === 'low'}
            onPress={() => setPriorityFilter('low')}
          />
          <Chip
            label="Overdue"
            selected={overdueOnly}
            onPress={() => setOverdueOnly((v) => !v)}
          />
        </View>
      </View>

      {loading && tasks.length === 0 ? (
        <Loader message="Loading your tasks..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => loadTasks()} />
      ) : tasks.length === 0 ? (
        <EmptyState
          title="No matching tasks"
          description="You have no tasks matching these filters right now."
        />
      ) : (
        <View style={styles.list}>
          {tasks.map((task) => (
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
  filtersBlock: {
    gap: spacing.sm,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  list: {
    gap: spacing.md,
  },
});
