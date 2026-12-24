import React, { useCallback, useState } from 'react';
import { Modal, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Href, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import {
  Activity,
  ArrowLeft,
  Check,
  Copy,
  Pencil,
  Plus,
  Shield,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react-native';
import {
  AppText,
  Button,
  Card,
  Chip,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Input,
  Loader,
  MemberRow,
  ProgressRing,
  Screen,
  TaskRow,
} from '@/components/ui';
import { TeamAiTab } from '@/components/TeamAiTab';
import { TeamChatTab } from '@/components/TeamChatTab';
import { TeamCodeTab } from '@/components/TeamCodeTab';
import { useAuth } from '@/context/AuthContext';
import {
  ActivityItem,
  api,
  ApiError,
  TaskItem,
  TaskPriority,
  TaskStatus,
  TeamDetail,
  TeamMember,
  TeamProgress,
} from '@/lib/api';
import { colors, radius, sizes, spacing } from '@/theme';

type DetailTab = 'members' | 'tasks' | 'chat' | 'code' | 'ai' | 'progress' | 'activity';

export default function TeamDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();

  const [team, setTeam] = useState<TeamDetail | null>(null);
  const [activeTab, setActiveTab] = useState<DetailTab>('members');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [copied, setCopied] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  // Edit team state (leader only)
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [savingTeam, setSavingTeam] = useState(false);

  // Tasks tab state
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [tasksLoading, setTasksLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState<TaskStatus | undefined>(undefined);
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | undefined>(undefined);
  const [assigneeFilter, setAssigneeFilter] = useState<string | undefined>(undefined);
  const [filterModalOpen, setFilterModalOpen] = useState(false);

  // Activity, Progress & Chat unread state
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [progress, setProgress] = useState<TeamProgress | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);

  // Confirmation dialogs
  const [memberToRemove, setMemberToRemove] = useState<TeamMember | null>(null);
  const [leaveDialogOpen, setLeaveDialogOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const loadTasks = useCallback(async () => {
    if (!id) return;
    setTasksLoading(true);
    try {
      const list = await api.listTeamTasks(id, {
        status: statusFilter,
        priority: priorityFilter,
        assignee_id: assigneeFilter,
      });
      setTasks(list);
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : 'Could not load tasks.',
      );
    } finally {
      setTasksLoading(false);
    }
  }, [id, statusFilter, priorityFilter, assigneeFilter]);

  const loadTeam = useCallback(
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
        const [data, , activityList, progressData, unreadData] =
          await Promise.all([
            api.getTeam(id),
            loadTasks(),
            api.getTeamActivity(id),
            api.getTeamProgress(id),
            api.getUnreadCount(id),
          ]);
        setTeam(data);
        setActivity(activityList);
        setProgress(progressData);
        setUnreadCount(unreadData.unread_count);
        setEditName(data.name);
        setEditDesc(data.description);
      } catch (err) {
        setError(
          err instanceof ApiError ? err.message : 'Could not load team.',
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [id, loadTasks],
  );

  useFocusEffect(
    useCallback(() => {
      loadTeam();
    }, [loadTeam]),
  );

  const handleCopyCode = async () => {
    if (!team) return;
    await Clipboard.setStringAsync(team.invite_code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSaveTeam = async () => {
    if (!team) return;
    const trimmed = editName.trim();
    if (!trimmed) {
      setActionError('Team name cannot be empty.');
      return;
    }

    setActionError(null);
    setSavingTeam(true);
    try {
      await api.updateTeam(team.id, {
        name: trimmed,
        description: editDesc.trim(),
      });
      setEditing(false);
      await loadTeam(true);
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : 'Failed to update team.',
      );
    } finally {
      setSavingTeam(false);
    }
  };

  const handleToggleRole = async (member: TeamMember) => {
    if (!team) return;
    const nextRole = member.role === 'leader' ? 'member' : 'leader';
    setActionError(null);
    setBusyUserId(member.user_id);
    try {
      await api.updateMemberRole(team.id, member.user_id, nextRole);
      await loadTeam(true);
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : 'Could not change role.',
      );
    } finally {
      setBusyUserId(null);
    }
  };

  const handleRemoveMember = async () => {
    if (!team || !memberToRemove) return;
    setActionError(null);
    setBusyUserId(memberToRemove.user_id);
    try {
      await api.removeMember(team.id, memberToRemove.user_id);
      setMemberToRemove(null);
      await loadTeam(true);
    } catch (err) {
      setMemberToRemove(null);
      setActionError(
        err instanceof ApiError ? err.message : 'Could not remove member.',
      );
    } finally {
      setBusyUserId(null);
    }
  };

  const goBackToTeams = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/teams' as Href);
    }
  }, [router]);

  const handleLeaveTeam = async () => {
    if (!team) return;
    setActionError(null);
    setLeaving(true);
    try {
      await api.leaveTeam(team.id);
      setLeaveDialogOpen(false);
      goBackToTeams();
    } catch (err) {
      setLeaveDialogOpen(false);
      setActionError(
        err instanceof ApiError ? err.message : 'Could not leave team.',
      );
    } finally {
      setLeaving(false);
    }
  };

  if (loading && !team) {
    return (
      <Screen>
        <Loader fullScreen message="Loading team..." />
      </Screen>
    );
  }

  if (error || !team) {
    return (
      <Screen contentStyle={styles.centered}>
        <ErrorState
          message={error ?? 'Team not found'}
          onRetry={() => loadTeam()}
        />
        <Button label="Go Back" variant="secondary" onPress={goBackToTeams} />
      </Screen>
    );
  }

  const isLeader = team.my_role === 'leader';
  const isFixedTab = activeTab === 'chat' || activeTab === 'tasks';

  return (
    <Screen
      scroll={!isFixedTab}
      keyboardAvoiding
      contentStyle={isFixedTab ? styles.chatScreenContainer : styles.container}
      refreshControl={
        !isFixedTab ? (
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadTeam(true)}
            tintColor={colors.primary}
          />
        ) : undefined
      }
    >
      {/* Header */}
      <View style={styles.topBar}>
        <Pressable
          onPress={goBackToTeams}
          style={styles.iconBtn}
          accessibilityLabel="Go back"
        >
          <ArrowLeft size={sizes.iconLg} color={colors.navy} />
        </Pressable>
        <View style={styles.titleWrap}>
          <AppText variant="sectionTitle" numberOfLines={1}>
            {team.name}
          </AppText>
          {team.description ? (
            <AppText variant="caption" color={colors.textMuted} numberOfLines={2}>
              {team.description}
            </AppText>
          ) : null}
        </View>
        {isLeader ? (
          <Pressable
            onPress={() => setEditing((v) => !v)}
            style={styles.iconBtn}
            accessibilityLabel="Edit team"
          >
            <Pencil size={sizes.iconMd} color={colors.primary} />
          </Pressable>
        ) : null}
      </View>

      {actionError ? (
        <View style={styles.errorBanner}>
          <AppText variant="caption" color={colors.red}>
            {actionError}
          </AppText>
        </View>
      ) : null}

      {/* Inline Edit Team Card (Leader only) */}
      {editing && isLeader ? (
        <Card style={styles.card}>
          <AppText variant="cardTitle">Edit Team</AppText>
          <Input
            label="Team Name"
            value={editName}
            onChangeText={setEditName}
            maxLength={60}
            editable={!savingTeam}
          />
          <Input
            label="Description"
            value={editDesc}
            onChangeText={setEditDesc}
            multiline
            editable={!savingTeam}
          />
          <View style={styles.rowGap}>
            <Button
              label="Cancel"
              variant="secondary"
              onPress={() => setEditing(false)}
              disabled={savingTeam}
              style={styles.flex1}
            />
            <Button
              label="Save"
              onPress={handleSaveTeam}
              loading={savingTeam}
              style={styles.flex1}
            />
          </View>
        </Card>
      ) : null}

      {/* Invite Code Card (Members tab only) */}
      {activeTab === 'members' ? (
        <Card style={styles.inviteCard}>
          <View style={styles.inviteInfo}>
            <AppText variant="caption" color={colors.textMuted}>
              Invite Code
            </AppText>
            <AppText variant="sectionTitle" color={colors.primary}>
              {team.invite_code}
            </AppText>
          </View>
          <Button
            label={copied ? 'Copied!' : 'Copy'}
            variant="secondary"
            onPress={handleCopyCode}
            leftIcon={
              copied ? (
                <Check size={sizes.iconSm} color={colors.primary} />
              ) : (
                <Copy size={sizes.iconSm} color={colors.primary} />
              )
            }
          />
        </Card>
      ) : null}

      {/* Segmented Tabs */}
      <View style={styles.tabsRow}>
        <Chip
          label={`Members (${team.members.length})`}
          selected={activeTab === 'members'}
          onPress={() => setActiveTab('members')}
        />
        <Chip
          label="Tasks"
          selected={activeTab === 'tasks'}
          onPress={() => setActiveTab('tasks')}
        />
        <Chip
          label={unreadCount > 0 ? `Chat (${unreadCount})` : 'Chat'}
          selected={activeTab === 'chat'}
          onPress={() => setActiveTab('chat')}
        />
        <Chip
          label="Code"
          selected={activeTab === 'code'}
          onPress={() => setActiveTab('code')}
        />
        <Chip
          label="AI"
          selected={activeTab === 'ai'}
          onPress={() => setActiveTab('ai')}
        />
        <Chip
          label="Progress"
          selected={activeTab === 'progress'}
          onPress={() => setActiveTab('progress')}
        />
        <Chip
          label="Activity"
          selected={activeTab === 'activity'}
          onPress={() => setActiveTab('activity')}
        />
      </View>

      {/* Tab Content */}
      {activeTab === 'members' ? (
        <View style={styles.section}>
          {team.members.map((member) => {
            const isSelf = member.user_id === user?.id;
            const isBusy = busyUserId === member.user_id;

            return (
              <MemberRow
                key={member.user_id}
                name={member.name}
                subtitle={isSelf ? 'You' : undefined}
                role={member.role}
                rightElement={
                  isLeader ? (
                    <View style={styles.memberActions}>
                      <Pressable
                        onPress={() => handleToggleRole(member)}
                        disabled={isBusy}
                        style={styles.smallIconBtn}
                        accessibilityLabel={
                          member.role === 'leader'
                            ? `Demote ${member.name}`
                            : `Promote ${member.name} to leader`
                        }
                      >
                        <Shield
                          size={sizes.iconSm}
                          color={
                            member.role === 'leader'
                              ? colors.primary
                              : colors.textMuted
                          }
                        />
                      </Pressable>
                      {!isSelf ? (
                        <Pressable
                          onPress={() => setMemberToRemove(member)}
                          disabled={isBusy}
                          style={styles.smallIconBtn}
                          accessibilityLabel={`Remove ${member.name}`}
                        >
                          <Trash2 size={sizes.iconSm} color={colors.red} />
                        </Pressable>
                      ) : null}
                    </View>
                  ) : undefined
                }
              />
            );
          })}

          {isLeader ? (
            <AppText variant="caption" color={colors.textMuted}>
              Tip: Tap the shield icon to promote a member to leader or demote a
              leader.
            </AppText>
          ) : null}

          <Button
            label="Leave Team"
            variant="danger"
            onPress={() => setLeaveDialogOpen(true)}
            style={styles.leaveBtn}
          />
        </View>
      ) : activeTab === 'tasks' ? (
        <View style={styles.tasksContainer}>
          <ScrollView
            style={styles.flex1}
            contentContainerStyle={styles.section}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => loadTeam(true)}
                tintColor={colors.primary}
              />
            }
          >
            <View style={styles.filterBar}>
              <AppText variant="captionMedium" color={colors.textMuted}>
                {tasks.length} {tasks.length === 1 ? 'task' : 'tasks'}
                {statusFilter || priorityFilter || assigneeFilter
                  ? ' (filtered)'
                  : ''}
              </AppText>
              <View style={styles.filterBarActions}>
                {statusFilter || priorityFilter || assigneeFilter ? (
                  <Chip
                    label="Clear"
                    tone="red"
                    onPress={() => {
                      setStatusFilter(undefined);
                      setPriorityFilter(undefined);
                      setAssigneeFilter(undefined);
                    }}
                  />
                ) : null}
                <Pressable
                  onPress={() => setFilterModalOpen(true)}
                  style={({ pressed }) => [
                    styles.filterBtn,
                    (statusFilter || priorityFilter || assigneeFilter) &&
                      styles.filterBtnActive,
                    pressed && styles.filterBtnPressed,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Filter tasks"
                >
                  <SlidersHorizontal
                    size={sizes.iconSm}
                    color={
                      statusFilter || priorityFilter || assigneeFilter
                        ? colors.white
                        : colors.primary
                    }
                  />
                  <AppText
                    variant="captionMedium"
                    color={
                      statusFilter || priorityFilter || assigneeFilter
                        ? colors.white
                        : colors.primary
                    }
                  >
                    Filter
                    {[statusFilter, priorityFilter, assigneeFilter].filter(
                      Boolean,
                    ).length > 0
                      ? ` (${
                          [statusFilter, priorityFilter, assigneeFilter].filter(
                            Boolean,
                          ).length
                        })`
                      : ''}
                  </AppText>
                </Pressable>
              </View>
            </View>

          {tasksLoading && tasks.length === 0 ? (
            <Loader message="Loading tasks..." />
          ) : tasks.length === 0 ? (
            <EmptyState
              title="No tasks found"
              description={
                isLeader
                  ? 'Create a task or adjust your filters.'
                  : 'No tasks match your current filters.'
              }
            />
          ) : (
            tasks.map((task) => (
              <TaskRow
                key={task.id}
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
          </ScrollView>

          <View style={styles.tasksFooter}>
            <Button
              label="New Task"
              onPress={() =>
                router.push(`/tasks/form?teamId=${team.id}` as Href)
              }
              leftIcon={<Plus size={sizes.iconMd} color={colors.white} />}
            />
          </View>
        </View>
      ) : activeTab === 'chat' ? (
        <TeamChatTab
          teamId={team.id}
          members={team.members}
          onMessagesRead={() => setUnreadCount(0)}
        />
      ) : activeTab === 'code' ? (
        <TeamCodeTab
          teamId={team.id}
          githubRepo={team.github_repo}
          isLeader={isLeader}
          onRepoChanged={(repo) =>
            setTeam((prev) => (prev ? { ...prev, github_repo: repo } : prev))
          }
        />
      ) : activeTab === 'ai' ? (
        <TeamAiTab teamId={team.id} />
      ) : activeTab === 'progress' ? (
        <View style={styles.section}>
          {progress ? (
            <>
              <Card style={styles.progressSummaryCard}>
                <ProgressRing
                  progress={progress.completion_percent}
                  label="Done"
                />
                <View style={styles.progressMeta}>
                  <AppText variant="cardTitle">Team Completion</AppText>
                  <AppText variant="body" color={colors.textMuted}>
                    {progress.completed_tasks} of {progress.total_tasks} tasks
                    completed
                  </AppText>
                  <View style={styles.progressChips}>
                    <Chip
                      label={`${progress.pending_tasks} Pending`}
                      tone="orange"
                    />
                    <Chip
                      label={`${progress.in_progress_tasks} In Progress`}
                      tone="primary"
                    />
                    {progress.overdue_tasks > 0 ? (
                      <Chip
                        label={`${progress.overdue_tasks} Overdue`}
                        tone="red"
                      />
                    ) : null}
                  </View>
                </View>
              </Card>

              <AppText variant="sectionTitle">Member Progress</AppText>
              {progress.members.map((m) => (
                <MemberRow
                  key={m.user_id}
                  name={m.name}
                  role={m.role}
                  subtitle={`${m.completed_tasks} of ${m.total_tasks} completed`}
                  rightElement={
                    <AppText variant="bodyMedium" color={colors.primary}>
                      {m.completion_percent}%
                    </AppText>
                  }
                />
              ))}
            </>
          ) : (
            <EmptyState
              title="No progress data"
              description="Create tasks to start tracking team progress."
            />
          )}
        </View>
      ) : (
        <View style={styles.section}>
          {activity.length === 0 ? (
            <EmptyState
              title="No activity yet"
              description="Task creations, assignments, completions, and comments will show up here."
            />
          ) : (
            activity.map((item) => (
              <Card key={item.id} style={styles.activityCard}>
                <View style={styles.activityRow}>
                  <View style={styles.activityIconBox}>
                    <Activity size={sizes.iconSm} color={colors.primary} />
                  </View>
                  <View style={styles.activityText}>
                    <AppText variant="body" color={colors.navy}>
                      {item.summary}
                    </AppText>
                    <AppText variant="caption" color={colors.textMuted}>
                      {new Date(item.created_at).toLocaleString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        hour: 'numeric',
                        minute: '2-digit',
                      })}
                    </AppText>
                  </View>
                </View>
              </Card>
            ))
          )}
        </View>
      )}

      <ConfirmDialog
        visible={Boolean(memberToRemove)}
        title="Remove member?"
        message={`Remove ${memberToRemove?.name ?? 'this member'} from ${team.name}? Any tasks assigned to them will become unassigned.`}
        confirmLabel="Remove"
        destructive
        loading={Boolean(busyUserId)}
        onConfirm={handleRemoveMember}
        onCancel={() => setMemberToRemove(null)}
      />

      <ConfirmDialog
        visible={leaveDialogOpen}
        title="Leave team?"
        message={`Are you sure you want to leave ${team.name}?`}
        confirmLabel="Leave"
        destructive
        loading={leaving}
        onConfirm={handleLeaveTeam}
        onCancel={() => setLeaveDialogOpen(false)}
      />

      {/* Systematic Task Filter Modal */}
      <Modal
        visible={filterModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setFilterModalOpen(false)}
      >
        <Pressable
          style={styles.filterModalBackdrop}
          onPress={() => setFilterModalOpen(false)}
        >
          <Pressable
            style={styles.filterModalCard}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.filterModalHeader}>
              <AppText variant="sectionTitle">Filter Tasks</AppText>
              <Pressable
                onPress={() => setFilterModalOpen(false)}
                style={styles.smallIconBtn}
                accessibilityLabel="Close filters"
              >
                <X size={sizes.iconMd} color={colors.navy} />
              </Pressable>
            </View>

            <View style={styles.filterSection}>
              <AppText variant="captionMedium" color={colors.textMuted}>
                Status
              </AppText>
              <View style={styles.tabsRow}>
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
              <View style={styles.tabsRow}>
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
                Assignee
              </AppText>
              <View style={styles.tabsRow}>
                <Chip
                  label="Everyone"
                  selected={!assigneeFilter}
                  onPress={() => setAssigneeFilter(undefined)}
                />
                <Chip
                  label="Unassigned"
                  selected={assigneeFilter === 'unassigned'}
                  onPress={() => setAssigneeFilter('unassigned')}
                />
                {team.members.map((m) => (
                  <Chip
                    key={m.user_id}
                    label={m.name}
                    selected={assigneeFilter === m.user_id}
                    onPress={() => setAssigneeFilter(m.user_id)}
                  />
                ))}
              </View>
            </View>

            <View style={styles.rowGap}>
              <Button
                label="Reset"
                variant="secondary"
                onPress={() => {
                  setStatusFilter(undefined);
                  setPriorityFilter(undefined);
                  setAssigneeFilter(undefined);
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
    paddingTop: spacing.md,
    gap: spacing.lg,
  },
  chatScreenContainer: {
    flex: 1,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    gap: spacing.md,
  },
  tasksContainer: {
    flex: 1,
    minHeight: 0,
    gap: spacing.sm,
  },
  tasksFooter: {
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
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
  iconBtn: {
    width: sizes.minTapTarget,
    height: sizes.minTapTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleWrap: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  errorBanner: {
    backgroundColor: colors.redSoft,
    borderRadius: radius.control,
    padding: spacing.md,
  },
  card: {
    gap: spacing.md,
  },
  rowGap: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  flex1: {
    flex: 1,
  },
  inviteCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  inviteInfo: {
    gap: 2,
  },
  tabsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  section: {
    gap: spacing.md,
  },
  memberActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  smallIconBtn: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  leaveBtn: {
    marginTop: spacing.md,
  },
  activityCard: {
    padding: spacing.md,
  },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  activityIconBox: {
    width: 32,
    height: 32,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  activityText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  progressSummaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
  },
  progressMeta: {
    flex: 1,
    minWidth: 0,
    gap: spacing.xs,
  },
  progressChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.xs,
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
  filterModalBackdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  filterModalCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    gap: spacing.lg,
  },
  filterModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  filterSection: {
    gap: spacing.sm,
  },
});

