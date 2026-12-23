import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const supabasePublishableKey =
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';

if (!supabaseUrl || !supabasePublishableKey) {
  console.warn(
    'Supabase URL or Publishable Key is missing. Check mobile/.env.',
  );
}

const isWebServer = Platform.OS === 'web' && typeof window === 'undefined';

const safeStorage = {
  getItem: (key: string) =>
    isWebServer ? Promise.resolve(null) : AsyncStorage.getItem(key),
  setItem: (key: string, value: string) =>
    isWebServer ? Promise.resolve() : AsyncStorage.setItem(key, value),
  removeItem: (key: string) =>
    isWebServer ? Promise.resolve() : AsyncStorage.removeItem(key),
};

/** Supabase client configured strictly for authentication with persisted sessions. */
export const supabase = createClient(supabaseUrl, supabasePublishableKey, {
  auth: {
    storage: safeStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});
