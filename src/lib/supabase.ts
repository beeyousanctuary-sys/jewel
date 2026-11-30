import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? '';

const hasUrl = /^https?:\/\/\S+$/i.test(supabaseUrl);

/**
 * True when the public Supabase URL and anon key are present.
 * The anon key is safe to ship only after the lock-down migration is applied.
 * It can insert a fresh brief and call the client follow-up functions.
 * It cannot read the brief table.
 */
export const isSupabaseConfigured = hasUrl && supabaseAnonKey.length > 0;

const createOptionalClient = (): SupabaseClient | null => {
  if (!isSupabaseConfigured) return null;
  try {
    return createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  } catch {
    return null;
  }
};

export const supabase = createOptionalClient();

export const getSupabase = (): SupabaseClient | null => supabase;
