import type { PricingInput } from '@/utils/pricing';
import { isNoStone, resolveAccentVariety } from '@/utils/pricing';

export type StrictPromptInput = PricingInput & { size: string; shape: string; finish?: string; referenceImageUrl?: string | null };

export type CompiledJewelryPrompt = { positive: string; negative: string; totalStoneCount: number };

const countLabel = (count: number): string => `${count} ${count === 1 ? 'stone' : 'stones'}`;

export const compileStrictJewelryPrompt = (selection: StrictPromptInput): CompiledJewelryPrompt => {
  const centerPresent = !isNoStone(selection.stoneType) && selection.gemstoneArrangement !== 'accents-only';
  const accentCount = selection.gemstoneArrangement === 'center-only' ? 0 : selection.accentStones?.enabled ? Math.max(0, selection.accentStones.count) : 0;
  const totalStoneCount = (centerPresent ? 1 : 0) + accentCount;
  const accentType = resolveAccentVariety(selection.accentStones?.variety ?? 'accent gemstone', selection.stoneType);
  const sideStoneRule = totalStoneCount === 1 && centerPresent
    ? 'STRICTLY ONE single center gemstone ONLY mounted on a completely smooth, plain, unadorned polished metal band. ZERO side stones, ZERO pavé diamonds, ZERO halo, ZERO melee accent stones.'
    : `Include exactly ${countLabel(totalStoneCount)} in total: ${centerPresent ? `one ${selection.carat} ${selection.shape} ${selection.stoneType} center stone` : 'no center stone'}${accentCount > 0 ? ` and exactly ${accentCount} ${accentType} accent stones` : ''}. Do not add extra halos, side stones, or unrequested stones.`;
  const referenceRule = selection.referenceImageUrl
    ? 'Use the reference image ONLY for silhouette inspiration and aesthetic mood. Enforce the selected metal, setting, stone type, cut, and exact count instead of copying any reference materials.'
    : '';
  const positive = `Studio macro product photography of a bespoke ${selection.category}, crafted in solid ${selection.metal.label}. ${selection.size} proportions, ${selection.shape} architecture, ${selection.finish ?? 'high-polish'} finish. ${sideStoneRule} ${referenceRule} Three-quarter hero angle on dark matte charcoal slate (#0B0F17), soft warm atelier lighting, razor-sharp metal and facet detail, realistic wearable scale, no text, no watermark, no hands.`.replace(/\s+/g, ' ').trim();
  const negative = `wrong stone count, extra gemstones, phantom stones, missing gemstones, pavé, halo, side stones, duplicated center stone, mixed gemstone types, unrequested metal color, distorted prongs, melted metal, disconnected geometry, floating parts, text, watermark, hands, fingers, mannequin, cartoon, illustration${totalStoneCount === 1 && centerPresent ? ', any accent stone, any halo, any melee, any stones on the band' : ''}`;
  return { positive, negative, totalStoneCount };
};
