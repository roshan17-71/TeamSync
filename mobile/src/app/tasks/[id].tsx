import React, { useCallback, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import {
  Href,
  useFocusEffect,
  useLocalSearchParams,
  useRouter,
} from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  Calendar,
  Pencil,
  Send,
  Trash2,
  User,
} from 'lucide-react-native';
import {
  AppText,
  Avatar,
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
import { api, ApiError, CommentItem, TaskItem, TaskStatus } from '@/lib/api';
import { colors, fonts, radius, sizes, spacing } from '@/theme';

const STATUS_OPTIONS: { value: TaskStatus; label: string }[] = [
  { value: 'pending', label: 'Pending' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
];

function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export default function TaskDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();

  const [task, setTask] = useState<TaskItem | null>(null);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [commentText, setCommentText] = useState('');
  const [postingComment, setPostingComment] = useState(false);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadTaskAndComments = useCallback(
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
        const [taskData, commentList] = await Promise.all([
          api.getTask(id),
          api.listComments(id),
        ]);
        setTask(taskData);
        setComments(commentList);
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
      loadTaskAndComments();
    }, [loadTaskAndComments]),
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

  const handlePostComment = async () => {
    if (!task || postingComment) return;
    const trimmed = commentText.trim();
    if (!trimmed) return;

    setActionError(null);
    setPostingComment(true);
    try {
      const created = await api.addComment(task.id, trimmed);
      setComments((prev) => [...prev, created]);
      setCommentText('');
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : 'Could not post comment.',
      );
    } finally {
      setPostingComment(false);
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
          onRetry={() => loadTaskAndComments()}
        />
        <Button label="Go Back" variant="secondary" onPress={goBack} />
      </Screen>
    );
  }

  const isLeader = task.my_role === 'leader';
  const isAssignee = task.assignee_id === user?.id;
  const canChangeStatus = isLeader || isAssignee;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
      >
        <ScrollView
          contentContainerStyle={styles.container}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadTaskAndComments(true)}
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
                <AppText
                  variant="caption"
                  color={colors.textMuted}
                  numberOfLines={1}
                >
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

          <View style={styles.commentsSection}>
            <AppText variant="sectionTitle">
              Comments ({comments.length})
            </AppText>

            {comments.length === 0 ? (
              <Card>
                <AppText variant="body" color={colors.textMuted}>
                  No comments yet. Start the discussion below!
                </AppText>
              </Card>
            ) : (
              comments.map((c) => (
                <Card key={c.id} style={styles.commentCard}>
                  <View style={styles.commentHeader}>
                    <Avatar name={c.user_name} size={32} />
                    <View style={styles.commentAuthor}>
                      <AppText variant="bodyMedium" numberOfLines={1}>
                        {c.user_name}
                      </AppText>
                      <AppText variant="caption" color={colors.textMuted}>
                        {formatTimestamp(c.created_at)}
                      </AppText>
                    </View>
                  </View>
                  <AppText variant="body" color={colors.navy}>
                    {c.body}
                  </AppText>
                </Card>
              ))
            )}
          </View>
        </ScrollView>

        {/* Sticky bottom comment composer inside KeyboardAvoidingView */}
        <View style={styles.composerBar}>
          <TextInput
            value={commentText}
            onChangeText={setCommentText}
            placeholder="Write a comment..."
            placeholderTextColor={colors.textMuted}
            multiline
            maxLength={1000}
            editable={!postingComment}
            style={styles.composerInput}
          />
          <Pressable
            onPress={handlePostComment}
            disabled={!commentText.trim() || postingComment}
            accessibilityRole="button"
            accessibilityLabel="Send comment"
            style={({ pressed }) => [
              styles.sendBtn,
              (!commentText.trim() || postingComment) && styles.sendBtnDisabled,
              pressed && styles.sendBtnPressed,
            ]}
          >
            <Send size={sizes.iconMd} color={colors.white} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>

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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.background,
  },
  flex: {
    flex: 1,
  },
  container: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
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
  commentsSection: {
    gap: spacing.md,
  },
  commentCard: {
    padding: spacing.md,
    gap: spacing.sm,
  },
  commentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  commentAuthor: {
    flex: 1,
    minWidth: 0,
  },
  composerBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  composerInput: {
    flex: 1,
    minHeight: sizes.minTapTarget,
    maxHeight: 110,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.control,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    color: colors.navy,
  },
  sendBtn: {
    width: sizes.minTapTarget,
    height: sizes.minTapTarget,
    borderRadius: radius.control,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: {
    opacity: 0.45,
  },
  sendBtnPressed: {
    backgroundColor: colors.primaryPressed,
  },
});
