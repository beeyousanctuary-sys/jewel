import type { PricingInput } from '@/utils/pricing';
import { isNoStone } from '@/utils/pricing';
import { selectedAccents, settingSpec } from '@/utils/pieceCopy';
import { accentDiameterMm, bandWidthMm, parseCarat, pendantFaceMm, stoneFaceMm, timesReference } from '@/utils/stoneScale';

export type StrictPromptInput = PricingInput & {
  size: string;
  shape: string;
  finish?: string;
  referenceImageUrl?: string | null;
  referenceSubject?: string | null;
};

export type CompiledJewelryPrompt = { positive: string; negative: string; totalStoneCount: number };

export const compileStrictJewelryPrompt = (selection: StrictPromptInput): CompiledJewelryPrompt => {
  const arrangement = selection.gemstoneArrangement ?? 'center-and-accents';
  const centerPresent = !isNoStone(selection.stoneType) && arrangement !== 'accents-only';
  const accents = selectedAccents(selection);
  const accentCount = accents?.count ?? 0;
  const totalStoneCount = (centerPresent ? 1 : 0) + accentCount;
  const setting = settingSpec(selection);
  const bandMm = bandWidthMm(selection.ringStyle);
  const isRing = selection.category !== 'Chain Only' && selection.category !== 'Pendant / Medallion' && selection.category !== 'Bracelet / Bangle';
  const pendantMm = selection.category === 'Pendant / Medallion' ? pendantFaceMm(selection.size) : null;
  const centerFace = centerPresent ? stoneFaceMm(selection.shape, parseCarat(selection.carat)) : null;
  const accentMm = accentDiameterMm(selection.accentStones?.size);

  const scale = selection.category === 'Chain Only'
    ? `${selection.chainLength ?? selection.size} ${selection.chainStyle ?? 'cable'} chain`
    : selection.category === 'Pendant / Medallion'
      ? `${selection.size} pendant${pendantMm ? `, ${pendantMm.toFixed(1)} mm across` : ''}${selection.includeMatchingChain ? `, shown with its matching ${selection.metal.label} chain` : ', no chain in the frame'}`
      : selection.category === 'Bracelet / Bangle'
        ? `bracelet sized for a ${selection.size} wrist`
        : `ring in US size ${selection.size}, ${selection.ringStyle === 'heavy' ? `heavy sculptural signet with a ${selection.backConstruction ?? 'hollow'} back and a ${bandMm.toFixed(1)} mm shank` : `delicate band ${bandMm.toFixed(1)} mm wide`}`;

  const centerRatio = centerFace && isRing
    ? ` The face is about ${timesReference(centerFace.lengthMm, bandMm)} times the band width.`
    : centerFace && pendantMm
      ? ` The face is about ${timesReference(centerFace.lengthMm, pendantMm)} times the ${pendantMm.toFixed(1)} mm pendant.`
      : '';
  const centerLine = centerPresent && centerFace
    ? `Center stone: exactly one ${selection.carat} ${selection.shape} ${selection.stoneType}, ${centerFace.label} across.${centerRatio} Do not exaggerate the stone size.`
    : 'Center stone: none. Do not add a solitaire, focal gem, or center setting.';
  const accentRatio = isRing ? `, about ${timesReference(accentMm, bandMm)} times the band width` : '';
  const accentBesideCenter = centerPresent ? ', clearly smaller than the center stone' : '';
  const accentLine = accents
    ? `Accent stones: exactly ${accents.count} ${accents.sizeLabel} ${accents.cut} ${accents.variety}, each ${accentMm.toFixed(1)} mm${accentRatio}${accentBesideCenter}, placed at ${accents.placement}.`
    : 'Accent stones: none. No side stones, pavé, halo, or melee.';
  const notes = selection.motif?.trim()
    ? `Client description, the authority for subject, motif, engraving, and where stones sit: "${selection.motif.trim()}". Depict that description. If the description mentions a different metal, category, stone type, stone count, or setting, ignore that conflict and use the specification above.`
    : 'The client did not describe a motif. Make a quiet modern piece using only the metal and stones specified. Do not invent animals, skulls, symbols, or lettering.';
  const reference = selection.referenceImageUrl
    ? `A reference photo is attached. Borrow only the subject's silhouette${selection.referenceSubject ? ` (${selection.referenceSubject})` : ''}. Do not copy the reference photo's metal color, gemstone colors, gemstone cuts, or gemstone count.`
    : 'There is no reference photo. Do not add a character or creature unless the client description names one.';

  const positive = [
    `Photograph one finished, wearable ${selection.category} and nothing else.`,
    `Metal: solid ${selection.metal.label}. The metal color must read as that alloy.`,
    `Scale and construction: ${scale}.`,
    `Setting, follow exactly and do not substitute another setting: ${setting.prompt}`,
    centerLine,
    accentLine,
    `Count check: exactly ${totalStoneCount} visible gemstone${totalStoneCount === 1 ? '' : 's'} in the whole frame.`,
    notes,
    reference,
    `${selection.finish ?? 'High-polish'} finish unless the description asks for another texture. Three-quarter macro, slightly elevated, the same pose every time. The piece fills about 70% of a 4:3 frame with a consistent dark charcoal margin. Do not crop tighter for a smaller stone. The band is the scale reference. No hands, no text, no logo.`,
  ].join(' ');

  const negative = [
    'wrong category',
    `metal other than ${selection.metal.label}`,
    'wrong gemstone type',
    'wrong gemstone count',
    'extra jewelry',
    'oversized center stone',
    'magnified gem',
    'tighter crop on a smaller stone',
    'stone larger than stated millimetres',
    'cartoon proportions',
    setting.negative,
    selection.motif?.trim() ? '' : 'animal, creature, skull, face',
    'text, watermark, logo, hands, fingers, mannequin, collage',
  ].filter(Boolean).join(', ');

  return { positive, negative, totalStoneCount };
};
