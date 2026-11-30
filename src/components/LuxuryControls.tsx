import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export type DropdownOption = { value: string; label: string; disabled?: boolean };

export function LuxuryDropdown({ label, value, onChange, options, renderSwatch }: { label: string; value: string; onChange: (value: string) => void; options: DropdownOption[]; renderSwatch?: (option: DropdownOption) => React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', handler);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', handler); document.removeEventListener('keydown', onKey); };
  }, [open]);
  const selected = options.find((o) => o.value === value);
  return (
    <label className="block">
      <span className="eyebrow mb-2 block">{label}</span>
      <div className="relative" ref={ref}>
        <button type="button" aria-haspopup="listbox" aria-expanded={open} aria-label={`${label}: ${selected?.label ?? 'Select an option'}`} onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between rounded-lg border border-zinc-800 bg-zinc-900/90 px-3.5 py-3 text-sm text-stone-200 outline-none transition hover:border-amber-400/30 focus:border-amber-400/60">
          <span className="flex items-center gap-2.5 truncate">
            {selected && renderSwatch?.(selected)}
            <span className="truncate">{selected?.label ?? 'Select an option'}</span>
          </span>
          <ChevronDown size={15} className={`shrink-0 text-amber-300/70 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
        </button>
        {open && (
          <div role="listbox" aria-label={label} className="absolute left-0 right-0 top-full z-50 mt-1.5 max-h-[220px] overflow-y-auto rounded-lg border border-[#c5a059]/30 bg-[#18181b] p-1.5 shadow-2xl shadow-black scrollbar-thin" style={{ boxShadow: '0 20px 60px rgba(0,0,0,.6), 0 0 1px rgba(197,160,89,.15)' }}>
            {options.map((option) => (
              <button key={option.value} type="button" disabled={option.disabled} onClick={() => { if (option.disabled) return; onChange(option.value); setOpen(false); }} className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition ${option.disabled ? 'cursor-not-allowed opacity-30' : 'hover:bg-amber-300/[.06]'} ${option.value === value ? 'bg-amber-300/[.04]' : ''}`}>
                <span className="flex items-center gap-2.5 truncate">
                  {renderSwatch?.(option)}
                  <span className={`truncate ${option.value === value ? 'text-amber-200' : 'text-stone-300'}`}>{option.label}</span>
                </span>
                {option.value === value && <Check size={14} className="shrink-0 text-amber-300" strokeWidth={1.5} />}
              </button>
            ))}
          </div>
        )}
      </div>
    </label>
  );
}

const metalSwatchColors: Record<string, string> = {
  '925 Sterling Silver': '#c0c0c8',
  '10k Yellow Gold': '#d4b96a',
  '10k White Gold': '#d8d8e0',
  '14k Yellow Gold': '#e5c158',
  '14k White Gold': '#dcdce6',
  '14k Rose Gold': '#e1b4a4',
  '18k Yellow Gold': '#f0d080',
  '950 Platinum': '#b8b8c4',
};

export function MetalSwatch({ label }: { label: string }) {
  const color = metalSwatchColors[label] ?? '#c0c0c8';
  return <span className="inline-block h-5 w-5 shrink-0 rounded-full border border-white/20" style={{ background: `radial-gradient(circle at 35% 30%, ${color}, ${color}dd 60%, ${color}99)` }} />;
}

const stoneSwatchColors: Record<string, string> = {
  'None (Solid Metalwork / No Gemstones)': '#3a3a3a',
  'None (Pure Sculptural Metalwork)': '#3a3a3a',
  'Lab-Grown Diamond': '#f0f0f5',
  'Natural Mined Diamond': '#f5f5fa',
  'Royal Ceylon Sapphire': '#2557b8',
  'Colombian Emerald': '#1c8c56',
  'Moissanite': '#e8e8f0',
  'Black Onyx': '#1a1a1a',
  'Pigeon Blood Ruby': '#c01a2e',
};

export function StoneSwatch({ label }: { label: string }) {
  const color = stoneSwatchColors[label] ?? '#3a3a3a';
  const isSparkly = label.includes('Diamond') || label.includes('Moissanite');
  return <span className="inline-block h-5 w-5 shrink-0" style={{ background: isSparkly ? `radial-gradient(circle at 30% 25%, #ffffff, ${color} 50%, ${color}cc)` : `radial-gradient(circle at 35% 30%, ${color}, ${color}bb 60%, ${color}88)`, clipPath: 'polygon(50% 0%, 100% 38%, 82% 100%, 18% 100%, 0% 38%)', border: 'none' }} />;
}

export function ShapeSilhouette({ shape, active }: { shape: string; active: boolean }) {
  const stroke = active ? '#e5c158' : '#a8a29e';
  const sw = 1.5;
  const common = { fill: 'none', stroke, strokeWidth: sw };
  const shapes: Record<string, React.ReactNode> = {
    'Round Brilliant': <circle cx="20" cy="20" r="13" {...common} />,
    'Oval': <ellipse cx="20" cy="20" rx="13" ry="9" {...common} />,
    'Emerald Cut': <path d="M10 12 L30 12 L33 15 L33 25 L30 28 L10 28 L7 25 L7 15 Z" {...common} />,
    'Pear': <path d="M20 6 C27 10 28 20 24 27 C22 30 18 30 16 27 C12 20 13 10 20 6 Z" {...common} />,
    'Cushion': <path d="M12 9 C16 7 24 7 28 9 C30 13 30 27 28 31 C24 33 16 33 12 31 C10 27 10 13 12 9 Z" {...common} />,
    'Marquise': <path d="M20 6 C28 14 28 26 20 34 C12 26 12 14 20 6 Z" {...common} />,
    'Princess': <path d="M8 8 L32 8 L32 32 L8 32 Z" {...common} />,
  };
  return (
    <svg viewBox="0 0 40 40" className="mx-auto h-9 w-9">
      {shapes[shape] ?? <circle cx="20" cy="20" r="13" {...common} />}
    </svg>
  );
}

export function ShapeGrid({ value, onChange, options }: { value: string; onChange: (value: string) => void; options: string[] }) {
  return (
    <div>
      <span className="eyebrow mb-2.5 block">Cut / shape</span>
      <div className="grid grid-cols-3 gap-2">
        {options.map((shape) => (
          <button key={shape} type="button" aria-pressed={value === shape} onClick={() => onChange(shape)} className={`flex min-w-0 flex-col items-center gap-1.5 rounded-lg border p-2.5 transition ${value === shape ? 'border-amber-300/50 bg-amber-300/[.06]' : 'border-zinc-800 hover:border-amber-400/25'}`}>
            <ShapeSilhouette shape={shape} active={value === shape} />
            <span className={`text-center text-[8.5px] font-medium uppercase leading-tight tracking-wider ${value === shape ? 'text-amber-200' : 'text-stone-500'}`}>{shape}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export type GemstoneArrangement = 'center-only' | 'accents-only' | 'center-and-accents';

const arrangementOptions: Array<{ value: GemstoneArrangement; label: string }> = [
  { value: 'center-only', label: 'Center Stone Only' },
  { value: 'accents-only', label: 'Accents Only' },
  { value: 'center-and-accents', label: 'Center + Accents' },
];

export function GemstoneArrangementSelector({ value, onChange }: { value: GemstoneArrangement; onChange: (value: GemstoneArrangement) => void }) {
  return (
    <div>
      <span className="eyebrow mb-2.5 block">Gemstone arrangement</span>
      <div className="flex gap-1.5 rounded-xl border border-[#c5a059]/40 bg-zinc-950/40 p-1.5 sm:gap-2" style={{ boxShadow: value !== 'center-and-accents' ? '0 0 16px rgba(197,160,89,.10)' : 'none' }}>
        {arrangementOptions.map((opt) => (
          <button key={opt.value} type="button" aria-pressed={value === opt.value} onClick={() => onChange(opt.value)} className={`min-w-0 flex-1 rounded-lg border px-1.5 py-2.5 text-center text-[9px] font-semibold uppercase leading-tight tracking-[.08em] transition sm:px-3 sm:text-[10px] sm:tracking-[.12em] ${value === opt.value ? 'border-[#c5a059]/70 bg-amber-300/10 text-amber-200' : 'border-transparent text-stone-500 opacity-70 hover:text-stone-300'}`} style={value === opt.value ? { boxShadow: '0 0 14px rgba(197,160,89,.18)' } : undefined}>
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function FloatingLedger({ price, config }: { price: number; config: { metal: { label: string }; stoneType: string; carat: string; shape: string; size: string; chainLength: string; category: string } }) {
  const metalShort = config.metal.label.replace('k ', 'k ').split(' ').slice(-2).join(' ');
  const sizeDisplay = config.category === 'Chain Only' ? config.chainLength : config.size;
  const chips = [metalShort, `${config.carat} ${config.shape}`, sizeDisplay].filter(Boolean);
  return (
    <div className="fixed bottom-0 left-0 right-0 z-40 border-t border-[#c5a059]/20 bg-[#0a0a0b]/95 px-4 py-2.5 backdrop-blur-xl">
      <div className="mx-auto flex max-w-xl items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-[9px] uppercase tracking-[.14em] text-stone-500">Total with BC tax</span>
          <span key={price} className="mono text-sm font-medium text-amber-200 tabular-nums" style={{ animation: 'breathe 1.2s ease-in-out 1' }}>${new Intl.NumberFormat('en-CA', { maximumFractionDigits: 0 }).format(price)} CAD</span>
        </div>
        <div className="hidden flex-wrap items-center justify-end gap-1.5 sm:flex">
          {chips.map((chip, i) => (
            <span key={i} className="rounded-full border border-zinc-700/60 bg-zinc-900/60 px-2.5 py-1 text-[9px] font-medium uppercase tracking-wider text-stone-400">{chip}</span>
          ))}
        </div>
      </div>
    </div>
  );
}
