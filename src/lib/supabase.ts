import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const rawEnabled = import.meta.env.VITE_ENABLE_SUPABASE;
const supabaseUrl =
  typeof import.meta.env.VITE_SUPABASE_URL === 'string'
    ? import.meta.env.VITE_SUPABASE_URL.trim()
    : '';
const supabaseAnonKey =
  typeof import.meta.env.VITE_SUPABASE_ANON_KEY === 'string'
    ? import.meta.env.VITE_SUPABASE_ANON_KEY.trim()
    : '';

function isValidSupabaseUrl(value: string): boolean {
  if (!value) {
    return false;
  }

  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const isSupabaseFlagEnabled = rawEnabled === 'true';
export const hasSupabaseConfig = Boolean(
  isValidSupabaseUrl(supabaseUrl) && supabaseAnonKey
);

function createSafeSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseFlagEnabled || !hasSupabaseConfig) {
    return null;
  }

  try {
    return createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    });
  } catch {
    return null;
  }
}

/**
 * Supabase remains completely disabled unless VITE_ENABLE_SUPABASE is strictly "true"
 * and valid client configuration variables are present.
 * When disabled or misconfigured, createClient is not used and no network connection is initiated.
 */
export const supabase: SupabaseClient | null = createSafeSupabaseClient();
export const isSupabaseEnabled = Boolean(supabase);
