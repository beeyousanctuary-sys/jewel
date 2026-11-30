import { accentStoneSizeOptions, isNoStone, resolveAccentVariety, type PricingInput } from '@/utils/pricing';
import { pluralizeStone } from '@/utils/stoneName';

export { pluralizeStone };

type Piece = PricingInput & { shape?: string; chainStyle?: string };

export type SettingSpec = {
  /** Shown in Design details. Matches the prompt. */
  summary: string;
  /** Strong instruction sent to the image model. */
  prompt: string;
  negative: string;
};

export const selectedAccents = (config: Piece): { count: number; variety: string; cut: string; sizeLabel: string; placement: string } | null => {
  const arrangement = config.gemstoneArrangement ?? 'center-and-accents';
  if (arrangement === 'center-only') return null;
  const accent = config.accentStones;
  if (!accent || accent.count < 1) return null;
  const variety = resolveAccentVariety(accent.variety, config.stoneType);
  if (isNoStone(variety)) return null;
  const sizeLabel = accentStoneSizeOptions.find((option) => option.key === accent.size)?.label ?? accent.size;
  return { count: accent.count, variety, cut: accent.cut ?? 'Round Brilliant', sizeLabel, placement: accent.placement ?? 'Custom Placement' };
};

/** Accents line for Design details. Center-only is "None". Other arrangements list the stones. */
export const accentDetail = (config: Piece): string => {
  const arrangement = config.gemstoneArrangement ?? 'center-and-accents';
  if (arrangement === 'center-only') return 'None';
  const accents = selectedAccents(config);
  if (!accents) return 'None selected';
  return `${accents.count} × ${accents.sizeLabel}, ${accents.cut}, ${pluralizeStone(accents.variety, accents.count)}, ${accents.placement}`;
};

const accentSetting = (placement: string): { label: string; prompt: string; negative: string } => {
  if (placement === 'Eyes / Features') {
    return {
      label: 'accents flush-set in the features',
      prompt: 'ACCENT SETTING: each accent stone is flush-set in a bezel inside the eye or feature, with the metal level with the stone. No claw prongs on any accent.',
      negative: 'prong-set accent stones, claw prongs on the eyes',
    };
  }
  if (placement === 'Pavé Band') {
    return {
      label: 'accents pavé-set on the band',
      prompt: 'ACCENT SETTING: the accent stones are pavé-set along the band as separate beads of metal. No claw prongs on the accents.',
      negative: 'claw prongs on the pavé accents',
    };
  }
  if (placement === 'Halo / Border') {
    return {
      label: 'accents bezel-set in a halo',
      prompt: 'ACCENT SETTING: each accent stone sits in its own small bezel in the halo or border. No claw prongs on the accents.',
      negative: 'claw prongs on the halo stones',
    };
  }
  return {
    label: 'accents bezel-set',
    prompt: 'ACCENT SETTING: each accent stone is held in its own polished bezel or flush setting. No claw prongs on the accents.',
    negative: 'claw prongs on the accent stones',
  };
};

/** One setting description for the summary and a stronger version for the image prompt. */
export const settingSpec = (config: Piece): SettingSpec => {
  const motif = (config.motif || '').toLowerCase();
  const explicitProng = /prong|claw/.test(motif);
  const explicitBezel = /bezel|flush/.test(motif);
  const arrangement = config.gemstoneArrangement ?? 'center-and-accents';
  const center = !isNoStone(config.stoneType) && arrangement !== 'accents-only';
  const accents = selectedAccents(config);
  const solitaire = center && !accents;
  const wantsProng = explicitProng || (/ring/i.test(config.category) && solitaire && !explicitBezel);

  let centerLabel = 'No center setting';
  let centerPrompt = 'CENTER SETTING: there is no center stone, no center bezel, and no claw prongs.';
  let centerNegative = '';
  if (center && wantsProng) {
    centerLabel = 'Prong setting';
    centerPrompt = 'CENTER SETTING: the center stone is held by four visible claw prongs. The girdle of the stone is exposed between the prongs. Do not enclose it in a bezel and do not flush-set it.';
    centerNegative = 'bezel on the center stone, flush-set center stone, closed metal rim around the center stone';
  } else if (center) {
    centerLabel = 'Bezel setting';
    centerPrompt = 'CENTER SETTING: the center stone is fully enclosed in a continuous polished bezel. A metal rim covers the girdle. There are no claw prongs and no open prong head.';
    centerNegative = 'claw prongs, prong head, exposed center girdle';
  }

  const accent = accents ? accentSetting(accents.placement) : null;
  const summary = [center ? centerLabel : null, accent?.label ?? null].filter(Boolean).join('; ');
  const prompt = [centerPrompt, accent?.prompt ?? 'ACCENT SETTING: there are no accent stones.'].join(' ');
  const negative = [centerNegative, accent?.negative ?? 'accent stones, side stones, pavé, halo'].filter(Boolean).join(', ');
  return { summary: summary || 'Sculpted metal, no stone setting', prompt, negative };
};

export const settingLabel = (config: Piece): string => settingSpec(config).summary;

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
  if (accentsActiveCount(config) === 2 && arrangement === 'center-and-accents') return `${band} trilogy`;
  if (!selectedAccents(config)) return `${band} solitaire`;
  return `${band}, center and accents`;
};

const accentsActiveCount = (config: Piece): number => selectedAccents(config)?.count ?? 0;
