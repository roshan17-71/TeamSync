import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  AppText,
  Avatar,
  Button,
  Card,
  ConfirmDialog,
  ErrorState,
  Input,
  Loader,
  Screen,
} from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { api, ApiError, Profile } from '@/lib/api';
import { colors, radius, spacing } from '@/theme';

export default function ProfileScreen() {
  const { user, signOut } = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [logoutDialogVisible, setLogoutDialogVisible] = useState(false);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await api.getMe();
      setProfile(data);
      setName(data.name);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Could not load your profile.';
      setLoadError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const handleSave = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setSaveError('Name cannot be empty.');
      return;
    }
    if (trimmed.length > 60) {
      setSaveError('Name must be 60 characters or fewer.');
      return;
    }

    setSaveError(null);
    setSavedMessage(null);
    setSaving(true);
    try {
      const updated = await api.updateMe(trimmed);
      setProfile(updated);
      setName(updated.name);
      setSavedMessage('Profile updated.');
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : 'Failed to update name.';
      setSaveError(msg);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Screen>
        <Loader fullScreen message="Loading profile..." />
      </Screen>
    );
  }

  if (loadError) {
    return (
      <Screen contentStyle={styles.centered}>
        <ErrorState message={loadError} onRetry={loadProfile} />
        <Button
          label="Log out"
          variant="secondary"
          onPress={() => setLogoutDialogVisible(true)}
        />
        <ConfirmDialog
          visible={logoutDialogVisible}
          title="Log out?"
          message="You will need to sign in again to access your teams."
          confirmLabel="Log out"
          destructive
          onConfirm={async () => {
            setLogoutDialogVisible(false);
            await signOut();
          }}
          onCancel={() => setLogoutDialogVisible(false)}
        />
      </Screen>
    );
  }

  const unchanged = name.trim() === (profile?.name ?? '').trim();

  return (
    <Screen scroll keyboardAvoiding contentStyle={styles.container}>
      <AppText variant="screenTitle">Profile</AppText>

      <Card style={styles.identityCard}>
        <Avatar name={profile?.name ?? 'Student'} size={56} />
        <View style={styles.identityText}>
          <AppText variant="cardTitle" numberOfLines={1}>
            {profile?.name ?? 'Student'}
          </AppText>
          <AppText variant="caption" color={colors.textMuted} numberOfLines={1}>
            {user?.email ?? ''}
          </AppText>
        </View>
      </Card>

      <Card style={styles.formCard}>
        <AppText variant="sectionTitle">Edit details</AppText>

        {savedMessage ? (
          <View style={styles.successBanner}>
            <AppText variant="caption" color={colors.green}>
              {savedMessage}
            </AppText>
          </View>
        ) : null}

        <Input
          label="Display Name"
          value={name}
          onChangeText={(value) => {
            setName(value);
            setSaveError(null);
            setSavedMessage(null);
          }}
          error={saveError ?? undefined}
          placeholder="Your name"
          editable={!saving}
        />

        <Button
          label="Save changes"
          onPress={handleSave}
          loading={saving}
          disabled={unchanged}
        />
      </Card>

      <Button
        label="Log out"
        variant="secondary"
        onPress={() => setLogoutDialogVisible(true)}
      />

      <ConfirmDialog
        visible={logoutDialogVisible}
        title="Log out?"
        message="You will need to sign in again to access your teams and tasks."
        confirmLabel="Log out"
        destructive
        onConfirm={async () => {
          setLogoutDialogVisible(false);
          await signOut();
        }}
        onCancel={() => setLogoutDialogVisible(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingTop: spacing.lg,
    gap: spacing.lg,
  },
  centered: {
    justifyContent: 'center',
    gap: spacing.md,
  },
  identityCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  identityText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  formCard: {
    gap: spacing.md,
  },
  successBanner: {
    backgroundColor: colors.greenSoft,
    borderRadius: radius.control,
    padding: spacing.md,
  },
});

