import React, { useCallback, useState } from 'react';
import { Modal, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { Href, useFocusEffect, useRouter } from 'expo-router';
import { SlidersHorizontal, X } from 'lucide-react-native';
import {
  AppText,
  Button,
  Chip,
  EmptyState,
  ErrorState,
  Loader,
  Screen,
  TaskRow,
} from '@/components/ui';
import { api, ApiError, TaskItem, TaskPriority, TaskStatus } from '@/lib/api';
import { colors, radius, sizes, spacing } from '@/theme';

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
  const [filterModalOpen, setFilterModalOpen] = useState(false);

  const activeCount = [statusFilter, priorityFilter, overdueOnly || undefined].filter(
    Boolean,
  ).length;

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

      <View style={styles.filterBar}>
        <AppText variant="captionMedium" color={colors.textMuted}>
          {tasks.length} {tasks.length === 1 ? 'task' : 'tasks'}
          {activeCount > 0 ? ' (filtered)' : ''}
        </AppText>
        <View style={styles.filterBarActions}>
          {activeCount > 0 ? (
            <Chip
              label="Clear"
              tone="red"
              onPress={() => {
                setStatusFilter(undefined);
                setPriorityFilter(undefined);
                setOverdueOnly(false);
              }}
            />
          ) : null}
          <Pressable
            onPress={() => setFilterModalOpen(true)}
            style={({ pressed }) => [
              styles.filterBtn,
              activeCount > 0 && styles.filterBtnActive,
              pressed && styles.filterBtnPressed,
            ]}
            accessibilityRole="button"
            accessibilityLabel="Filter my tasks"
          >
            <SlidersHorizontal
              size={sizes.iconSm}
              color={activeCount > 0 ? colors.white : colors.primary}
            />
            <AppText
              variant="captionMedium"
              color={activeCount > 0 ? colors.white : colors.primary}
            >
              Filter{activeCount > 0 ? ` (${activeCount})` : ''}
            </AppText>
          </Pressable>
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

      <Modal
        visible={filterModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setFilterModalOpen(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setFilterModalOpen(false)}
        >
          <Pressable
            style={styles.modalCard}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.modalHeader}>
              <AppText variant="sectionTitle">Filter My Tasks</AppText>
              <Pressable
                onPress={() => setFilterModalOpen(false)}
                style={styles.closeBtn}
                accessibilityLabel="Close filters"
              >
                <X size={sizes.iconMd} color={colors.navy} />
              </Pressable>
            </View>

            <View style={styles.filterSection}>
              <AppText variant="captionMedium" color={colors.textMuted}>
                Status
              </AppText>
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
            </View>

            <View style={styles.filterSection}>
              <AppText variant="captionMedium" color={colors.textMuted}>
                Priority
              </AppText>
              <View style={styles.chipsWrap}>
                <Chip
                  label="Any"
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
              </View>
            </View>

            <View style={styles.filterSection}>
              <AppText variant="captionMedium" color={colors.textMuted}>
                Deadline
              </AppText>
              <View style={styles.chipsWrap}>
                <Chip
                  label="Overdue only"
                  selected={overdueOnly}
                  onPress={() => setOverdueOnly((v) => !v)}
                />
              </View>
            </View>

            <View style={styles.modalActions}>
              <Button
                label="Reset"
                variant="secondary"
                onPress={() => {
                  setStatusFilter(undefined);
                  setPriorityFilter(undefined);
                  setOverdueOnly(false);
                }}
                style={styles.flex1}
              />
              <Button
                label="Done"
                onPress={() => setFilterModalOpen(false)}
                style={styles.flex1}
              />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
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
  filterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  filterBarActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  filterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: sizes.minTapTarget,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  filterBtnActive: {
    backgroundColor: colors.primary,
  },
  filterBtnPressed: {
    opacity: 0.85,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  list: {
    gap: spacing.md,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    gap: spacing.lg,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterSection: {
    gap: spacing.sm,
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  flex1: {
    flex: 1,
  },
});
