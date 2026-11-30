import { useEffect } from 'react';
import { Gem, KeyRound, Menu, Palette, RotateCcw, X } from 'lucide-react';

export type View = 'studio' | 'generating' | 'reveal' | 'client_dashboard' | 'client_confirmed' | 'client_pieces_gallery' | 'jeweler_portal' | 'jeweler_work_order' | 'jeweler_outbound' | 'refund_policy' | 'privacy' | 'terms' | 'not_found';

const DEV_MODE = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('debug');

export function SiteHeader({ menuOpen, setMenuOpen, goView, onViewPieces, showPartnerPortal = false, onReset }: { menuOpen: boolean; setMenuOpen: (value: boolean) => void; goView: (view: View) => void; onViewPieces: () => void; showPartnerPortal?: boolean; onReset: () => void }) {
  const close = () => setMenuOpen(false);
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenuOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen, setMenuOpen]);
  return (
    <header className="brand-header relative z-50">
      {DEV_MODE && (
        <div className="brand-corner brand-corner-left">
          <span className="engine-pill">
            <span className="h-2 w-2 rounded-full bg-emerald-400" /> Engine Connected
          </span>
        </div>
      )}
      <div className="brand-lockup flex w-full flex-col items-center justify-center">
        <img src="/jewlr-emblem.png" alt="JWLR atelier emblem" className="brand-emblem mb-1 h-9 w-auto object-contain opacity-90 drop-shadow-[0_2px_10px_rgba(212,175,55,0.22)]" />
        <div className="luxury-serif brand-wordmark bg-gradient-to-r from-[#F5E6C8] via-[#D4AF37] to-[#AA7C11] bg-clip-text text-[26px] font-semibold tracking-[0.2em] text-transparent">
          JWLR
        </div>
        <div className="mt-1.5 text-center text-[10px] font-medium uppercase tracking-[0.18em] text-[#C5A059]">
          Atelier &amp; Heirloom Studio
        </div>
        <p className="luxury-serif mt-6 text-center text-3xl font-light tracking-normal text-white">
          Make it <em className="gold-text italic">unrepeatable.</em>
        </p>
        <p className="mx-auto mt-2 max-w-[280px] text-center text-xs font-normal leading-relaxed text-[#9E978E]">
          A considered brief for a piece made once, then handed down.
        </p>
      </div>
      <div className="brand-corner brand-corner-right">
        <button type="button" onClick={() => setMenuOpen(!menuOpen)} aria-expanded={menuOpen} aria-haspopup="menu" aria-label={menuOpen ? 'Close atelier menu' : 'Open atelier menu'} className="relative z-50 rounded p-2 text-stone-400 hover:text-amber-200">
          {menuOpen ? <X size={21} /> : <Menu size={21} />}
        </button>
      </div>
      {menuOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={close} />
          <div role="menu" aria-label="Atelier menu" className="absolute right-4 top-14 z-50 w-64 max-w-[calc(100vw-2rem)] rounded-lg border border-zinc-800 bg-zinc-950 p-2 shadow-2xl">
            <button type="button" onClick={() => { close(); goView('studio'); }} className="flex w-full items-center gap-3 rounded px-3 py-3 text-left text-[10px] uppercase tracking-[.14em] text-stone-300 hover:bg-white/[.05] hover:text-amber-200">
              <Palette size={14} /> Studio Intake (New Custom Design)
            </button>
            <button type="button" onClick={() => { close(); onViewPieces(); }} className="flex w-full items-center gap-3 rounded px-3 py-3 text-left text-[10px] uppercase tracking-[.14em] text-amber-200 hover:bg-amber-300/[.08]">
              <Gem size={14} /> View My Pieces
            </button>
            {showPartnerPortal && <button type="button" onClick={() => { close(); goView('jeweler_portal'); }} className="flex w-full items-center gap-3 rounded px-3 py-3 text-left text-[10px] uppercase tracking-[.14em] text-stone-300 hover:bg-white/[.05] hover:text-amber-200">
              <KeyRound size={14} /> Atelier queue
            </button>}
            <div className="my-1 border-t border-zinc-800" />
            <button type="button" onClick={() => { close(); onReset(); }} className="flex w-full items-center gap-3 rounded px-3 py-3 text-left text-[10px] uppercase tracking-[.14em] text-stone-500 hover:bg-white/[.05] hover:text-red-300">
              <RotateCcw size={14} /> Clear Session / Reset Demo
            </button>
          </div>
        </>
      )}
    </header>
  );
}
