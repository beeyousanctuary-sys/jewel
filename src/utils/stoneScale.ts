import { accentStoneSizeOptions } from '@/utils/pricing';

/** Face size of one carat, in millimetres. Length is the longer direction. */
const oneCaratMm: Record<string, { length: number; width: number }> = {
  Round: { length: 6.5, width: 6.5 },
  'Round Brilliant': { length: 6.5, width: 6.5 },
  Oval: { length: 7.7, width: 5.5 },
  Emerald: { length: 7.0, width: 5.0 },
  'Emerald Cut': { length: 7.0, width: 5.0 },
  'Baguette / Emerald Cut': { length: 7.0, width: 5.0 },
  Pear: { length: 8.5, width: 5.5 },
  Cushion: { length: 6.0, width: 6.0 },
  Marquise: { length: 10.0, width: 5.0 },
  'Marquise / Teardrop': { length: 10.0, width: 5.0 },
  Princess: { length: 5.5, width: 5.5 },
};

const round1 = (value: number): number => Math.round(value * 10) / 10;

export const parseCarat = (carat: string | number): number => {
  const parsed = typeof carat === 'number' ? carat : Number.parseFloat(carat);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
};

export type StoneFace = { lengthMm: number; widthMm: number; label: string };

/** Scale a one-carat face by the cube root of the carat weight. */
export const stoneFaceMm = (shape: string, carat: string | number): StoneFace => {
  const spec = oneCaratMm[shape] ?? oneCaratMm.Round;
  const scale = Math.cbrt(parseCarat(carat));
  const lengthMm = round1(spec.length * scale);
  const widthMm = round1(spec.width * scale);
  const label = lengthMm === widthMm
    ? `${lengthMm.toFixed(1)} mm`
    : `${lengthMm.toFixed(1)} × ${widthMm.toFixed(1)} mm`;
  return { lengthMm, widthMm, label };
};

/** Delicate band 1.8 mm. Heavy shank 4.0 mm. */
export const bandWidthMm = (ringStyle?: string): number => (ringStyle === 'heavy' ? 4.0 : 1.8);

export const timesReference = (stoneMm: number, referenceMm: number): string => (stoneMm / referenceMm).toFixed(1);

/** Accent seat from the studio size labels: 1.5 / 2.4 / 3.2 mm. */
export const accentDiameterMm = (sizeKey: string | undefined): number => {
  const label = accentStoneSizeOptions.find((option) => option.key === sizeKey)?.label ?? '';
  const stated = label.match(/([\d.]+)\s*mm/i);
  if (stated) return Number(stated[1]);
  if (sizeKey === 'small') return 1.5;
  if (sizeKey === 'large') return 3.2;
  return 2.4;
};

/** Pendant face in millimetres when the size names cm, mm, or inches. */
export const pendantFaceMm = (size: string | undefined): number | null => {
  if (!size) return null;
  const cm = size.match(/([\d.]+)\s*cm/i);
  if (cm) return round1(Number(cm[1]) * 10);
  const mm = size.match(/([\d.]+)\s*mm/i);
  if (mm) return round1(Number(mm[1]));
  const inches = size.match(/([\d.]+)\s*(?:inches|inch|in|")/i);
  if (inches) return round1(Number(inches[1]) * 25.4);
  return null;
};
