import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Href, useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import {
  AppText,
  Button,
  Card,
  Chip,
  ConfirmDialog,
  ErrorState,
  Input,
  Loader,
  Screen,
} from '@/components/ui';
import {
  api,
  ApiError,
  TaskPriority,
  TeamMember,
} from '@/lib/api';
import { colors, radius, sizes, spacing } from '@/theme';

function formatDateOffsetIST(daysFromToday: number): string {
  const now = new Date();
  const istMs = now.getTime() + 5.5 * 60 * 60 * 1000 + daysFromToday * 86400000;
  const d = new Date(istMs);
  return d.toISOString().slice(0, 10);
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export default function TaskFormScreen() {
  const { teamId, taskId } = useLocalSearchParams<{
    teamId?: string;
    taskId?: string;
  }>();
  const isEdit = Boolean(taskId);
  const router = useRouter();

  const [resolvedTeamId, setResolvedTeamId] = useState<string>(teamId ?? '');
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [assigneeId, setAssigneeId] = useState<string | null>(null);
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [dueDate, setDueDate] = useState('');

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      let tid = teamId ?? '';
      if (taskId) {
        const task = await api.getTask(taskId);
        tid = task.team_id;
        setResolvedTeamId(tid);
        setTitle(task.title);
        setDescription(task.description);
        setAssigneeId(task.assignee_id);
        setPriority(task.priority);
        setDueDate(task.due_date ?? '');
      }
      if (tid) {
        const team = await api.getTeam(tid);
        setMembers(team.members);
      }
    } catch (err) {
      setLoadError(
        err instanceof ApiError ? err.message : 'Could not load task form.',
      );
    } finally {
      setLoading(false);
    }
  }, [teamId, taskId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else if (resolvedTeamId) {
      router.replace(`/teams/${resolvedTeamId}` as Href);
    } else {
      router.replace('/(tabs)/teams' as Href);
    }
  };

  const handleSave = async () => {
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setFormError('Task title is required.');
      return;
    }
    if (trimmedTitle.length > 120) {
      setFormError('Task title must be 120 characters or fewer.');
      return;
    }
    const trimmedDate = dueDate.trim();
    if (trimmedDate && !DATE_PATTERN.test(trimmedDate)) {
      setFormError('Due date must be in YYYY-MM-DD format (e.g. 2026-12-30).');
      return;
    }

    setFormError(null);
    setSaving(true);
    try {
      if (isEdit && taskId) {
        await api.updateTask(taskId, {
          title: trimmedTitle,
          description: description.trim(),
          priority,
          assignee_id: assigneeId,
          clear_assignee: assigneeId === null,
          due_date: trimmedDate || null,
          clear_due_date: !trimmedDate,
        });
        goBack();
      } else if (resolvedTeamId) {
        const created = await api.createTask(resolvedTeamId, {
          title: trimmedTitle,
          description: description.trim(),
          assignee_id: assigneeId,
          priority,
          due_date: trimmedDate || null,
        });
        router.replace(`/tasks/${created.id}` as Href);
      }
    } catch (err) {
      setFormError(
        err instanceof ApiError ? err.message : 'Could not save task.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!taskId) return;
    setDeleting(true);
    try {
      await api.deleteTask(taskId);
      setDeleteDialogOpen(false);
      if (resolvedTeamId) {
        router.replace(`/teams/${resolvedTeamId}` as Href);
      } else {
        router.replace('/(tabs)/teams' as Href);
      }
    } catch (err) {
      setDeleteDialogOpen(false);
      setFormError(
        err instanceof ApiError ? err.message : 'Could not delete task.',
      );
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <Screen>
        <Loader fullScreen message="Loading..." />
      </Screen>
    );
  }

  if (loadError) {
    return (
      <Screen contentStyle={styles.centered}>
        <ErrorState message={loadError} onRetry={loadData} />
        <Button label="Go Back" variant="secondary" onPress={goBack} />
      </Screen>
    );
  }

  return (
    <Screen scroll keyboardAvoiding contentStyle={styles.container}>
      <View style={styles.topBar}>
        <Pressable
          onPress={goBack}
          style={styles.backBtn}
          accessibilityLabel="Go back"
        >
          <ArrowLeft size={sizes.iconLg} color={colors.navy} />
        </Pressable>
        <AppText variant="sectionTitle">
          {isEdit ? 'Edit Task' : 'New Task'}
        </AppText>
      </View>

      <Card style={styles.card}>
        {formError ? (
          <View style={styles.errorBanner}>
            <AppText variant="caption" color={colors.red}>
              {formError}
            </AppText>
          </View>
        ) : null}

        <Input
          label="Title"
          placeholder="e.g. Design login screen"
          value={title}
          onChangeText={setTitle}
          maxLength={120}
          editable={!saving}
        />

        <Input
          label="Description (optional)"
          placeholder="Add details or acceptance criteria..."
          value={description}
          onChangeText={setDescription}
          multiline
          editable={!saving}
        />

        <View style={styles.fieldGroup}>
          <AppText variant="captionMedium">Priority</AppText>
          <View style={styles.chipsWrap}>
            {(['low', 'medium', 'high'] as TaskPriority[]).map((p) => (
              <Chip
                key={p}
                label={p.charAt(0).toUpperCase() + p.slice(1)}
                selected={priority === p}
                onPress={() => setPriority(p)}
                disabled={saving}
              />
            ))}
          </View>
        </View>

        <View style={styles.fieldGroup}>
          <AppText variant="captionMedium">Assign to</AppText>
          <View style={styles.chipsWrap}>
            <Chip
              label="Unassigned"
              selected={assigneeId === null}
              onPress={() => setAssigneeId(null)}
              disabled={saving}
            />
            {members.map((m) => (
              <Chip
                key={m.user_id}
                label={m.name}
                selected={assigneeId === m.user_id}
                onPress={() => setAssigneeId(m.user_id)}
                disabled={saving}
              />
            ))}
          </View>
        </View>

        <View style={styles.fieldGroup}>
          <Input
            label="Due Date (optional, YYYY-MM-DD)"
            placeholder="e.g. 2026-12-30"
            value={dueDate}
            onChangeText={setDueDate}
            autoCapitalize="none"
            autoCorrect={false}
            editable={!saving}
          />
          <View style={styles.chipsWrap}>
            <Chip
              label="Today"
              onPress={() => setDueDate(formatDateOffsetIST(0))}
              disabled={saving}
            />
            <Chip
              label="Tomorrow"
              onPress={() => setDueDate(formatDateOffsetIST(1))}
              disabled={saving}
            />
            {dueDate ? (
              <Chip
                label="Clear date"
                tone="red"
                onPress={() => setDueDate('')}
                disabled={saving}
              />
            ) : null}
          </View>
        </View>

        <Button
          label={isEdit ? 'Save Changes' : 'Create Task'}
          onPress={handleSave}
          loading={saving}
        />

        {isEdit ? (
          <Button
            label="Delete Task"
            variant="danger"
            onPress={() => setDeleteDialogOpen(true)}
            disabled={saving}
          />
        ) : null}
      </Card>

      <ConfirmDialog
        visible={deleteDialogOpen}
        title="Delete task?"
        message={`Delete "${title}"? This action cannot be undone.`}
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
  fieldGroup: {
    gap: spacing.sm,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
});

