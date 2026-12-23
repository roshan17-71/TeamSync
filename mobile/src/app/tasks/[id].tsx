import React, { useCallback, useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import {
  Href,
  useFocusEffect,
  useLocalSearchParams,
  useRouter,
} from 'expo-router';
import { ArrowLeft, Calendar, Pencil, Trash2, User } from 'lucide-react-native';
import {
  AppText,
  Button,
  Card,
  Chip,
  ConfirmDialog,
  ErrorState,
  Loader,
  PriorityBadge,
  Screen,
} from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { api, ApiError, TaskItem, TaskStatus } from '@/lib/api';
import { colors, radius, sizes, spacing } from '@/theme';

const STATUS_OPTIONS: { value: TaskStatus; label: string }[] = [
  { value: 'pending', label: 'Pending' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
];

export default function TaskDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();

  const [task, setTask] = useState<TaskItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadTask = useCallback(
    async (isRefresh = false) => {
      if (!id) return;
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);
      setActionError(null);
      try {
        const data = await api.getTask(id);
        setTask(data);
      } catch (err) {
        setError(
          err instanceof ApiError ? err.message : 'Could not load task.',
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [id],
  );

  useFocusEffect(
    useCallback(() => {
      loadTask();
    }, [loadTask]),
  );

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/tasks' as Href);
    }
  };

  const handleStatusChange = async (nextStatus: TaskStatus) => {
    if (!task || task.status === nextStatus || updatingStatus) return;
    setActionError(null);
    setUpdatingStatus(true);
    try {
      const updated = await api.updateTaskStatus(task.id, nextStatus);
      setTask({ ...updated, my_role: task.my_role });
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : 'Could not update status.',
      );
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleDelete = async () => {
    if (!task) return;
    setDeleting(true);
    try {
      await api.deleteTask(task.id);
      setDeleteDialogOpen(false);
      goBack();
    } catch (err) {
      setDeleteDialogOpen(false);
      setActionError(
        err instanceof ApiError ? err.message : 'Could not delete task.',
      );
    } finally {
      setDeleting(false);
    }
  };

  if (loading && !task) {
    return (
      <Screen>
        <Loader fullScreen message="Loading task..." />
      </Screen>
    );
  }

  if (error || !task) {
    return (
      <Screen contentStyle={styles.centered}>
        <ErrorState
          message={error ?? 'Task not found'}
          onRetry={() => loadTask()}
        />
        <Button label="Go Back" variant="secondary" onPress={goBack} />
      </Screen>
    );
  }

  const isLeader = task.my_role === 'leader';
  const isAssignee = task.assignee_id === user?.id;
  const canChangeStatus = isLeader || isAssignee;

  return (
    <Screen
      scroll
      contentStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => loadTask(true)}
          tintColor={colors.primary}
        />
      }
    >
      <View style={styles.topBar}>
        <Pressable
          onPress={goBack}
          style={styles.iconBtn}
          accessibilityLabel="Go back"
        >
          <ArrowLeft size={sizes.iconLg} color={colors.navy} />
        </Pressable>
        <View style={styles.headerText}>
          {task.team_name ? (
            <AppText variant="caption" color={colors.textMuted} numberOfLines={1}>
              {task.team_name}
            </AppText>
          ) : null}
          <AppText variant="sectionTitle" numberOfLines={2}>
            {task.title}
          </AppText>
        </View>
        {isLeader ? (
          <View style={styles.headerActions}>
            <Pressable
              onPress={() =>
                router.push(`/tasks/form?taskId=${task.id}` as Href)
              }
              style={styles.iconBtn}
              accessibilityLabel="Edit task"
            >
              <Pencil size={sizes.iconMd} color={colors.primary} />
            </Pressable>
            <Pressable
              onPress={() => setDeleteDialogOpen(true)}
              style={styles.iconBtn}
              accessibilityLabel="Delete task"
            >
              <Trash2 size={sizes.iconMd} color={colors.red} />
            </Pressable>
          </View>
        ) : null}
      </View>

      {actionError ? (
        <View style={styles.errorBanner}>
          <AppText variant="caption" color={colors.red}>
            {actionError}
          </AppText>
        </View>
      ) : null}

      <Card style={styles.card}>
        <View style={styles.badgesRow}>
          <PriorityBadge priority={task.priority} />
          {task.is_overdue ? <Chip label="Overdue" tone="red" /> : null}
        </View>

        {task.description ? (
          <AppText variant="body" color={colors.navy}>
            {task.description}
          </AppText>
        ) : (
          <AppText variant="body" color={colors.textMuted}>
            No description provided.
          </AppText>
        )}

        <View style={styles.metaList}>
          <View style={styles.metaRow}>
            <User size={16} color={colors.textMuted} />
            <AppText variant="caption" color={colors.textMuted}>
              {task.assignee_name
                ? `Assigned to ${task.assignee_name}`
                : 'Unassigned'}
            </AppText>
          </View>

          <View style={styles.metaRow}>
            <Calendar
              size={16}
              color={task.is_overdue ? colors.red : colors.textMuted}
            />
            <AppText
              variant="caption"
              color={task.is_overdue ? colors.red : colors.textMuted}
            >
              {task.due_date ? `Due ${task.due_date}` : 'No due date'}
            </AppText>
          </View>
        </View>
      </Card>

      <Card style={styles.card}>
        <AppText variant="cardTitle">Status</AppText>
        <View style={styles.chipsWrap}>
          {STATUS_OPTIONS.map((opt) => (
            <Chip
              key={opt.value}
              label={opt.label}
              selected={task.status === opt.value}
              onPress={
                canChangeStatus
                  ? () => handleStatusChange(opt.value)
                  : undefined
              }
              disabled={updatingStatus}
            />
          ))}
        </View>
        {!canChangeStatus ? (
          <AppText variant="caption" color={colors.textMuted}>
            Only a team leader or the assigned member can change status.
          </AppText>
        ) : null}
      </Card>

      <Card style={styles.card}>
        <AppText variant="cardTitle">Comments</AppText>
        <AppText variant="body" color={colors.textMuted}>
          Task comments will be added in Phase 7.
        </AppText>
      </Card>

      <ConfirmDialog
        visible={deleteDialogOpen}
        title="Delete task?"
        message={`Delete "${task.title}"? This action cannot be undone.`}
        confirmLabel="Delete"
        destructive
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteDialogOpen(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingTop: spacing.md,
    gap: spacing.lg,
  },
  centered: {
    justifyContent: 'center',
    gap: spacing.md,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  iconBtn: {
    width: sizes.minTapTarget,
    height: sizes.minTapTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
    paddingTop: spacing.xs,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  errorBanner: {
    backgroundColor: colors.redSoft,
    borderRadius: radius.control,
    padding: spacing.md,
  },
  card: {
    gap: spacing.md,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  metaList: {
    gap: spacing.sm,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
});

