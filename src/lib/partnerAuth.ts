import { useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase';

export type PartnerAccess = {
  status: 'unconfigured' | 'loading' | 'signed_out' | 'partner' | 'denied';
  email: string | null;
};

const partnerRole = (user: User | null | undefined): boolean => {
  const role = user?.app_metadata?.role;
  return role === 'partner' || role === 'admin';
};

const accessForUser = (user: User | null): PartnerAccess => {
  if (!user) return { status: 'signed_out', email: null };
  if (!partnerRole(user)) return { status: 'denied', email: user.email ?? null };
  return { status: 'partner', email: user.email ?? null };
};

export const usePartnerAccess = (): PartnerAccess => {
  const [access, setAccess] = useState<PartnerAccess>(() => (
    isSupabaseConfigured ? { status: 'loading', email: null } : { status: 'unconfigured', email: null }
  ));

  useEffect(() => {
    const client = getSupabase();
    if (!client) return;
    let active = true;
    const apply = (user: User | null) => { if (active) setAccess(accessForUser(user)); };
    void client.auth.getSession().then(async ({ data }) => {
      if (!data.session) { apply(null); return; }
      const { data: userData } = await client.auth.getUser();
      apply(userData.user ?? null);
    });
    const { data } = client.auth.onAuthStateChange((_event, session: Session | null) => {
      apply(session?.user ?? null);
    });
    return () => { active = false; data.subscription.unsubscribe(); };
  }, []);

  return access;
};

export const signInWithPassword = async (email: string, password: string): Promise<string | null> => {
  const client = getSupabase();
  if (!client) return 'Supabase is not configured.';
  const { error } = await client.auth.signInWithPassword({ email: email.trim(), password });
  return error ? error.message : null;
};

export const sendMagicLink = async (email: string): Promise<string | null> => {
  const client = getSupabase();
  if (!client) return 'Supabase is not configured.';
  const { error } = await client.auth.signInWithOtp({
    email: email.trim(),
    options: { emailRedirectTo: `${window.location.origin}/atelier` },
  });
  return error ? error.message : null;
};

export const signOutPartner = async (): Promise<void> => {
  await getSupabase()?.auth.signOut();
};
