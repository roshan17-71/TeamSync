import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { CheckCircle2, Clock, FolderKanban, AlertTriangle } from 'lucide-react-native';
import {
  AppText,
  Avatar,
  Button,
  Card,
  Chip,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Input,
  Loader,
  MemberRow,
  PriorityBadge,
  ProgressRing,
  Screen,
  StatCard,
  TaskRow,
  TeamRow,
} from '@/components/ui';
import { colors, sizes, spacing } from '@/theme';

export default function PreviewScreen() {
  const router = useRouter();
  const [textValue, setTextValue] = useState('');
  const [selectedFilter, setSelectedFilter] = useState<'all' | 'pending' | 'completed'>('all');
  const [dialogVisible, setDialogVisible] = useState(false);

  return (
    <Screen scroll keyboardAvoiding contentStyle={styles.container}>
      <View style={styles.header}>
        <AppText variant="screenTitle">Design System Preview</AppText>
        <AppText variant="body" color={colors.textMuted}>
          All TeamSync Phase 2 UI components & states
        </AppText>
      </View>

      {/* Typography */}
      <Section title="Typography">
        <Card style={styles.stack}>
          <AppText variant="screenTitle">Screen Title (Poppins 24)</AppText>
          <AppText variant="sectionTitle">Section Title (Poppins 18)</AppText>
          <AppText variant="cardTitle">Card Title (Poppins 16)</AppText>
          <AppText variant="bodyMedium">Body Medium (Inter 14)</AppText>
          <AppText variant="body">Body Regular (Inter 14)</AppText>
          <AppText variant="caption" color={colors.textMuted}>
            Caption (Inter 12)
          </AppText>
        </Card>
      </Section>

      {/* Stat Cards & Progress Ring */}
      <Section title="Stat Cards & Progress Ring">
        <View style={styles.grid}>
          <StatCard
            label="Teams"
            value={4}
            tone="blue"
            icon={<FolderKanban size={sizes.iconMd} color={colors.blue} />}
          />
          <StatCard
            label="Pending"
            value={7}
            tone="orange"
            icon={<Clock size={sizes.iconMd} color={colors.orange} />}
          />
        </View>
        <View style={styles.grid}>
          <StatCard
            label="Completed"
            value={12}
            tone="green"
            icon={<CheckCircle2 size={sizes.iconMd} color={colors.green} />}
          />
          <StatCard
            label="Overdue"
            value={2}
            tone="red"
            icon={<AlertTriangle size={sizes.iconMd} color={colors.red} />}
          />
        </View>

        <Card style={styles.ringCard}>
          <ProgressRing progress={68} label="Done" />
          <View style={styles.ringInfo}>
            <AppText variant="cardTitle">Semester Project</AppText>
            <AppText variant="body" color={colors.textMuted}>
              12 of 18 tasks completed
            </AppText>
          </View>
        </Card>
      </Section>

      {/* Buttons */}
      <Section title="Buttons">
        <Card style={styles.stack}>
          <Button label="Primary Action" onPress={() => {}} />
          <Button label="Secondary Action" variant="secondary" onPress={() => {}} />
          <Button
            label="Open Confirm Dialog"
            variant="danger"
            onPress={() => setDialogVisible(true)}
          />
          <Button label="Disabled Button" disabled onPress={() => {}} />
          <Button label="Loading" loading onPress={() => {}} />
        </Card>
      </Section>

      {/* Inputs */}
      <Section title="Inputs">
        <Card style={styles.stack}>
          <Input
            label="Task Title"
            placeholder="e.g. Design login screen"
            value={textValue}
            onChangeText={setTextValue}
            helperText="Max 120 characters"
          />
          <Input
            label="Email"
            value="invalid-email"
            error="Please enter a valid email address"
          />
          <Input
            label="Read-only Field"
            value="Cannot edit this"
            editable={false}
          />
        </Card>
      </Section>

      {/* Chips & Badges */}
      <Section title="Chips & Priority Badges">
        <Card style={styles.stack}>
          <View style={styles.rowWrap}>
            <Chip
              label="All"
              selected={selectedFilter === 'all'}
              onPress={() => setSelectedFilter('all')}
            />
            <Chip
              label="Pending"
              selected={selectedFilter === 'pending'}
              onPress={() => setSelectedFilter('pending')}
            />
            <Chip
              label="Completed"
              selected={selectedFilter === 'completed'}
              onPress={() => setSelectedFilter('completed')}
            />
          </View>
          <View style={styles.rowWrap}>
            <PriorityBadge priority="low" />
            <PriorityBadge priority="medium" />
            <PriorityBadge priority="high" />
          </View>
        </Card>
      </Section>

      {/* Rows (including long names to verify no layout breakage) */}
      <Section title="Task, Team & Member Rows">
        <View style={styles.stack}>
          <TaskRow
            teamName="Mobile Capstone Team Alpha"
            title="Implement user authentication and token verification across endpoints"
            status="in_progress"
            priority="high"
            assigneeName="Aarav Krishnamoorthy-Venkatesh"
            dueDateLabel="Tomorrow"
            onPress={() => {}}
          />
          <TaskRow
            title="Fix overdue status calculation"
            status="pending"
            priority="medium"
            assigneeName={null}
            dueDateLabel="Yesterday"
            isOverdue
            onPress={() => {}}
          />
          <TeamRow
            name="Very Long Computer Science Capstone Team Name 2026"
            description="Building the TeamSync mobile application"
            memberCount={6}
            role="leader"
            onPress={() => {}}
          />
          <MemberRow
            name="Priya Chandrasekhar-Subramanian"
            subtitle="priya@university.edu"
            role="leader"
          />
          <View style={styles.rowWrap}>
            <Avatar name="Aman Sharma" />
            <Avatar name="Priya" />
            <Avatar name="S" />
          </View>
        </View>
      </Section>

      {/* States */}
      <Section title="Loader, Empty & Error States">
        <Card style={styles.stack}>
          <Loader message="Loading your workspace..." />
          <EmptyState
            title="No tasks yet"
            description="Create a task or join a team to get started."
            actionLabel="Create Task"
            onAction={() => {}}
            secondaryActionLabel="Join Team"
            onSecondaryAction={() => {}}
          />
          <ErrorState
            message="Could not reach the TeamSync server. Check your connection."
            onRetry={() => {}}
          />
        </Card>
      </Section>

      <Button label="Back to Home" variant="ghost" onPress={() => router.back()} />

      <ConfirmDialog
        visible={dialogVisible}
        title="Delete Task?"
        message="This action cannot be undone. All comments on this task will be removed."
        confirmLabel="Delete"
        destructive
        onConfirm={() => setDialogVisible(false)}
        onCancel={() => setDialogVisible(false)}
      />
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <AppText variant="sectionTitle" style={styles.sectionTitle}>
        {title}
      </AppText>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingTop: spacing.lg,
    gap: spacing.xl,
  },
  header: {
    gap: spacing.xs,
  },
  section: {
    gap: spacing.md,
  },
  sectionTitle: {
    marginBottom: spacing.xs,
  },
  stack: {
    gap: spacing.md,
  },
  grid: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  rowWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    alignItems: 'center',
  },
  ringCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
  },
  ringInfo: {
    flex: 1,
    minWidth: 0,
    gap: spacing.xs,
  },
});

