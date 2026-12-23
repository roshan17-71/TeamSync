import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Calendar, ChevronRight } from 'lucide-react-native';
import { AppText } from './AppText';
import { Card } from './Card';
import { Chip, ChipTone } from './Chip';
import { PriorityBadge, TaskPriority } from './PriorityBadge';
import { colors, sizes, spacing } from '@/theme';

export type TaskStatus = 'pending' | 'in_progress' | 'completed';

export interface TaskRowProps {
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeName?: string | null;
  dueDateLabel?: string | null;
  isOverdue?: boolean;
  teamName?: string;
  onPress?: () => void;
}

const STATUS_MAP: Record<TaskStatus, { label: string; tone: ChipTone }> = {
  pending: { label: 'Pending', tone: 'orange' },
  in_progress: { label: 'In Progress', tone: 'primary' },
  completed: { label: 'Completed', tone: 'green' },
};

/** Task summary card showing title, status, priority, assignee, and due date. */
export function TaskRow({
  title,
  status,
  priority,
  assigneeName,
  dueDateLabel,
  isOverdue = false,
  teamName,
  onPress,
}: TaskRowProps) {
  const statusInfo = STATUS_MAP[status];

  return (
    <Card onPress={onPress} style={styles.card} accessibilityLabel={`Task ${title}`}>
      <View style={styles.headerRow}>
        <View style={styles.titleWrap}>
          {teamName ? (
            <AppText variant="caption" color={colors.textMuted} numberOfLines={1}>
              {teamName}
            </AppText>
          ) : null}
          <AppText variant="cardTitle" color={colors.navy} numberOfLines={2}>
            {title}
          </AppText>
        </View>
        {onPress ? (
          <ChevronRight size={sizes.iconMd} color={colors.textMuted} />
        ) : null}
      </View>

      <View style={styles.badgesRow}>
        <Chip label={statusInfo.label} tone={statusInfo.tone} />
        <PriorityBadge priority={priority} />
        {isOverdue && status !== 'completed' ? (
          <Chip label="Overdue" tone="red" />
        ) : null}
      </View>

      <View style={styles.metaRow}>
        <AppText
          variant="caption"
          color={colors.textMuted}
          numberOfLines={1}
          style={styles.assignee}
        >
          {assigneeName ? `Assigned to ${assigneeName}` : 'Unassigned'}
        </AppText>

        {dueDateLabel ? (
          <View style={styles.dueWrap}>
            <Calendar
              size={14}
              color={isOverdue && status !== 'completed' ? colors.red : colors.textMuted}
            />
            <AppText
              variant="caption"
              color={isOverdue && status !== 'completed' ? colors.red : colors.textMuted}
              numberOfLines={1}
            >
              {dueDateLabel}
            </AppText>
          </View>
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  titleWrap: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  assignee: {
    flex: 1,
    minWidth: 0,
  },
  dueWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flexShrink: 0,
  },
});

