import { useId } from 'react';

type GemPalette = { deep: string; mid: string; light: string; flash: string; edge: string };

const gemPalettes: Record<string, GemPalette> = {
  diamond: { deep: '#8ea0b8', mid: '#d5deea', light: '#f7fbff', flash: '#ffffff', edge: '#5d6d82' },
  sapphire: { deep: '#08245f', mid: '#1d4ed8', light: '#93c5fd', flash: '#e0f2fe', edge: '#041433' },
  emerald: { deep: '#064e3b', mid: '#059669', light: '#6ee7b7', flash: '#ecfdf5', edge: '#022c22' },
  ruby: { deep: '#7f1d1d', mid: '#e11d48', light: '#fda4af', flash: '#fff1f2', edge: '#4c0519' },
  onyx: { deep: '#050505', mid: '#1f1f1f', light: '#525252', flash: '#e5e5e5', edge: '#000000' },
  moissanite: { deep: '#9fb4c8', mid: '#e7f6ff', light: '#ffffff', flash: '#fde68a', edge: '#64748b' },
  none: { deep: '#27272a', mid: '#3f3f46', light: '#71717a', flash: '#d4d4d8', edge: '#18181b' },
};

const paletteForStone = (label: string): GemPalette => {
  const name = label.toLowerCase();
  if (name.startsWith('none')) return gemPalettes.none;
  if (name.includes('sapphire')) return gemPalettes.sapphire;
  if (name.includes('emerald')) return gemPalettes.emerald;
  if (name.includes('ruby')) return gemPalettes.ruby;
  if (name.includes('onyx')) return gemPalettes.onyx;
  if (name.includes('moissanite')) return gemPalettes.moissanite;
  return gemPalettes.diamond;
};

const polar = (cx: number, cy: number, r: number, deg: number): [number, number] => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
};

const wedge = (cx: number, cy: number, inner: number, outer: number, start: number, end: number): string => {
  const steps = 4;
  const outerPts: string[] = [];
  const innerPts: string[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const [x, y] = polar(cx, cy, outer, start + ((end - start) * i) / steps);
    outerPts.push(`${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`);
  }
  for (let i = steps; i >= 0; i -= 1) {
    const [x, y] = polar(cx, cy, inner, start + ((end - start) * i) / steps);
    innerPts.push(`L${x.toFixed(2)} ${y.toFixed(2)}`);
  }
  return `${outerPts.join(' ')} ${innerPts.join(' ')} Z`;
};

function BrilliantFacets({ palette, id }: { palette: GemPalette; id: string }) {
  const shades = [palette.light, palette.mid, palette.deep, palette.flash];
  return (
    <g>
      <circle cx="50" cy="50" r="47" fill={palette.edge} />
      {Array.from({ length: 8 }, (_, i) => (
        <path key={`bezel-${i}`} d={wedge(50, 50, 16, 46, i * 45 - 8, i * 45 + 37)} fill={shades[i % 4]} />
      ))}
      {Array.from({ length: 16 }, (_, i) => (
        <path key={`girdle-${i}`} d={wedge(50, 50, 38, 47, i * 22.5, (i + 1) * 22.5)} fill={i % 2 ? palette.edge : palette.light} opacity="0.9" />
      ))}
      {Array.from({ length: 8 }, (_, i) => (
        <path key={`star-${i}`} d={wedge(50, 50, 13, 30, i * 45 + 8, i * 45 + 37)} fill={i % 2 ? '#ffffff' : palette.flash} opacity={i % 2 ? 0.42 : 0.7} />
      ))}
      <circle cx="50" cy="50" r="14.5" fill={`url(#${id}-table)`} />
      <circle cx="50" cy="50" r="14.5" fill="none" stroke="#ffffff" strokeOpacity="0.7" strokeWidth="0.7" />
      <ellipse cx="40" cy="38" rx="9" ry="4.2" fill="#ffffff" opacity="0.62" transform="rotate(-28 40 38)" />
      <circle className="gem-spark" cx="36" cy="33" r="1.7" fill="#ffffff" />
      <circle className="gem-spark" cx="63" cy="42" r="1.15" fill="#ffffff" />
      <circle className="gem-spark" cx="52" cy="61" r="1" fill={palette.flash} />
    </g>
  );
}

const shapeClip = (kind: string): string => {
  if (kind === 'oval') return 'M50 4 C72 4 90 24 90 50 C90 76 72 96 50 96 C28 96 10 76 10 50 C10 24 28 4 50 4 Z';
  if (kind === 'pear') return 'M50 5 C74 16 88 40 80 64 C72 88 56 96 50 96 C44 96 28 88 20 64 C12 40 26 16 50 5 Z';
  if (kind === 'cushion') return 'M24 8 H76 C90 8 92 10 92 24 V76 C92 90 90 92 76 92 H24 C10 92 8 90 8 76 V24 C8 10 10 8 24 8 Z';
  if (kind === 'marquise') return 'M50 3 C74 22 86 40 86 50 C86 60 74 78 50 97 C26 78 14 60 14 50 C14 40 26 22 50 3 Z';
  if (kind === 'emerald') return 'M30 8 H70 L92 28 V72 L70 92 H30 L8 72 V28 Z';
  if (kind === 'princess') return 'M10 10 H90 V90 H10 Z';
  if (kind === 'baguette') return 'M16 32 H84 L94 42 V58 L84 68 H16 L6 58 V42 Z';
  return 'M50 4 A46 46 0 1 1 49.9 4 Z';
};

function StepCut({ palette, kind }: { palette: GemPalette; kind: 'emerald' | 'baguette' }) {
  const frame = shapeClip(kind);
  const inset = kind === 'baguette'
    ? ['M24 38 H76 L82 44 V56 L76 62 H24 L18 56 V44 Z', 'M34 44 H66 L70 48 V52 L66 56 H34 L30 52 V48 Z']
    : ['M36 18 H64 L78 32 V68 L64 82 H36 L22 68 V32 Z', 'M44 30 H56 L66 42 V58 L56 70 H44 L34 58 V42 Z'];
  return (
    <g>
      <path d={frame} fill={palette.edge} />
      <path d={frame} fill={palette.deep} transform="translate(0 0) scale(1)" />
      <path d={inset[0]} fill={palette.mid} />
      <path d={inset[1]} fill={palette.light} />
      <path d={inset[1]} fill="#ffffff" opacity="0.28" />
      <path d={kind === 'baguette' ? 'M30 46 H70' : 'M40 46 H62'} stroke="#ffffff" strokeOpacity="0.75" strokeWidth="1.4" strokeLinecap="round" />
      <circle className="gem-spark" cx={kind === 'baguette' ? 36 : 42} cy="44" r="1.3" fill="#ffffff" />
      <circle className="gem-spark" cx={kind === 'baguette' ? 70 : 60} cy="50" r="1" fill={palette.flash} />
    </g>
  );
}

function PrincessCut({ palette }: { palette: GemPalette }) {
  return (
    <g>
      <path d="M12 12 H88 V88 H12 Z" fill={palette.edge} />
      <path d="M16 16 L50 50 L16 84 Z" fill={palette.deep} />
      <path d="M16 16 L84 16 L50 50 Z" fill={palette.light} />
      <path d="M84 16 L84 84 L50 50 Z" fill={palette.mid} />
      <path d="M16 84 L84 84 L50 50 Z" fill={palette.deep} />
      <path d="M28 28 L50 16 L72 28 L50 50 Z" fill="#ffffff" opacity="0.28" />
      <path d="M28 72 L50 84 L72 72 L50 50 Z" fill={palette.edge} opacity="0.45" />
      <path d="M38 38 H62 V62 H38 Z" fill={palette.flash} />
      <path d="M42 42 H58 V52 H42 Z" fill="#ffffff" opacity="0.7" />
      <circle className="gem-spark" cx="34" cy="30" r="1.4" fill="#ffffff" />
      <circle className="gem-spark" cx="68" cy="46" r="1" fill="#ffffff" />
    </g>
  );
}

export function FacetedGem({ label, tone, active = false, large = false }: { label: string; tone?: string; active?: boolean; large?: boolean }) {
  const id = useId().replace(/:/g, '');
  const palette = paletteForStone(tone || label);
  const bare = label.toLowerCase().startsWith('none');
  return (
    <svg viewBox="0 0 100 100" role="img" aria-label={label} className={`gem-stone shrink-0 ${large ? 'h-12 w-12' : 'h-7 w-7'} ${active ? 'is-active' : ''}`}>
      <defs>
        <radialGradient id={`${id}-table`} cx="38%" cy="32%" r="70%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="42%" stopColor={palette.flash} />
          <stop offset="100%" stopColor={palette.light} />
        </radialGradient>
      </defs>
      {bare ? (
        <g>
          <circle cx="50" cy="50" r="42" fill="#18181b" stroke="#3f3f46" strokeWidth="3" />
          <path d="M22 58 Q50 28 78 58" fill="none" stroke="#52525b" strokeWidth="6" strokeLinecap="round" />
          <path d="M28 46 Q50 34 68 44" fill="none" stroke="#d4d4d8" strokeWidth="1.6" strokeLinecap="round" opacity="0.7" />
        </g>
      ) : (
        <BrilliantFacets palette={palette} id={id} />
      )}
    </svg>
  );
}

export function FacetedCut({ shape, stone, active = false }: { shape: string; stone?: string; active?: boolean }) {
  const id = useId().replace(/:/g, '');
  const palette = paletteForStone(stone || 'Lab-Grown Diamond');
  const kind = shape.toLowerCase().includes('baguette')
    ? 'baguette'
    : shape.toLowerCase().includes('emerald')
      ? 'emerald'
      : shape.toLowerCase().includes('oval')
        ? 'oval'
        : shape.toLowerCase().includes('pear')
          ? 'pear'
          : shape.toLowerCase().includes('cushion')
            ? 'cushion'
            : shape.toLowerCase().includes('marquise') || shape.toLowerCase().includes('teardrop')
              ? 'marquise'
              : shape.toLowerCase().includes('princess')
                ? 'princess'
                : 'round';
  const clipId = `${id}-clip`;
  return (
    <svg viewBox="0 0 100 100" role="img" aria-label={`${shape} cut`} className={`gem-stone h-12 w-12 ${active ? 'is-active' : ''}`}>
      <defs>
        <radialGradient id={`${id}-table`} cx="38%" cy="32%" r="70%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="45%" stopColor={palette.flash} />
          <stop offset="100%" stopColor={palette.light} />
        </radialGradient>
        <clipPath id={clipId}>
          <path d={shapeClip(kind)} />
        </clipPath>
      </defs>
      {kind === 'emerald' || kind === 'baguette' ? (
        <StepCut palette={palette} kind={kind} />
      ) : kind === 'princess' ? (
        <PrincessCut palette={palette} />
      ) : (
        <g clipPath={`url(#${clipId})`}>
          <BrilliantFacets palette={palette} id={id} />
        </g>
      )}
      <path d={shapeClip(kind)} fill="none" stroke={active ? '#e5c158' : 'rgba(255,255,255,0.35)'} strokeWidth="1.4" />
    </svg>
  );
}

type MetalFinish = { hi: string; mid: string; deep: string; shade: string; rim: string };

const metalFinish = (label: string): MetalFinish => {
  const name = label.toLowerCase();
  if (name.includes('rose')) return { hi: '#fff1ea', mid: '#e7b5a4', deep: '#a56b62', shade: '#6e3b38', rim: '#f3d2c6' };
  if (name.includes('18k') && name.includes('yellow')) return { hi: '#fff8df', mid: '#f0d078', deep: '#b8860b', shade: '#7a5410', rim: '#fff3c4' };
  if (name.includes('10k') && name.includes('yellow')) return { hi: '#fff6e4', mid: '#d7b56a', deep: '#8d6a32', shade: '#5c4520', rim: '#f3e2bc' };
  if (name.includes('yellow')) return { hi: '#fff4cc', mid: '#e5c158', deep: '#a87520', shade: '#6b4a12', rim: '#ffe7a3' };
  if (name.includes('platinum')) return { hi: '#f4f5f7', mid: '#b7b9c2', deep: '#6f727c', shade: '#3e414a', rim: '#dedfe6' };
  if (name.includes('silver')) return { hi: '#ffffff', mid: '#d5e2ee', deep: '#7f93a8', shade: '#3d4d60', rim: '#eef6ff' };
  if (name.includes('white')) return { hi: '#ffffff', mid: '#e7e8ee', deep: '#9aa0ae', shade: '#555b68', rim: '#f6efe4' };
  return { hi: '#fff6d8', mid: '#e5c158', deep: '#a87520', shade: '#6b4a12', rim: '#ffe7a3' };
};

export function PolishedMetal({ label }: { label: string }) {
  const id = useId().replace(/:/g, '');
  const metal = metalFinish(label);
  return (
    <svg viewBox="0 0 64 64" role="img" aria-label={label} className="h-7 w-7 shrink-0">
      <defs>
        <linearGradient id={`${id}-band`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={metal.hi} />
          <stop offset="28%" stopColor={metal.mid} />
          <stop offset="62%" stopColor={metal.deep} />
          <stop offset="100%" stopColor={metal.shade} />
        </linearGradient>
        <linearGradient id={`${id}-shine`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="45%" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <ellipse cx="32" cy="36" rx="24" ry="15" fill="none" stroke={metal.shade} strokeWidth="8" />
      <ellipse cx="32" cy="34" rx="24" ry="15" fill="none" stroke={`url(#${id}-band)`} strokeWidth="6.5" />
      <ellipse cx="32" cy="35" rx="15" ry="8.5" fill="#0b0d12" />
      <path d="M14 30 Q32 20 50 30" fill="none" stroke={`url(#${id}-shine)`} strokeWidth="2.1" strokeLinecap="round" />
      <path d="M18 27 Q28 23 36 26" fill="none" stroke={metal.rim} strokeWidth="1.1" strokeLinecap="round" opacity="0.9" />
    </svg>
  );
}
