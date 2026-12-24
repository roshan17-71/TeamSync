import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Layers } from 'lucide-react-native';
import { AppText, Button, Card, Input, Screen } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { colors, radius, sizes, spacing } from '@/theme';

export default function SignUpScreen() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSignUp = async () => {
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName) {
      setError('Please enter your full name.');
      return;
    }
    if (!trimmedEmail || !password) {
      setError('Please enter your email and password.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const { data, error: authError } = await supabase.auth.signUp({
        email: trimmedEmail,
        password,
        options: {
          data: {
            name: trimmedName,
          },
        },
      });

      if (authError) {
        setError(authError.message);
        return;
      }

      if (!data.session) {
        setInfo(
          'Account created! Check your email to confirm, or disable email confirmation in Supabase for development.',
        );
      }
    } catch {
      setError('Unable to create account. Please try again.');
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
          Create account
        </AppText>
        <AppText variant="body" color={colors.textMuted} style={styles.subtitle}>
          Join your student team workspace in seconds.
        </AppText>
      </View>

      <Card style={styles.formCard}>
        {error ? (
          <View style={styles.errorBanner}>
            <AppText variant="caption" color={colors.red}>
              {error}
            </AppText>
          </View>
        ) : null}

        {info ? (
          <View style={styles.infoBanner}>
            <AppText variant="caption" color={colors.green}>
              {info}
            </AppText>
          </View>
        ) : null}

        <Input
          label="Full Name"
          placeholder="e.g. Aman Sharma"
          autoCapitalize="words"
          value={name}
          onChangeText={setName}
          editable={!loading}
        />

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
          placeholder="At least 6 characters"
          secureTextEntry
          value={password}
          onChangeText={setPassword}
          editable={!loading}
        />

        <Button
          label="Sign up"
          onPress={handleSignUp}
          loading={loading}
          style={styles.submitBtn}
        />
      </Card>

      <View style={styles.footer}>
        <AppText variant="body" color={colors.textMuted}>
          Already have an account?
        </AppText>
        <Pressable
          onPress={() =>
            router.canGoBack() ? router.back() : router.replace('./login')
          }
          hitSlop={8}
          style={styles.linkTap}
        >
          <AppText variant="bodyMedium" color={colors.primary}>
            Log in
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
  infoBanner: {
    backgroundColor: colors.greenSoft,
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

