import { useState } from 'react';
import type { PartnerAccess } from '@/lib/partnerAuth';

export function PartnerSignIn({ access, onPassword, onMagicLink, onSignOut }: { access: PartnerAccess; onPassword: (email: string, password: string) => Promise<string | null>; onMagicLink: (email: string) => Promise<string | null>; onSignOut: () => Promise<void> }) {
  const [email, setEmail] = useState(access.email ?? '');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const inputClass = 'w-full rounded-lg border border-zinc-800 bg-zinc-900/90 px-3.5 py-3 text-sm text-stone-200 outline-none focus:border-amber-400/60';

  if (access.status === 'loading') {
    return <main className="mx-auto flex min-h-[70vh] w-full max-w-xl items-center px-4 py-10"><p className="text-sm text-stone-400">Checking partner access…</p></main>;
  }
  if (access.status === 'unconfigured') {
    return <main className="mx-auto flex min-h-[70vh] w-full max-w-xl items-center px-4 py-10"><div className="w-full rounded-2xl border border-zinc-800 bg-zinc-950/70 p-6"><div className="eyebrow">Partner access</div><h1 className="luxury-serif mt-2 text-4xl">Supabase is not configured</h1><p className="mt-3 text-sm leading-6 text-stone-400">The atelier queue needs VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY, the lock-down migration, and a user whose app metadata role is partner or admin.</p></div></main>;
  }
  if (access.status === 'denied') {
    return <main className="mx-auto flex min-h-[70vh] w-full max-w-xl items-center px-4 py-10"><div className="w-full rounded-2xl border border-zinc-800 bg-zinc-950/70 p-6"><div className="eyebrow">Partner access</div><h1 className="luxury-serif mt-2 text-4xl">This account is not a partner</h1><p className="mt-3 text-sm leading-6 text-stone-400">{access.email} is signed in, but app_metadata.role is not partner or admin. That role is set in Supabase, not in the browser.</p><button type="button" onClick={() => void onSignOut()} className="mt-6 border border-zinc-700 px-4 py-3 text-[10px] uppercase tracking-[.14em] text-stone-300">Sign out</button></div></main>;
  }

  const submitPassword = async () => {
    setBusy(true);
    setMessage('');
    const error = await onPassword(email, password);
    setMessage(error ?? '');
    setBusy(false);
  };
  const submitLink = async () => {
    setBusy(true);
    setMessage('');
    const error = await onMagicLink(email);
    setMessage(error ?? 'Check your email for the sign-in link. It opens /atelier.');
    setBusy(false);
  };

  return <main className="mx-auto flex min-h-[70vh] w-full max-w-xl items-center px-4 py-10"><div className="w-full rounded-2xl border border-zinc-800 bg-zinc-950/70 p-6"><div className="eyebrow">Partner access</div><h1 className="luxury-serif mt-2 text-4xl">Atelier sign-in</h1><p className="mt-3 text-sm leading-6 text-stone-400">This page is not linked in the public menu. Sign in with the partner account created in Supabase. The queue stays hidden until the account role is partner or admin.</p><form className="mt-6 space-y-4" onSubmit={(event) => { event.preventDefault(); void submitPassword(); }}><label className="block"><span className="eyebrow mb-2 block">Email</span><input type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} className={inputClass} /></label><label className="block"><span className="eyebrow mb-2 block">Password</span><input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} className={inputClass} /></label>{message && <p className="text-xs leading-5 text-amber-100" role="status">{message}</p>}<button type="submit" disabled={busy} className="atelier-cta w-full px-4 py-4 text-[10px] font-semibold uppercase tracking-[.14em] disabled:opacity-50">Sign in</button><button type="button" disabled={busy || !email.trim()} onClick={() => void submitLink()} className="w-full border border-zinc-700 px-4 py-3 text-[10px] uppercase tracking-[.14em] text-stone-300 disabled:opacity-50">Email me a sign-in link</button></form></div></main>;
}
