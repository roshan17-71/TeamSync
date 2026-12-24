import React, { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Sparkles } from 'lucide-react-native';
import {
  AppText,
  Button,
  Card,
  Chip,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Loader,
} from '@/components/ui';
import { AiSummaryResponse, api, ApiError } from '@/lib/api';
import { colors, radius, sizes, spacing } from '@/theme';

const CONSENT_KEY = 'teamsync_ai_consent_v1';

interface TeamAiTabProps {
  teamId: string;
}

type PendingAction =
  | { type: 'catch_up' }
  | { type: 'chat'; mode: 'unread' | 'last_24h' };

async function readConsent(): Promise<boolean> {
  if (Platform.OS === 'web' && typeof window === 'undefined') return false;
  try {
    return (await AsyncStorage.getItem(CONSENT_KEY)) === 'yes';
  } catch {
    return false;
  }
}

async function saveConsent(): Promise<void> {
  if (Platform.OS === 'web' && typeof window === 'undefined') return;
  try {
    await AsyncStorage.setItem(CONSENT_KEY, 'yes');
  } catch {
    // Ignore storage errors
  }
}

export function TeamAiTab({ teamId }: TeamAiTabProps) {
  const [chatMode, setChatMode] = useState<'unread' | 'last_24h'>('unread');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AiSummaryResponse | null>(null);
  const [lastTitle, setLastTitle] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [limitReached, setLimitReached] = useState(false);

  const [hasConsent, setHasConsent] = useState<boolean | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(
    null,
  );

  useEffect(() => {
    readConsent().then(setHasConsent);
  }, []);

  const executeAction = async (action: PendingAction) => {
    setLoading(true);
    setError(null);
    setLimitReached(false);
    setResult(null);

    try {
      if (action.type === 'catch_up') {
        setLastTitle('Catch Me Up');
        const res = await api.aiCatchUp(teamId);
        setResult(res);
      } else {
        setLastTitle(
          action.mode === 'unread'
            ? 'Unread Chat Summary'
            : 'Last 24h Chat Summary',
        );
        const res = await api.aiChatSummary(teamId, action.mode);
        setResult(res);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        setLimitReached(true);
        setError(err.message);
      } else {
        setError(
          err instanceof ApiError
            ? err.message
            : 'Could not generate AI summary.',
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const requestAction = (action: PendingAction) => {
    if (hasConsent) {
      executeAction(action);
    } else {
      setPendingAction(action);
    }
  };

  const handleAcceptConsent = async () => {
    await saveConsent();
    setHasConsent(true);
    const action = pendingAction;
    setPendingAction(null);
    if (action) {
      executeAction(action);
    }
  };

  return (
    <View style={styles.container}>
      <Card style={styles.card}>
        <View style={styles.titleRow}>
          <View style={styles.iconCircle}>
            <Sparkles size={sizes.iconMd} color={colors.primary} />
          </View>
          <View style={styles.titleText}>
            <AppText variant="cardTitle">AI Assistant</AppText>
            <AppText variant="caption" color={colors.textMuted}>
              Read-only summaries (up to 10 new summaries/day)
            </AppText>
          </View>
        </View>

        <Button
          label="Catch me up"
          onPress={() => requestAction({ type: 'catch_up' })}
          disabled={loading}
        />

        <View style={styles.divider} />

        <AppText variant="captionMedium" color={colors.navy}>
          Summarise chat scope
        </AppText>
        <View style={styles.modeRow}>
          <Chip
            label="Unread messages"
            selected={chatMode === 'unread'}
            onPress={() => setChatMode('unread')}
            disabled={loading}
          />
          <Chip
            label="Last 24 hours"
            selected={chatMode === 'last_24h'}
            onPress={() => setChatMode('last_24h')}
            disabled={loading}
          />
        </View>

        <Button
          label="Summarise chat"
          variant="secondary"
          onPress={() => requestAction({ type: 'chat', mode: chatMode })}
          disabled={loading}
        />
      </Card>

      {loading ? (
        <Loader message="Summarizing your team's updates..." />
      ) : limitReached ? (
        <Card style={styles.limitCard}>
          <AppText variant="cardTitle" color={colors.orange}>
            Daily limit reached
          </AppText>
          <AppText variant="body" color={colors.navy}>
            {error ??
              'You have reached your limit of 10 new AI summaries today. Try again tomorrow.'}
          </AppText>
        </Card>
      ) : error ? (
        <ErrorState message={error} />
      ) : result?.empty ? (
        <EmptyState
          title="Nothing to summarize"
          description="There are no new messages or open updates in that range yet."
        />
      ) : result ? (
        <Card style={styles.resultCard}>
          <View style={styles.resultHeader}>
            <AppText variant="cardTitle">{lastTitle}</AppText>
            <Chip
              label={result.cached ? 'Cached' : `${result.remaining_today} left today`}
              tone={result.cached ? 'neutral' : 'primary'}
            />
          </View>

          <AppText variant="body" color={colors.navy}>
            {result.summary}
          </AppText>

          <View style={styles.disclaimer}>
            <AppText variant="caption" color={colors.textMuted}>
              AI-generated, check important details
            </AppText>
          </View>
        </Card>
      ) : null}

      <ConfirmDialog
        visible={Boolean(pendingAction)}
        title="External AI Service Notice"
        message="To generate summaries, this team's tasks, comments, chat messages, and recent commit titles will be sent to an external AI provider (free tier). Do you want to continue?"
        confirmLabel="Continue"
        onConfirm={handleAcceptConsent}
        onCancel={() => setPendingAction(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
  },
  card: {
    gap: spacing.md,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.xs,
  },
  modeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  limitCard: {
    backgroundColor: colors.orangeSoft,
    borderColor: colors.orangeSoft,
    gap: spacing.xs,
  },
  resultCard: {
    gap: spacing.md,
  },
  resultHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  disclaimer: {
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});

