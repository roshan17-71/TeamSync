import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Layers } from 'lucide-react-native';
import { AppText, Button, Card, Input, Screen } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { colors, radius, sizes, spacing } from '@/theme';

export default function LoginScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Please enter your email and password.');
      return;
    }

    setError(null);
    setLoading(true);
    try {
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });
      if (authError) {
        setError(authError.message);
      }
    } catch {
      setError('Unable to sign in. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen scroll keyboardAvoiding contentStyle={styles.container}>
      <View style={styles.brandBlock}>
        <View style={styles.logoMark}>
          <Layers size={28} color={colors.white} />
        </View>
        <AppText variant="screenTitle" color={colors.navy}>
          TeamSync
        </AppText>
        <AppText variant="body" color={colors.textMuted} style={styles.subtitle}>
          Organize student teams, assign tasks, and track progress together.
        </AppText>
      </View>

      <Card style={styles.formCard}>
        <AppText variant="sectionTitle">Welcome back</AppText>

        {error ? (
          <View style={styles.errorBanner}>
            <AppText variant="caption" color={colors.red}>
              {error}
            </AppText>
          </View>
        ) : null}

        <Input
          label="Email"
          placeholder="you@university.edu"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          value={email}
          onChangeText={setEmail}
          editable={!loading}
        />

        <Input
          label="Password"
          placeholder="Enter your password"
          secureTextEntry
          value={password}
          onChangeText={setPassword}
          editable={!loading}
        />

        <Button
          label="Log in"
          onPress={handleLogin}
          loading={loading}
          style={styles.submitBtn}
        />
      </Card>

      <View style={styles.footer}>
        <AppText variant="body" color={colors.textMuted}>
          Don't have an account?
        </AppText>
        <Pressable
          onPress={() => router.push('./signup')}
          hitSlop={8}
          style={styles.linkTap}
        >
          <AppText variant="bodyMedium" color={colors.primary}>
            Sign up
          </AppText>
        </Pressable>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: spacing.xl,
    gap: spacing.xl,
  },
  brandBlock: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  logoMark: {
    width: 60,
    height: 60,
    borderRadius: radius.card,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  subtitle: {
    textAlign: 'center',
    maxWidth: 280,
  },
  formCard: {
    gap: spacing.md,
  },
  errorBanner: {
    backgroundColor: colors.redSoft,
    borderRadius: radius.control,
    padding: spacing.md,
  },
  submitBtn: {
    marginTop: spacing.xs,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.xs,
  },
  linkTap: {
    minHeight: sizes.minTapTarget,
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
  },
});
