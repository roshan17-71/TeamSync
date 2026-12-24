import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  FlatList,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { RefreshCw, Send } from 'lucide-react-native';
import {
  AppText,
  Button,
  EmptyState,
  ErrorState,
  Loader,
} from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { api, ApiError, ChatMessage, TeamMember } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { colors, fonts, radius, sizes, spacing } from '@/theme';

interface UiMessage extends ChatMessage {
  failed?: boolean;
  localTempId?: string;
}

interface TeamChatTabProps {
  teamId: string;
  members: TeamMember[];
  onMessagesRead: () => void;
}

function dedupeAndSort(list: UiMessage[]): UiMessage[] {
  const map = new Map<string, UiMessage>();
  for (const item of list) {
    const key = item.localTempId ?? item.id;
    map.set(key, item);
  }
  return Array.from(map.values()).sort((a, b) =>
    a.created_at.localeCompare(b.created_at),
  );
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function TeamChatTab({
  teamId,
  members,
  onMessagesRead,
}: TeamChatTabProps) {
  const { user } = useAuth();
  const listRef = useRef<FlatList<UiMessage>>(null);

  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [nextBefore, setNextBefore] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  const memberNameFor = useCallback(
    (uid: string) => {
      const found = members.find((m) => m.user_id === uid);
      return found?.name ?? 'Teammate';
    },
    [members],
  );

  const markRead = useCallback(async () => {
    try {
      await api.markMessagesRead(teamId);
      onMessagesRead();
    } catch {
      // Non-blocking
    }
  }, [teamId, onMessagesRead]);

  const loadLatest = useCallback(async () => {
    setError(null);
    try {
      const page = await api.listMessages(teamId);
      setMessages((prev) => {
        const failedOnly = prev.filter((m) => m.failed);
        return dedupeAndSort([...page.messages, ...failedOnly]);
      });
      setHasMore(page.has_more);
      setNextBefore(page.next_before);
      await markRead();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Could not load chat messages.',
      );
    } finally {
      setLoading(false);
    }
  }, [teamId, markRead]);

  useEffect(() => {
    setLoading(true);
    loadLatest();
  }, [loadLatest]);

  // Refetch when app returns to foreground
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        loadLatest();
      }
    });
    return () => sub.remove();
  }, [loadLatest]);

  // Live updates via Supabase Realtime, filtered by team_id
  useEffect(() => {
    const channel = supabase
      .channel(`team-chat-${teamId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `team_id=eq.${teamId}`,
        },
        (payload) => {
          const row = payload.new as {
            id: string;
            team_id: string;
            user_id: string;
            body: string;
            created_at: string;
          };
          const incoming: UiMessage = {
            id: row.id,
            team_id: row.team_id,
            user_id: row.user_id,
            user_name: memberNameFor(row.user_id),
            body: row.body,
            created_at: row.created_at,
          };
          setMessages((prev) => dedupeAndSort([...prev, incoming]));
          if (row.user_id !== user?.id) {
            markRead();
          }
        },
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          loadLatest();
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [teamId, memberNameFor, user?.id, markRead, loadLatest]);

  const handleLoadOlder = async () => {
    if (!hasMore || !nextBefore || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const page = await api.listMessages(teamId, nextBefore);
      setMessages((prev) => dedupeAndSort([...page.messages, ...prev]));
      setHasMore(page.has_more);
      setNextBefore(page.next_before);
    } catch {
      // Keep existing messages
    } finally {
      setLoadingOlder(false);
    }
  };

  const sendText = async (textToSend: string, retryTempId?: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed) return;

    if (retryTempId) {
      setMessages((prev) => prev.filter((m) => m.localTempId !== retryTempId));
    }

    setSending(true);
    try {
      const sent = await api.sendMessage(teamId, trimmed);
      setMessages((prev) => dedupeAndSort([...prev, sent]));
      if (!retryTempId) {
        setDraft('');
      }
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 80);
    } catch {
      const tempId = retryTempId ?? `failed-${Date.now()}`;
      const failedMsg: UiMessage = {
        id: tempId,
        localTempId: tempId,
        team_id: teamId,
        user_id: user?.id ?? '',
        user_name: 'You',
        body: trimmed,
        created_at: new Date().toISOString(),
        failed: true,
      };
      setMessages((prev) => dedupeAndSort([...prev, failedMsg]));
      if (!retryTempId) {
        setDraft('');
      }
    } finally {
      setSending(false);
    }
  };

  if (loading && messages.length === 0) {
    return <Loader message="Loading chat..." />;
  }

  if (error && messages.length === 0) {
    return <ErrorState message={error} onRetry={loadLatest} />;
  }

  return (
    <View style={styles.container}>
      {hasMore ? (
        <Button
          label={loadingOlder ? 'Loading...' : 'Load older messages'}
          variant="ghost"
          onPress={handleLoadOlder}
          disabled={loadingOlder}
        />
      ) : null}

      <View style={styles.listArea}>
        {messages.length === 0 ? (
          <EmptyState
            title="No messages yet"
            description="Say hello to your team! Messages update live."
          />
        ) : (
          <FlatList
            ref={listRef}
            data={messages}
            keyExtractor={(item) => item.localTempId ?? item.id}
            style={styles.list}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            onContentSizeChange={() => {
              if (!loadingOlder) {
                listRef.current?.scrollToEnd({ animated: false });
              }
            }}
            renderItem={({ item }) => {
            const isMe = item.user_id === user?.id;
            return (
              <View
                style={[
                  styles.bubbleWrap,
                  isMe ? styles.bubbleRight : styles.bubbleLeft,
                ]}
              >
                {!isMe ? (
                  <AppText
                    variant="captionMedium"
                    color={colors.primary}
                    style={styles.senderName}
                  >
                    {item.user_name}
                  </AppText>
                ) : null}

                <View
                  style={[
                    styles.bubble,
                    isMe ? styles.myBubble : styles.theirBubble,
                    item.failed && styles.failedBubble,
                  ]}
                >
                  <AppText
                    variant="body"
                    color={isMe ? colors.white : colors.navy}
                  >
                    {item.body}
                  </AppText>
                </View>

                {item.failed ? (
                  <Pressable
                    onPress={() => sendText(item.body, item.localTempId)}
                    style={styles.retryRow}
                  >
                    <RefreshCw size={12} color={colors.red} />
                    <AppText variant="caption" color={colors.red}>
                      Failed to send · Tap to retry
                    </AppText>
                  </Pressable>
                ) : (
                  <AppText
                    variant="caption"
                    color={colors.textMuted}
                    style={styles.timeText}
                  >
                    {formatTime(item.created_at)}
                  </AppText>
                )}
                </View>
              );
            }}
          />
        )}
      </View>

      <View style={styles.composer}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder="Message your team..."
          placeholderTextColor={colors.textMuted}
          multiline
          maxLength={2000}
          editable={!sending}
          style={styles.input}
        />
        <Pressable
          onPress={() => sendText(draft)}
          disabled={!draft.trim() || sending}
          accessibilityRole="button"
          accessibilityLabel="Send message"
          style={({ pressed }) => [
            styles.sendBtn,
            (!draft.trim() || sending) && styles.sendDisabled,
            pressed && styles.sendPressed,
          ]}
        >
          <Send size={sizes.iconMd} color={colors.white} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    gap: spacing.sm,
  },
  listArea: {
    flex: 1,
    minHeight: 0,
  },
  list: {
    flex: 1,
  },
  listContent: {
    gap: spacing.sm,
    paddingBottom: spacing.sm,
  },
  bubbleWrap: {
    maxWidth: '82%',
    gap: 2,
  },
  bubbleRight: {
    alignSelf: 'flex-end',
    alignItems: 'flex-end',
  },
  bubbleLeft: {
    alignSelf: 'flex-start',
    alignItems: 'flex-start',
  },
  senderName: {
    marginLeft: spacing.xs,
  },
  bubble: {
    borderRadius: radius.card,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
  },
  myBubble: {
    backgroundColor: colors.primary,
    borderBottomRightRadius: 4,
  },
  theirBubble: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderBottomLeftRadius: 4,
  },
  failedBubble: {
    opacity: 0.75,
  },
  timeText: {
    marginHorizontal: spacing.xs,
  },
  retryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: 2,
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  input: {
    flex: 1,
    minHeight: sizes.minTapTarget,
    maxHeight: 110,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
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
  sendDisabled: {
    opacity: 0.45,
  },
  sendPressed: {
    backgroundColor: colors.primaryPressed,
  },
});

