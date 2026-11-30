import { isNoStone, type PricingInput } from '@/utils/pricing';

type Piece = PricingInput & { shape?: string; chainStyle?: string };

const pluralWord = (word: string): string => {
  const lower = word.toLowerCase();
  if (lower === 'ruby') return 'Rubies';
  if (lower === 'sapphire') return 'Sapphires';
  if (lower === 'emerald') return 'Emeralds';
  if (lower === 'diamond') return 'Diamonds';
  if (lower === 'moissanite') return 'Moissanites';
  if (lower === 'onyx') return 'Onyxes';
  if (lower.endsWith('y') && !/[aeiou]y$/i.test(word)) return `${word.slice(0, -1)}ies`;
  if (/s$/i.test(word)) return word;
  return `${word}s`;
};

/** Pluralise the last word of a stone name: "Pigeon Blood Ruby" → "Pigeon Blood Rubies". */
export const pluralizeStone = (name: string, count: number): string => {
  if (count === 1) return name;
  const parts = name.trim().split(/\s+/);
  const last = parts.pop() ?? name;
  return [...parts, pluralWord(last)].join(' ');
};

/** Same setting string for the concept summary and the image prompt. */
export const settingLabel = (config: Piece): string => {
  const motif = (config.motif || '').toLowerCase();
  if (/prong|claw/.test(motif)) return 'Prong setting';
  if (/bezel|flush/.test(motif)) return 'Bezel setting';
  const arrangement = config.gemstoneArrangement ?? 'center-and-accents';
  const center = !isNoStone(config.stoneType) && arrangement !== 'accents-only';
  const accentCount = config.accentStones?.enabled ? config.accentStones.count : 0;
  const solitaire = center && (arrangement === 'center-only' || accentCount < 1);
  if (/ring/i.test(config.category) && solitaire) return 'Prong setting';
  if (center) return 'Bezel setting';
  if (accentCount > 0) return 'Flush-set accents';
  return 'Sculpted metal, no stone setting';
};

/** Style from the category, the band choice, and the stone arrangement. */
export const styleLabel = (config: Piece): string => {
  const arrangement = config.gemstoneArrangement ?? 'center-and-accents';
  const motif = (config.motif || '').toLowerCase();
  const figural = /face|portrait|eyes|creature|dragon|serpent|snake|skull|beast|mask/.test(motif)
    || config.accentStones?.placement === 'Eyes / Features';
  if (config.category === 'Chain Only') return `${config.chainStyle ?? 'Chain'}`;
  if (/bracelet|bangle/i.test(config.category)) return figural ? 'Figural bracelet' : 'Contoured bracelet';
  if (/pendant/i.test(config.category)) {
    if (figural) return 'Figural pendant';
    if (arrangement === 'center-only') return 'Solitaire pendant';
    if (arrangement === 'accents-only') return 'Accent pendant';
    return 'Center and accent pendant';
  }
  const band = config.ringStyle === 'heavy' ? 'Sculptural signet' : 'Delicate band';
  if (figural && config.ringStyle === 'heavy') return 'Sculptural figural ring';
  if (arrangement === 'accents-only') return `${band}, accent stones`;
  if (arrangement === 'center-and-accents' && (config.accentStones?.enabled ?? false) && config.accentStones?.count === 2) return `${band} trilogy`;
  if (arrangement === 'center-only' || !(config.accentStones?.enabled)) return `${band} solitaire`;
  return `${band}, center and accents`;
};
