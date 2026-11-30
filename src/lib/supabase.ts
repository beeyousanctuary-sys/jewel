import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? '';

const hasUrl = /^https?:\/\/\S+$/i.test(supabaseUrl);

/**
 * True when both public Supabase settings are present.
 * The anon key is safe to ship only when Row Level Security actually restricts it.
 * The migrations in this repo currently allow anonymous read/write on bespoke_leads.
 */
export const isSupabaseConfigured = hasUrl && supabaseAnonKey.length > 0;

const createOptionalClient = (): SupabaseClient | null => {
  if (!isSupabaseConfigured) return null;
  try {
    return createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  } catch {
    return null;
  }
};

export const supabase = createOptionalClient();

export const getSupabase = (): SupabaseClient | null => supabase;
