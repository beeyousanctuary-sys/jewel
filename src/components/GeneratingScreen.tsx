import { useEffect, useState } from 'react';

const ATELIER_PHASES = [
  { eyebrow: 'ATELIER ENGINE IN MOTION', text: 'Translating design motif into primary wax relief...' },
  { eyebrow: 'CALCULATING BENCH SPECIFICATIONS', text: 'Calculating alloy density, sprue flow, and finished gram weight...' },
  { eyebrow: 'PRECISION STONE SEATING', text: 'Securing gemstone seats and calibrating master setting tolerances...' },
  { eyebrow: 'FINAL ATELIER REVEAL', text: 'Rendering directional studio lighting and macro luster studies...' },
] as const;

export function GeneratingScreen({ onCancel }: { onCancel: () => void }) {
  const [elapsedMs, setElapsedMs] = useState(0);
  const [phase, setPhase] = useState(0);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const startedAt = Date.now();
    const interval = window.setInterval(() => setElapsedMs(Date.now() - startedAt), 250);
    return () => window.clearInterval(interval);
  }, []);

  const nextPhase = Math.min(Math.floor(elapsedMs / 11000), ATELIER_PHASES.length - 1);
  useEffect(() => {
    if (nextPhase === phase) return;
    setVisible(false);
    const timeout = window.setTimeout(() => {
      setPhase(nextPhase);
      setVisible(true);
    }, 600);
    return () => window.clearTimeout(timeout);
  }, [nextPhase, phase]);

  const current = ATELIER_PHASES[phase];
  return (
    <main className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[radial-gradient(circle_at_50%_48%,rgba(197,160,89,0.15)_0%,rgba(10,10,11,1)_65%)] px-6 text-center">
      <div className="atelier-loader-lockup">
        <img src="/jewlr-emblem.png" alt="JWLR sculpted gold emblem" className="atelier-loader-emblem" />
        <div className="atelier-loader-wordmark" aria-label="JWLR">J W L R</div>
        <div className="atelier-loader-subtag">{current.eyebrow}</div>
        <div className="atelier-loader-status" aria-live="polite">
          <p className="atelier-phase" style={{ opacity: visible ? 1 : 0, transform: visible ? 'translateY(0)' : 'translateY(8px)', transition: 'opacity 600ms ease, transform 600ms ease' }}>{current.text}</p>
        </div>
        <div className="atelier-progress atelier-progress-delicate" aria-hidden="true">
          <span className="atelier-progress-fill" />
        </div>
        <button type="button" onClick={onCancel} className="mt-8 text-[10px] uppercase tracking-[.16em] text-stone-500 hover:text-amber-200">Cancel and return to the brief</button>
      </div>
    </main>
  );
}
