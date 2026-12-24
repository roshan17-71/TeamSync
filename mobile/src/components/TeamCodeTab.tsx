import React, { useCallback, useEffect, useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
import {
  ArrowLeft,
  ExternalLink,
  FileText,
  Folder,
  GitBranch,
  GitCommit,
  GitPullRequest,
  CircleDot,
  Unlink,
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
} from '@/components/ui';
import {
  api,
  ApiError,
  GitHubCommit,
  GitHubFilesResponse,
  GitHubIssueOrPR,
  GitHubOverview,
  GitHubSection,
} from '@/lib/api';
import { colors, radius, sizes, spacing } from '@/theme';

interface TeamCodeTabProps {
  teamId: string;
  githubRepo: string | null | undefined;
  isLeader: boolean;
  onRepoChanged: (repo: string | null) => void;
}

const MONO_FONT = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

export function TeamCodeTab({
  teamId,
  githubRepo,
  isLeader,
  onRepoChanged,
}: TeamCodeTabProps) {
  const [repoInput, setRepoInput] = useState('');
  const [linking, setLinking] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [unlinkOpen, setUnlinkOpen] = useState(false);
  const [unlinking, setUnlinking] = useState(false);

  const [section, setSection] = useState<GitHubSection>('overview');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [overview, setOverview] = useState<GitHubOverview | null>(null);
  const [filesData, setFilesData] = useState<GitHubFilesResponse | null>(null);
  const [currentPath, setCurrentPath] = useState('');
  const [commits, setCommits] = useState<GitHubCommit[]>([]);
  const [pulls, setPulls] = useState<GitHubIssueOrPR[]>([]);
  const [issues, setIssues] = useState<GitHubIssueOrPR[]>([]);

  const loadSection = useCallback(
    async (targetSection: GitHubSection, path = '') => {
      if (!githubRepo) return;
      setLoading(true);
      setError(null);
      try {
        if (targetSection === 'overview') {
          setOverview(await api.getGitHubOverview(teamId));
        } else if (targetSection === 'files') {
          setFilesData(await api.getGitHubFiles(teamId, path));
          setCurrentPath(path);
        } else if (targetSection === 'commits') {
          const res = await api.getGitHubCommits(teamId);
          setCommits(res.items);
        } else if (targetSection === 'pulls') {
          const res = await api.getGitHubPulls(teamId);
          setPulls(res.items);
        } else if (targetSection === 'issues') {
          const res = await api.getGitHubIssues(teamId);
          setIssues(res.items);
        }
      } catch (err) {
        setError(
          err instanceof ApiError
            ? err.message
            : 'Could not load GitHub data.',
        );
      } finally {
        setLoading(false);
      }
    },
    [teamId, githubRepo],
  );

  useEffect(() => {
    if (githubRepo) {
      loadSection(section, section === 'files' ? currentPath : '');
    }
  }, [githubRepo, section]);

  const handleLink = async () => {
    const trimmed = repoInput.trim();
    if (!trimmed) {
      setLinkError('Enter a repository like owner/name');
      return;
    }
    setLinkError(null);
    setLinking(true);
    try {
      const res = await api.linkGitHubRepo(teamId, trimmed);
      setRepoInput('');
      setSection('overview');
      onRepoChanged(res.github_repo);
    } catch (err) {
      setLinkError(
        err instanceof ApiError ? err.message : 'Could not link repository.',
      );
    } finally {
      setLinking(false);
    }
  };

  const handleUnlink = async () => {
    setUnlinking(true);
    try {
      await api.unlinkGitHubRepo(teamId);
      setUnlinkOpen(false);
      setOverview(null);
      setFilesData(null);
      setCommits([]);
      setPulls([]);
      setIssues([]);
      setCurrentPath('');
      onRepoChanged(null);
    } catch (err) {
      setUnlinkOpen(false);
      setError(
        err instanceof ApiError ? err.message : 'Could not unlink repository.',
      );
    } finally {
      setUnlinking(false);
    }
  };

  const goUpFolder = () => {
    if (!currentPath) return;
    const parts = currentPath.split('/');
    parts.pop();
    loadSection('files', parts.join('/'));
  };

  if (!githubRepo) {
    if (!isLeader) {
      return (
        <EmptyState
          title="No repository linked"
          description="Ask a team leader to link a public GitHub repository for this project."
          icon={<GitBranch size={sizes.iconLg} color={colors.primary} />}
        />
      );
    }

    return (
      <Card style={styles.card}>
        <AppText variant="cardTitle">Link Public GitHub Repo</AppText>
        <AppText variant="body" color={colors.textMuted}>
          Browse README, files, commits, pull requests, and issues right inside
          TeamSync. Only public repositories are supported.
        </AppText>

        {linkError ? (
          <View style={styles.errorBanner}>
            <AppText variant="caption" color={colors.red}>
              {linkError}
            </AppText>
          </View>
        ) : null}

        <Input
          label="Repository (owner/name)"
          placeholder="e.g. octocat/Hello-World"
          value={repoInput}
          onChangeText={setRepoInput}
          autoCapitalize="none"
          autoCorrect={false}
          editable={!linking}
        />

        <Button label="Link Repository" onPress={handleLink} loading={linking} />
      </Card>
    );
  }

  return (
    <View style={styles.container}>
      {/* Linked repo header */}
      <Card style={styles.repoHeader}>
        <View style={styles.repoInfo}>
          <AppText variant="caption" color={colors.textMuted}>
            Linked Repository
          </AppText>
          <AppText variant="cardTitle" color={colors.primary} numberOfLines={1}>
            {githubRepo}
          </AppText>
        </View>
        <View style={styles.repoActions}>
          <Pressable
            onPress={() => Linking.openURL(`https://github.com/${githubRepo}`)}
            style={styles.iconBtn}
            accessibilityLabel="Open repository on GitHub"
          >
            <ExternalLink size={sizes.iconMd} color={colors.primary} />
          </Pressable>
          {isLeader ? (
            <Pressable
              onPress={() => setUnlinkOpen(true)}
              style={styles.iconBtn}
              accessibilityLabel="Unlink repository"
            >
              <Unlink size={sizes.iconMd} color={colors.red} />
            </Pressable>
          ) : null}
        </View>
      </Card>

      {/* Sub-navigation */}
      <View style={styles.subTabs}>
        <Chip
          label="README"
          selected={section === 'overview'}
          onPress={() => setSection('overview')}
        />
        <Chip
          label="Files"
          selected={section === 'files'}
          onPress={() => setSection('files')}
        />
        <Chip
          label="Commits"
          selected={section === 'commits'}
          onPress={() => setSection('commits')}
        />
        <Chip
          label="PRs"
          selected={section === 'pulls'}
          onPress={() => setSection('pulls')}
        />
        <Chip
          label="Issues"
          selected={section === 'issues'}
          onPress={() => setSection('issues')}
        />
      </View>

      {loading ? (
        <Loader message="Loading from GitHub..." />
      ) : error ? (
        <ErrorState
          message={error}
          onRetry={() => loadSection(section, currentPath)}
        />
      ) : section === 'overview' && overview ? (
        <Card style={styles.card}>
          {overview.description ? (
            <AppText variant="body" color={colors.navy}>
              {overview.description}
            </AppText>
          ) : null}
          <View style={styles.statsRow}>
            <Chip label={`★ ${overview.stars} stars`} tone="primary" />
            <Chip label={`${overview.forks} forks`} tone="neutral" />
            <Chip label={overview.default_branch} tone="blue" />
          </View>
          {overview.readme ? (
            <View style={styles.codeBox}>
              <AppText variant="caption" color={colors.navy} style={styles.mono}>
                {overview.readme}
              </AppText>
            </View>
          ) : (
            <AppText variant="body" color={colors.textMuted}>
              No README found in this repository.
            </AppText>
          )}
        </Card>
      ) : section === 'files' && filesData ? (
        <View style={styles.list}>
          {currentPath ? (
            <Pressable onPress={goUpFolder} style={styles.upRow}>
              <ArrowLeft size={sizes.iconSm} color={colors.primary} />
              <AppText variant="bodyMedium" color={colors.primary}>
                Back ({currentPath})
              </AppText>
            </Pressable>
          ) : null}

          {filesData.kind === 'dir' ? (
            filesData.items.map((item) => (
              <Card
                key={item.path}
                onPress={() => loadSection('files', item.path)}
                style={styles.itemCard}
              >
                <View style={styles.itemRow}>
                  {item.type === 'dir' ? (
                    <Folder size={sizes.iconMd} color={colors.primary} />
                  ) : (
                    <FileText size={sizes.iconMd} color={colors.textMuted} />
                  )}
                  <AppText
                    variant="bodyMedium"
                    color={colors.navy}
                    numberOfLines={1}
                    style={styles.flex1}
                  >
                    {item.name}
                  </AppText>
                </View>
              </Card>
            ))
          ) : (
            <Card style={styles.card}>
              <AppText variant="cardTitle">{filesData.name}</AppText>
              {filesData.is_binary_or_large || filesData.content === null ? (
                <View style={styles.card}>
                  <AppText variant="body" color={colors.textMuted}>
                    This file is binary or larger than 100 KB.
                  </AppText>
                  <Button
                    label="Open on GitHub"
                    variant="secondary"
                    onPress={() => Linking.openURL(filesData.html_url)}
                  />
                </View>
              ) : (
                <View style={styles.codeBox}>
                  <AppText
                    variant="caption"
                    color={colors.navy}
                    style={styles.mono}
                  >
                    {filesData.content}
                  </AppText>
                </View>
              )}
            </Card>
          )}
        </View>
      ) : section === 'commits' ? (
        commits.length === 0 ? (
          <EmptyState title="No commits" />
        ) : (
          <View style={styles.list}>
            {commits.map((c) => (
              <Card
                key={c.sha}
                onPress={() => c.html_url && Linking.openURL(c.html_url)}
                style={styles.itemCard}
              >
                <View style={styles.itemRow}>
                  <GitCommit size={sizes.iconMd} color={colors.primary} />
                  <View style={styles.flex1}>
                    <AppText variant="bodyMedium" numberOfLines={2}>
                      {c.message}
                    </AppText>
                    <AppText variant="caption" color={colors.textMuted}>
                      {c.sha} · {c.author}
                    </AppText>
                  </View>
                </View>
              </Card>
            ))}
          </View>
        )
      ) : section === 'pulls' ? (
        pulls.length === 0 ? (
          <EmptyState
            title="No open pull requests"
            description="Open pull requests will appear here."
          />
        ) : (
          <View style={styles.list}>
            {pulls.map((p) => (
              <Card
                key={p.number}
                onPress={() => p.html_url && Linking.openURL(p.html_url)}
                style={styles.itemCard}
              >
                <View style={styles.itemRow}>
                  <GitPullRequest size={sizes.iconMd} color={colors.green} />
                  <View style={styles.flex1}>
                    <AppText variant="bodyMedium" numberOfLines={2}>
                      #{p.number} {p.title}
                    </AppText>
                    <AppText variant="caption" color={colors.textMuted}>
                      by {p.author}
                    </AppText>
                  </View>
                </View>
              </Card>
            ))}
          </View>
        )
      ) : issues.length === 0 ? (
        <EmptyState
          title="No open issues"
          description="Open issues will appear here."
        />
      ) : (
        <View style={styles.list}>
          {issues.map((iss) => (
            <Card
              key={iss.number}
              onPress={() => iss.html_url && Linking.openURL(iss.html_url)}
              style={styles.itemCard}
            >
              <View style={styles.itemRow}>
                <CircleDot size={sizes.iconMd} color={colors.orange} />
                <View style={styles.flex1}>
                  <AppText variant="bodyMedium" numberOfLines={2}>
                    #{iss.number} {iss.title}
                  </AppText>
                  <AppText variant="caption" color={colors.textMuted}>
                    by {iss.author}
                  </AppText>
                </View>
              </View>
            </Card>
          ))}
        </View>
      )}

      <ConfirmDialog
        visible={unlinkOpen}
        title="Unlink repository?"
        message={`Remove ${githubRepo} from this team? You can link another public repo anytime.`}
        confirmLabel="Unlink"
        destructive
        loading={unlinking}
        onConfirm={handleUnlink}
        onCancel={() => setUnlinkOpen(false)}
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
  errorBanner: {
    backgroundColor: colors.redSoft,
    borderRadius: radius.control,
    padding: spacing.md,
  },
  repoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    padding: spacing.md,
  },
  repoInfo: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  repoActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subTabs: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  statsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  codeBox: {
    backgroundColor: colors.background,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  mono: {
    fontFamily: MONO_FONT,
  },
  list: {
    gap: spacing.sm,
  },
  upRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.xs,
  },
  itemCard: {
    padding: spacing.md,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  flex1: {
    flex: 1,
    minWidth: 0,
  },
});

