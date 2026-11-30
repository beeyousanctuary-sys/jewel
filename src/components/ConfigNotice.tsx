import { useState } from 'react';
import { getGeminiApiKey } from '@/config/gemini';
import { isSupabaseConfigured } from '@/lib/supabase';

const dismissKey = 'jwlr_config_notice_dismissed';

export function ConfigNotice() {
  const missingSupabase = !isSupabaseConfigured;
  const missingGemini = !getGeminiApiKey();
  const [dismissed, setDismissed] = useState(() => window.sessionStorage.getItem(dismissKey) === '1');
  if (dismissed || (!missingSupabase && !missingGemini)) return null;

  const missing = [
    missingGemini ? 'VITE_GEMINI_API_KEY for concept images' : '',
    missingSupabase ? 'VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY for network sync' : '',
  ].filter(Boolean);

  return (
    <div className="border-b border-amber-400/30 bg-[#1a150c] px-4 py-3 text-[#F8F6F0]" role="status">
      <div className="mx-auto flex max-w-3xl items-start justify-between gap-4">
        <p className="text-xs leading-5 text-amber-100">
          Setup still needed: {missing.join('; ')}. The studio keeps working in this browser without them. Copy `.env.example` to `.env.local` and reload.
        </p>
        <button type="button" onClick={() => { window.sessionStorage.setItem(dismissKey, '1'); setDismissed(true); }} className="shrink-0 text-[10px] uppercase tracking-[.14em] text-amber-200">Dismiss</button>
      </div>
    </div>
  );
}
