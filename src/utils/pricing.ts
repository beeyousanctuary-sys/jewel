import type { AccentStoneConfig } from '@/store/commissionStore';

export type { AccentStoneConfig, AccentStoneSize } from '@/store/commissionStore';

export type MetalOption = {
  label: string;
  family: 'Silver' | 'Gold' | 'Platinum';
  rate: number;
  densityFactor: number;
  metalMarkup: number;
  benchRate: number;
  benchHours: number;
  cadFee: number;
};

/**
 * Per-metal retail and bench baselines for a Vancouver Island bespoke piece.
 * Markup is on melt plus the family casting allowance. CAD and bench hours rise
 * with the alloy: silver is the light bench, 14k is the studio default, and
 * platinum carries a longer bench because it is slower to work.
 */
export const atelierMetals: MetalOption[] = [
  { label: '925 Sterling Silver', family: 'Silver', rate: 1.97, densityFactor: 1, metalMarkup: 1.8, benchRate: 85, benchHours: 3, cadFee: 170 },
  { label: '10k Yellow Gold', family: 'Gold', rate: 166.85, densityFactor: 1.15, metalMarkup: 1.7, benchRate: 100, benchHours: 3, cadFee: 180 },
  { label: '10k White Gold', family: 'Gold', rate: 166.85, densityFactor: 1.15, metalMarkup: 1.7, benchRate: 100, benchHours: 3, cadFee: 180 },
  { label: '14k Yellow Gold', family: 'Gold', rate: 166.85, densityFactor: 1.3, metalMarkup: 1.46, benchRate: 120, benchHours: 3.5, cadFee: 200 },
  { label: '14k White Gold', family: 'Gold', rate: 166.85, densityFactor: 1.3, metalMarkup: 1.46, benchRate: 120, benchHours: 3.5, cadFee: 200 },
  { label: '14k Rose Gold', family: 'Gold', rate: 166.85, densityFactor: 1.3, metalMarkup: 1.46, benchRate: 120, benchHours: 3.5, cadFee: 200 },
  { label: '18k Yellow Gold', family: 'Gold', rate: 166.85, densityFactor: 1.55, metalMarkup: 2.1, benchRate: 150, benchHours: 4, cadFee: 260 },
  // TODO(owner): platinum melt is still below 18k gold at a heavy solid weight; the longer bench is what keeps the same design above 18k. Verify with a jeweler quote before relying on it.
  { label: '950 Platinum', family: 'Platinum', rate: 60, densityFactor: 2.14, metalMarkup: 2.15, benchRate: 220, benchHours: 7, cadFee: 560 },
];

export type BackConstruction = 'hollow' | 'solid';

export type RingStyle = 'delicate' | 'heavy';
export type PricingInput = {
  category: string;
  metal: MetalOption;
  stoneType: string;
  carat: string;
  budget: string;
  motif: string;
  size?: string;
  chainLength?: string;
  chainStyle?: string;
  accentStones?: AccentStoneConfig;
  backConstruction?: BackConstruction;
  gemstoneArrangement?: 'center-only' | 'accents-only' | 'center-and-accents';
  ringStyle?: RingStyle;
  includeMatchingChain?: boolean;
};

export type SculpturalTier = {
  level: 0 | 1 | 2 | 3;
  label: string;
  fee: number;
};

export type ParsedTextFeatures = {
  sculpturalRelief: boolean;
  accentStones: boolean;
  detectedFeatures: string[];
  sculpturalCost: number;
  accentStoneCost: number;
  parsedTextCost: number;
  sculpturalTier: SculpturalTier;
};

export type NoteSpecifiedAccent = { count: number; stoneType: string; perStoneCost: number; settingFeePerStone: number; label: string } | null;

export type Estimate = {
  weight: number;
  metalCost: number;
  metalRetail: number;
  stoneCost: number;
  stoneRetail: number;
  settingFee: number;
  cadFee: number;
  benchLabor: number;
  sculpturalFee: number;
  sculpturalLabel: string;
  accentStoneFee: number;
  noteSpecifiedAccent: NoteSpecifiedAccent;
  noteSpecifiedAccentFee: number;
  /** Pre-tax atelier subtotal in CAD. */
  total: number;
  /** GST at 5% of `total`, rounded to the nearest dollar. */
  gst: number;
  /** BC PST at 7% of `total`, rounded to the nearest dollar. Jewellery is taxable goods. */
  pst: number;
  /** What the client pays: subtotal + GST + PST. */
  totalWithTax: number;
  minEstimate: number;
  maxEstimate: number;
  budgetLimit: number;
  isOverBudget: boolean;
  isClamped: boolean;
  hasSculpturalComplexity: boolean;
  hasStone: boolean;
  hasAccentStones: boolean;
  parsedTextFeatures: ParsedTextFeatures;
  chainWeight: number;
  chainAssemblyFee: number;
  /** Portion of `metalRetail` that is the added chain. The total already includes it. */
  chainRetail: number;
  repeatingBracelet: RepeatingBraceletAdjustment;
};

/**
 * Pure-metal spot bids in CAD per gram on 30 Nov 2026.
 * Kitco Canada (kitco.com/price/canada), about 19:11 UTC: gold C$5,189.59/oz,
 * silver C$61.41/oz, platinum C$1,866.07/oz, with USD/CAD at 1.4278.
 * Converted with a 31.1035 g troy ounce. This is the bid, not a foundry invoice,
 * and it will drift. Stone prices below are this studio's CAD retail schedule,
 * not a live diamond market feed.
 */
export const METAL_SPOT_CAD_PER_GRAM = { gold: 166.85, silver: 1.97, platinum: 60.0 } as const;
export const METAL_SPOT_AS_OF = '2026-11-30';
/** Troy ounce used to turn the weekly CAD-per-ounce print into the gram spot the engine already uses. */
export const TROY_OUNCE_GRAMS = 31.1035;
/**
 * Baseline CAD per troy ounce captured with the 30 Nov 2026 tuning.
 * A later print scales only the melt: gram spot × (latest ounce / this ounce).
 * At these baselines the blueprint samples stay on $2,478 and $480.
 */
export const BASELINE_SPOT_CAD_PER_OZ = {
  XAU: METAL_SPOT_CAD_PER_GRAM.gold * TROY_OUNCE_GRAMS,
  XAG: METAL_SPOT_CAD_PER_GRAM.silver * TROY_OUNCE_GRAMS,
  XPT: METAL_SPOT_CAD_PER_GRAM.platinum * TROY_OUNCE_GRAMS,
} as const;
export type MetalSpotCode = keyof typeof BASELINE_SPOT_CAD_PER_OZ;
export type MetalSpotMap = Partial<Record<MetalSpotCode, number>>;

const familySpotCode = (family: MetalOption['family']): { code: MetalSpotCode; name: 'gold' | 'silver' | 'platinum' } => {
  if (family === 'Platinum') return { code: 'XPT', name: 'platinum' };
  if (family === 'Silver') return { code: 'XAG', name: 'silver' };
  return { code: 'XAU', name: 'gold' };
};

/** Melt in CAD per gram. Missing or unusable prints fall back to the tuning baseline. */
export const gramSpotFor = (family: MetalOption['family'], spots?: MetalSpotMap | null): number => {
  const { code, name } = familySpotCode(family);
  const baselineGram = METAL_SPOT_CAD_PER_GRAM[name];
  const latest = spots?.[code];
  if (latest == null || !Number.isFinite(latest) || latest <= 0) return baselineGram;
  return baselineGram * (latest / BASELINE_SPOT_CAD_PER_OZ[code]);
};
export const BC_GST_RATE = 0.05;
export const BC_PST_RATE = 0.07;

export type QuoteSettlement = {
  quote: number;
  gst: number;
  pst: number;
  totalWithTax: number;
  depositPreTax: number;
  depositGst: number;
  depositPst: number;
  dueNow: number;
  balanceDue: number;
};

/**
 * GST and PST on a pre-tax estimate, used only to build the private budget range.
 * The client deposit is not a percentage of this number. It comes from computeBooking.
 */
export const quoteSettlement = (preTaxQuote: number): QuoteSettlement => {
  const quote = Math.max(0, Math.round(preTaxQuote));
  const gst = Math.round(quote * BC_GST_RATE);
  const pst = Math.round(quote * BC_PST_RATE);
  const totalWithTax = quote + gst + pst;
  return { quote, gst, pst, totalWithTax, depositPreTax: 0, depositGst: 0, depositPst: 0, dueNow: 0, balanceDue: totalWithTax };
};

/** One indicative range for the studio tier, the ledger, and the concept results. */
export const indicativeTotals = (estimate: Pick<Estimate, 'total' | 'totalWithTax' | 'maxEstimate'>) => {
  const low = estimate.totalWithTax;
  const high = quoteSettlement(estimate.maxEstimate).totalWithTax;
  return { low, high, deposit: 0 };
};

const stoneConfig: Record<string, { oneCaratCad: number; category: 'semi-precious' | 'lab' | 'natural' | 'precious-color' | 'none' }> = {
  'None (Solid Metalwork / No Gemstones)': { oneCaratCad: 0, category: 'none' },
  'None (Pure Sculptural Metalwork)': { oneCaratCad: 0, category: 'none' },
  'Black Onyx': { oneCaratCad: 180, category: 'semi-precious' },
  Moissanite: { oneCaratCad: 350, category: 'lab' },
  'Lab-Grown Diamond': { oneCaratCad: 1150, category: 'lab' },
  'Natural Mined Diamond': { oneCaratCad: 5800, category: 'natural' },
  'Royal Ceylon Sapphire': { oneCaratCad: 1200, category: 'precious-color' },
  'Colombian Emerald': { oneCaratCad: 1200, category: 'precious-color' },
  'Pigeon Blood Ruby': { oneCaratCad: 1200, category: 'precious-color' },
};

/** Photo studies no longer change the price. Kept so older callers can still index a study. */
export const studyMultipliers = [1, 1, 1];

export const accentStoneVarietyOptions = [
  'Match Center Gemstone', 'Pigeon Blood Ruby', 'Natural Mined Diamond', 'Lab-Grown Diamond',
  'Royal Ceylon Sapphire', 'Colombian Emerald', 'Black Onyx', 'Moissanite',
];

export const accentStoneCutOptions: string[] = [
  'Round Brilliant', 'Marquise / Teardrop', 'Pear', 'Baguette / Emerald Cut', 'Princess',
];

const fancyCutSettingPremium: number = 10;

const isFancyAccentCut = (cut: string | undefined): boolean => {
  if (!cut) return false;
  return cut !== 'Round Brilliant';
};

export const accentStoneSizeOptions: Array<{ key: 'small' | 'medium' | 'large'; label: string; settingLabor: number }> = [
  { key: 'small', label: 'Small (~0.02ct / 1.5mm)', settingLabor: 25 },
  { key: 'medium', label: 'Medium (~0.05ct / 2.4mm)', settingLabor: 30 },
  { key: 'large', label: 'Large (~0.12ct / 3.2mm)', settingLabor: 35 },
];

const accentStoneCostTable: Record<string, { small: number; medium: number; large: number }> = {
  'Natural Mined Diamond': { small: 50, medium: 95, large: 180 },
  'Lab-Grown Diamond': { small: 20, medium: 40, large: 75 },
  'Moissanite': { small: 20, medium: 40, large: 75 },
  'Pigeon Blood Ruby': { small: 35, medium: 65, large: 110 },
  'Colombian Emerald': { small: 35, medium: 65, large: 110 },
  'Royal Ceylon Sapphire': { small: 30, medium: 55, large: 90 },
  'Black Onyx': { small: 15, medium: 25, large: 45 },
  'default': { small: 25, medium: 45, large: 80 },
};

export const resolveAccentVariety = (variety: string, centerStoneType: string): string => {
  if (variety === 'Match Center Gemstone') return centerStoneType;
  return variety;
};

export const computeAccentStoneFee = (accent: AccentStoneConfig, centerStoneType: string): number => {
  if (!accent.enabled || accent.count < 1) return 0;
  const resolved = resolveAccentVariety(accent.variety, centerStoneType);
  if (isNoStone(resolved)) return 0;
  const costRow = accentStoneCostTable[resolved] ?? accentStoneCostTable['default'];
  const sizeCfg = accentStoneSizeOptions.find((s) => s.key === accent.size) ?? accentStoneSizeOptions[1];
  const settingLabor = sizeCfg.settingLabor + (isFancyAccentCut(accent.cut) ? fancyCutSettingPremium : 0);
  const perStone = costRow[accent.size] + settingLabor;
  return perStone * accent.count;
};

export type StudyEstimate = { studyIndex: number; estimate: Estimate };

/** Below this pre-tax floor the studio asks the client to adjust the brief instead of sending it. */
export const MIN_PROJECT_FLOOR_CENTS = 45000;

export const belowProjectFloor = (preTaxDollars: number): boolean => Math.round(preTaxDollars * 100) < MIN_PROJECT_FLOOR_CENTS;

const budgetLimits: Record<string, number> = {
  'Under $2,500 CAD': 2499,
  '$2,500–$5,499 CAD': 5499,
  '$5,500–$11,999 CAD': 11999,
  '$12,000+ CAD': 100000,
};

const budgetMinLimits: Record<string, number> = {
  'Under $2,500 CAD': 0,
  '$2,500–$5,499 CAD': 2500,
  '$5,500–$11,999 CAD': 5500,
  '$12,000+ CAD': 12000,
};

const budgetOrder: string[] = [
  'Under $2,500 CAD',
  '$2,500–$5,499 CAD',
  '$5,500–$11,999 CAD',
  '$12,000+ CAD',
];

export type LockedTier = { key: string; name: string };

/** Live tier from the pricing-engine floor. Bands are dollars, not the old $1,800–$2,800 list. */
export const autoLockedTier = (floor: number): LockedTier => {
  if (floor < 2500) return { key: budgetOrder[0], name: 'Essential Bespoke' };
  if (floor < 5500) return { key: budgetOrder[1], name: 'Signature Atelier' };
  if (floor < 12000) return { key: budgetOrder[2], name: 'Heirloom Reserve' };
  return { key: budgetOrder[3], name: 'High Jewelry' };
};

export const tierForFloor = (floor: number): string => autoLockedTier(floor).key;

export const autoBumpBudgetTier = (floor: number): string => tierForFloor(floor);

export const getBudgetLimit = (tier: string): number => budgetLimits[tier] ?? 2500;
export const getBudgetMin = (tier: string): number => budgetMinLimits[tier] ?? 0;

export const tierNames: Record<string, string> = {
  'Under $2,500 CAD': 'Essential Bespoke',
  '$2,500–$5,499 CAD': 'Signature Atelier',
  '$5,500–$11,999 CAD': 'Heirloom Reserve',
  '$12,000+ CAD': 'High Jewelry',
};

export const generateTierNote = (minEstimate: number, maxEstimate: number, selectedTier: string): string => {
  const minTier = getBudgetMin(selectedTier);
  const maxTier = getBudgetLimit(selectedTier);
  if (minEstimate < minTier) {
    return `Atelier Note: Indicative estimate range of ${formatCad(minEstimate)} – ${formatCad(maxEstimate)} CAD sits below your selected ${selectedTier} tier, comfortably accommodating this custom piece with ample room for heavier alloy or upgraded gems.`;
  }
  if (minEstimate > maxTier) {
    return `Atelier Note: Base estimate range exceeds selected budget tier. Consider modifying alloy purity or stone scale.`;
  }
  const floor = formatCad(minEstimate);
  return `Atelier Note: Design estimate (${floor} CAD) aligns directly within your tier (${selectedTier}), fully covering metal casting, CAD wax setup, and master stone setting.`;
};

export const isNoStone = (stoneType: string): boolean => {
  const config = stoneConfig[stoneType];
  return !config || config.category === 'none';
};

const tier1Keywords = /gallery rails|flush bezel|minimalist|tapered band|split shank|satin finish|hidden halo/i;
const tier2Keywords = /bark texture|woodland|filigree|art deco geometric|crest|single emblem|organic branches/i;
const tier3Keywords = /continuous engraving|paw prints|faces|portraits|skulls|dragon scales|multi[- ]headed|ouroboros|full[- ]shank pattern|micro[- ]relief carving/i;

const complexityKeywords = /snake|serpent|dragon|skull|carved|engraved|scales|sculptural|ouroboros|relief|filigree|bark|woodland|crest|gallery|bezel|minimalist|tapered|split shank|satin|halo|organic|branches|paw|portrait|face/i;

const sculpturalReliefKeywords: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /chunky/i, label: 'Chunky relief' },
  { pattern: /face|portrait/i, label: 'Portrait carving' },
  { pattern: /skull/i, label: 'Skull motif' },
  { pattern: /dragon/i, label: 'Dragon anatomy' },
  { pattern: /three[- ]headed/i, label: 'Three-headed form' },
  { pattern: /hydra/i, label: 'Hydra form' },
  { pattern: /serpent|snake/i, label: 'Serpent anatomy' },
  { pattern: /wings/i, label: 'Winged relief' },
  { pattern: /carved|relief|sculptural|engraved/i, label: 'Sculptural relief' },
  { pattern: /scales/i, label: 'Scale texture' },
  { pattern: /filigree/i, label: 'Filigree detail' },
  { pattern: /bark|woodland|organic/i, label: 'Organic texturing' },
  { pattern: /gallery rails|split shank|tapered/i, label: 'Structural geometry' },
  { pattern: /paw prints|continuous engraving/i, label: 'Continuous engraving' },
  { pattern: /micro[- ]relief/i, label: 'Micro-relief carving' },
];

const accentStoneKeywords: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /ruby\s*(eye|eyes|accent)/i, label: 'Ruby eyes' },
  { pattern: /ruby/i, label: 'Ruby accents' },
  { pattern: /diamond\s*(accent|accents|pav[eé])/i, label: 'Diamond accents' },
  { pattern: /emerald\s*(tooth|teeth|eye|eyes|accent)/i, label: 'Emerald teeth' },
  { pattern: /emerald\s*accent/i, label: 'Emerald accents' },
  { pattern: /sapphire\s*(eye|eyes|accent)/i, label: 'Sapphire eyes' },
  { pattern: /halo/i, label: 'Halo setting' },
  { pattern: /multi[- ]?stone/i, label: 'Multi-stone layout' },
  { pattern: /flush[- ]set/i, label: 'Flush-set accents' },
  { pattern: /micro[- ]?prong/i, label: 'Micro-prong accents' },
];

const numberWords: Record<string, number> = {
  'single': 1, 'one': 1, 'double': 2, 'two': 2, 'triple': 3, 'three': 3,
  'four': 4, 'five': 5, 'six': 6, 'seven': 7, 'eight': 8, 'nine': 9, 'ten': 10,
  'eleven': 11, 'twelve': 12,
};

const accentStoneConfig: Record<string, { perStoneCost: number; settingFeePerStone: number }> = {
  'ruby': { perStoneCost: 45, settingFeePerStone: 25 },
  'diamond': { perStoneCost: 60, settingFeePerStone: 30 },
  'sapphire': { perStoneCost: 35, settingFeePerStone: 25 },
  'emerald': { perStoneCost: 40, settingFeePerStone: 25 },
  'default': { perStoneCost: 30, settingFeePerStone: 20 },
};

export const detectRepeatingBracelet = (motif: string): boolean => {
  if (!motif || motif.trim().length < 3) return false;
  return /\brepeating\b|all the way around|\btennis\b|\beach link\b|\bevery link\b|\barticulating\b|eye\s*(?:ball|link|links|motif|pupil)|loop\s*\/\s*link|pupil\s*(?:is|are)?\s*the\s*gem|gem(?:s)?\s*(?:is|are)?\s*the\s*pupil/i.test(motif);
};

export const braceletLinkCountForWrist = (wristLength: string): number => {
  const inches = Number.parseFloat(wristLength) || 7.0;
  if (inches <= 6.75) return 9;
  if (inches <= 7.25) return 10;
  if (inches <= 7.75) return 11;
  return 12;
};

export type RepeatingBraceletAdjustment = {
  active: boolean;
  linkCount: number;
  perStoneCost: number;
  stoneLabel: string;
  stoneCost: number;
  benchHours: number;
  note: string;
  limited: boolean;
};

const repeatingStoneUnitCost = 95;

export const resolveRepeatingBracelet = (input: PricingInput): RepeatingBraceletAdjustment => {
  const isBracelet = /bracelet|cuff/i.test(input.category);
  const repeating = detectRepeatingBracelet(input.motif);
  if (!isBracelet || !repeating) {
    return { active: false, linkCount: 0, perStoneCost: 0, stoneLabel: '', stoneCost: 0, benchHours: 0, note: '', limited: false };
  }
  const wristInches = Number.parseFloat(input.size ?? '7.0"') || 7.0;
  const explicitAccentCount = input.accentStones?.enabled && input.accentStones.count > 0 ? input.accentStones.count : 0;
  const limited = explicitAccentCount > 0;
  const linkCount = limited ? explicitAccentCount : braceletLinkCountForWrist(input.size ?? '7.0"');
  const stoneCost = linkCount * repeatingStoneUnitCost;
  const benchHours = Math.max(2, Math.round(linkCount * 0.4));
  const resolvedVariety = input.accentStones?.enabled ? resolveAccentVariety(input.accentStones.variety, input.stoneType) : 'Pigeon Blood Ruby';
  const stoneLabel = `Medium ${isNoStone(resolvedVariety) ? 'Pigeon Blood Ruby' : resolvedVariety}`;
  const note = limited
    ? `Atelier Engineering Note: Your selected ${linkCount} gemstone${linkCount > 1 ? 's' : ''} cap is honored — the front focal section of the bracelet features exactly ${linkCount} articulating eye link${linkCount > 1 ? 's' : ''}, each set with a single ${stoneLabel}. The rear underside transitions into plain solid curb links with zero gemstones. Cost reflects exactly ${linkCount} set stones.`
    : `Atelier Engineering Note: Based on your selected ${wristInches.toFixed(1)}" wrist circumference and repeating motif, this bracelet has been configured with ${linkCount} articulating eye links and ${linkCount} handset ${stoneLabel}s, fully reflected in your updated estimate.`;
  return { active: true, linkCount, perStoneCost: repeatingStoneUnitCost, stoneLabel, stoneCost, benchHours, note, limited };
};

export const detectAccentStoneCount = (text: string): { count: number; stoneType: string } | null => {
  if (!text || text.trim().length < 3) return null;
  const lower = text.toLowerCase();

  let count: number | null = null;

  const patterns = [
    /(?:small(?:er)?|tiny|accent|secondary|pav[eé]?|micro|side|flush|bead)\s*(?:ruby|rubeis|rubys|ruby's|diamond|diamonds|emerald|emeralds|sapphire|sapphires|stone|stones|gem|gems)\s*[-:]?\s*(\d+)/i,
    /(\d+)\s*(?:small(?:er)?|tiny|accent|secondary|pav[eé]?|micro|side|flush|bead)\s*(?:ruby|rubeis|rubys|ruby's|diamond|diamonds|emerald|emeralds|sapphire|sapphires|stone|stones|gem|gems)/i,
    /(\d+)\s*(?:round|bead|flush|micro)\s*(?:accent|secondary)\s*(?:stone|gem|ruby|diamond|sapphire|emerald)s?/i,
    /(\d+)\s*(?:accent|secondary)\s*(?:stone|gem|ruby|diamond|sapphire|emerald)s?/i,
    /(\d+)\s*(?:ruby|rubeis|rubys|ruby's|diamond|diamonds|emerald|emeralds|sapphire|sapphires|stone|stones|gem|gems)\s*(?:total|in all|altogether|on (?:the )?(?:jewelry|piece|ring|pendant|band))/i,
    /(\d+)\s*(?:ruby|rubeis|rubys|ruby's|diamond|diamonds|emerald|emeralds|sapphire|sapphires)\s*(?:total|in all|altogether)/i,
  ];
  for (const p of patterns) {
    const m = lower.match(p);
    if (m) { count = Number.parseInt(m[1], 10); break; }
  }

  if (count === null) {
    const wordPattern = new RegExp(`\\b(${Object.keys(numberWords).join('|')})\\b\\s*(?:small(?:er)?|tiny|accent|secondary|pav[eé]?|micro|side|flush|bead)\\s*(?:ruby|rubeis|rubys|ruby's|diamond|diamonds|emerald|emeralds|sapphire|sapphires|stone|stones|gem|gems)`, 'i');
    const wordMatch = lower.match(wordPattern);
    if (wordMatch) count = numberWords[wordMatch[1]] ?? null;
  }

  if (count === null || count < 1) return null;

  let stoneType = 'default';
  if (/ruby|rubeis|rubys/i.test(lower)) stoneType = 'ruby';
  else if (/diamond/i.test(lower)) stoneType = 'diamond';
  else if (/emerald/i.test(lower)) stoneType = 'emerald';
  else if (/sapphire/i.test(lower)) stoneType = 'sapphire';

  return { count, stoneType };
};

const noteSpecifiedStoneLabels: Record<string, string> = {
  'ruby': 'Natural Ruby',
  'diamond': 'Natural Diamond',
  'sapphire': 'Natural Sapphire',
  'emerald': 'Natural Emerald',
  'default': 'Accent Gemstone',
};

const noteSpecifiedStoneCosts: Record<string, { perStoneCost: number; settingFeePerStone: number }> = {
  'ruby': { perStoneCost: 55, settingFeePerStone: 25 },
  'diamond': { perStoneCost: 80, settingFeePerStone: 30 },
  'sapphire': { perStoneCost: 45, settingFeePerStone: 25 },
  'emerald': { perStoneCost: 50, settingFeePerStone: 25 },
  'default': { perStoneCost: 35, settingFeePerStone: 20 },
};

export const detectNoteSpecifiedAccent = (text: string): NoteSpecifiedAccent => {
  const detected = detectAccentStoneCount(text);
  if (!detected) return null;
  const cfg = noteSpecifiedStoneCosts[detected.stoneType] ?? noteSpecifiedStoneCosts['default'];
  const label = noteSpecifiedStoneLabels[detected.stoneType] ?? noteSpecifiedStoneLabels['default'];
  return {
    count: detected.count,
    stoneType: detected.stoneType,
    perStoneCost: cfg.perStoneCost,
    settingFeePerStone: cfg.settingFeePerStone,
    label,
  };
};

const singleStoneTerms = /\b(solitaire|bezel[- ]set (center|centre)|flush[- ]set (center|centre)|single (stone|gem|diamond))\b/i;

const tier0: SculpturalTier = { level: 0, label: '', fee: 0 };

const detectSculpturalTier = (text: string): SculpturalTier => {
  if (!text || text.trim().length < 3) return tier0;
  if (tier3Keywords.test(text)) return { level: 3, label: 'Master 360° Continuous Engraving & Sculptural Anatomy', fee: 540 };
  if (tier2Keywords.test(text)) return { level: 2, label: 'Artisanal Surface Relief & Organic Texturing', fee: 320 };
  if (tier1Keywords.test(text)) return { level: 1, label: 'Bespoke Structural Geometry & Gallery Work', fee: 150 };
  return tier0;
};

export const parseTextFeatures = (text: string): ParsedTextFeatures => {
  if (!text || text.trim().length < 3) {
    return { sculpturalRelief: false, accentStones: false, detectedFeatures: [], sculpturalCost: 0, accentStoneCost: 0, parsedTextCost: 0, sculpturalTier: tier0 };
  }
  const detectedFeatures: string[] = [];
  let sculpturalRelief = false;
  let accentStones = false;

  for (const { pattern, label } of sculpturalReliefKeywords) {
    if (pattern.test(text)) {
      sculpturalRelief = true;
      if (!detectedFeatures.includes(label)) detectedFeatures.push(label);
    }
  }
  const isExplicitlySingle = singleStoneTerms.test(text);
  for (const { pattern, label } of accentStoneKeywords) {
    if (pattern.test(text)) {
      if (isExplicitlySingle && /flush[- ]set|bezel[- ]set|solitaire|single/i.test(label)) continue;
      accentStones = true;
      if (!detectedFeatures.includes(label)) detectedFeatures.push(label);
    }
  }

  const sculpturalTier = detectSculpturalTier(text);

  return {
    sculpturalRelief,
    accentStones,
    detectedFeatures,
    sculpturalCost: sculpturalTier.fee,
    accentStoneCost: 0,
    parsedTextCost: sculpturalTier.fee,
    sculpturalTier,
  };
};

const heavyRingKeywords = /chunky|wide band|heavy|cigar band/i;

type RingWeightClass = 'delicate' | 'heavy-hollow' | 'heavy-solid';

const ringWeightClassFor = (input: PricingInput): RingWeightClass => {
  if (input.ringStyle !== 'heavy') return 'delicate';
  return input.backConstruction === 'solid' ? 'heavy-solid' : 'heavy-hollow';
};

const ringWeightFor = (metal: MetalOption, weightClass: RingWeightClass): number => {
  // TODO(owner): platinum floors are below 18k gold at every weight; verify with a jeweler quote before relying on them.
  if (metal.family === 'Platinum') return weightClass === 'delicate' ? 7.5 : weightClass === 'heavy-hollow' ? 12.5 : 22;
  return weightClass === 'delicate' ? 4.5 : weightClass === 'heavy-hollow' ? 8 : 14.5;
};

const ringReliefFeeFor = (motif: string): number => /organic woodland|bark|coiled serpent|snake|dragon scales|hand[- ]carved|hand[- ]engraved/i.test(motif) ? 150 : 0;

const pendantWeights: Record<string, number> = {
  'Petite · 1.8cm': 4.5,
  'Classic · 2.5cm': 8.5,
  'Statement · 3.5cm': 14.0,
  'Small · 1.75 cm / 0.7”': 4.5,
  'Classic · 2.5 cm / 1.0”': 8.5,
  'Statement · 3.8 cm / 1.5”': 14.0,
  'Monumental · 5.0 cm / 2.0”': 18.0,
};

const chainStyleFactor: Record<string, number> = {
  'Cable Link': 0.85,
  'Box Chain': 0.95,
  'Curb Link': 1.1,
  'Cuban Link': 1.35,
  'Rope Chain': 1.05,
  'Wheat Chain': 1.15,
};

const getBaseWeight = (category: string, motif: string, size = '', backConstruction: BackConstruction = 'hollow', ringStyle: RingStyle = 'delicate'): number => {
  if (category === 'Bracelet / Bangle') return 15.0;
  if (category === 'Ring' && ringStyle === 'heavy') return backConstruction === 'solid' ? 8.8 : 8.2;
  if (category === 'Pendant / Medallion') return pendantWeights[size] ?? 7.0;
  if (category === 'Chain Only') return 0;
  if (category === 'Ring' && heavyRingKeywords.test(motif)) return 7.0;
  return 5.0;
};

const getChainWeight = (category: string, length = '18"', style = 'Cable Link', includeMatchingChain = false): number => {
  if (category !== 'Chain Only' && !(category === 'Pendant / Medallion' && includeMatchingChain)) return 0;
  const lengthInches = Number.parseFloat(length) || 18;
  const baseWeight = 4.5 * (lengthInches / 18);
  return Number((baseWeight * (chainStyleFactor[style] ?? 1)).toFixed(1));
};

const getCaratValue = (carat: string): number => {
  if (carat === 'Accent Pavé Only') return 0.45;
  return Number.parseFloat(carat) || 0;
};

type LineItems = {
  weight: number;
  metalCost: number;
  metalRetail: number;
  stoneCost: number;
  stoneRetail: number;
  settingFee: number;
  cadFee: number;
  benchLabor: number;
  sculpturalFee: number;
  sculpturalLabel: string;
  accentStoneFee: number;
  noteSpecifiedAccent: NoteSpecifiedAccent;
  noteSpecifiedAccentFee: number;
  total: number;
  hasSculpturalComplexity: boolean;
  hasStone: boolean;
  hasAccentStones: boolean;
  parsedTextFeatures: ParsedTextFeatures;
  chainWeight: number;
  chainAssemblyFee: number;
  chainRetail: number;
  repeatingBracelet: RepeatingBraceletAdjustment;
};

const alloyPurityFor = (metal: MetalOption): number => {
  if (metal.family === 'Silver') return 0.925;
  if (metal.family === 'Platinum') return 0.95;
  if (/18k/i.test(metal.label)) return 0.75;
  if (/10k/i.test(metal.label)) return 0.417;
  return 0.585;
};

const spotCadPerGram = (metal: MetalOption, spots?: MetalSpotMap | null): number => gramSpotFor(metal.family, spots);

const computeLineItems = (input: PricingInput, spots?: MetalSpotMap | null): LineItems => {
  const parsedTextFeatures = parseTextFeatures(input.motif);
  const noStone = isNoStone(input.stoneType);
  const stoneCfg = stoneConfig[input.stoneType] ?? stoneConfig['None (Solid Metalwork / No Gemstones)'];

  const tier = parsedTextFeatures.sculpturalTier;
  const hasSculpturalComplexity = tier.level > 0 || complexityKeywords.test(input.motif) || parsedTextFeatures.sculpturalRelief;

  const noteSpecifiedAccent = noStone ? detectNoteSpecifiedAccent(input.motif) : null;

  const chainWeight = getChainWeight(input.category, input.chainLength, input.chainStyle, input.includeMatchingChain);
  const chainAssemblyFee = chainWeight > 0 ? 45 : 0;
  let weight = getBaseWeight(input.category, input.motif, input.size, input.backConstruction, input.ringStyle);
  if (input.category === 'Pendant / Medallion') weight += 0.3;
  if (tier.level >= 2) weight += 0.8;
  if (noStone && input.category !== 'Chain Only') weight += 1.2;
  const ringSize = Number.parseFloat(input.size ?? '7') || 7;
  const halfSizesOverSeven = input.category === 'Ring' ? Math.max(0, (ringSize - 7) / 0.5) : 0;
  if (input.category === 'Ring') {
    const weightClass = ringWeightClassFor(input);
    weight = ringWeightFor(input.metal, weightClass);
  }
  weight = Number((weight + chainWeight).toFixed(1));

  const purity = alloyPurityFor(input.metal);
  const materialCost = weight * purity * spotCadPerGram(input.metal, spots);
  const castingAllowance = input.metal.family === 'Silver' ? 40 : input.metal.family === 'Platinum' ? 240 : 175;
  const metalCost = Math.round(materialCost);
  const metalBaseFloor = Math.round(materialCost * input.metal.metalMarkup + castingAllowance);
  const metalRetail = halfSizesOverSeven > 0 ? Math.round(metalBaseFloor * (1 + halfSizesOverSeven * 0.03)) : metalBaseFloor;
  const chainMaterial = chainWeight * purity * spotCadPerGram(input.metal, spots);
  const chainRetail = chainWeight > 0 ? Math.round(chainMaterial * input.metal.metalMarkup) : 0;

  const caratIsAccentPave = input.carat === 'Accent Pavé Only';
  const arrangement = input.gemstoneArrangement ?? 'center-and-accents';
  const centerOnlyMode = arrangement === 'center-only';
  const accentsOnlyMode = (arrangement === 'accents-only') || Boolean(input.accentStones?.enabled && input.accentStones.accentsOnly) || caratIsAccentPave;
  const effectiveNoStone = noStone || accentsOnlyMode;

  const caratValue = getCaratValue(input.carat);
  const stoneCost = effectiveNoStone ? 0 : Math.round(exponentialStonePrice(stoneCfg.oneCaratCad, caratValue));
  const stoneRetail = stoneCost;
  const settingFee = 0;

  const cadFee = input.category === 'Chain Only' ? 0 : input.metal.cadFee;
  const complexSetting = tier.level >= 3 || /hand[- ]?engraved|complex cathedral|portrait|continuous engraving/i.test(input.motif);
  const multiStoneSetting = Boolean(input.accentStones?.enabled && input.accentStones.count > 0) || /halo|three[- ]stone|pav[eé]|side stone/i.test(input.motif);
  const repeatingBracelet = resolveRepeatingBracelet(input);
  const benchHours = repeatingBracelet.active ? repeatingBracelet.benchHours : input.metal.benchHours * (complexSetting ? 1.5 : multiStoneSetting ? 1.25 : 1);
  let benchLabor = Math.round(input.metal.benchRate * benchHours) + chainAssemblyFee;
  const sculpturalFee = input.category === 'Ring' ? ringReliefFeeFor(input.motif) : tier.fee;
  const sculpturalLabel = tier.label;

  const detectedAccent = detectAccentStoneCount(input.motif);
  const structuredAccent = (centerOnlyMode ? 0 : (input.accentStones?.enabled ? computeAccentStoneFee(input.accentStones, input.stoneType) : 0));
  const noteSpecifiedAccentFee = centerOnlyMode || structuredAccent > 0 ? 0 : (noteSpecifiedAccent ? Math.round((noteSpecifiedAccent.perStoneCost + noteSpecifiedAccent.settingFeePerStone) * noteSpecifiedAccent.count) : 0);
  const hasAccentStones = !centerOnlyMode && (!noStone || structuredAccent > 0 || noteSpecifiedAccentFee > 0 || repeatingBracelet.active) && (parsedTextFeatures.accentStones || caratIsAccentPave || detectedAccent !== null || structuredAccent > 0 || noteSpecifiedAccentFee > 0 || repeatingBracelet.active);

  let accentStoneFee: number;
  if (repeatingBracelet.active) {
    accentStoneFee = repeatingBracelet.stoneCost;
  } else if (structuredAccent > 0) {
    accentStoneFee = structuredAccent;
  } else if (detectedAccent && !noStone) {
    const cfg = accentStoneConfig[detectedAccent.stoneType] ?? accentStoneConfig['default'];
    accentStoneFee = Math.round((cfg.perStoneCost + cfg.settingFeePerStone) * detectedAccent.count);
  } else if (hasAccentStones && !noteSpecifiedAccentFee) {
    accentStoneFee = 150;
  } else {
    accentStoneFee = 0;
  }

  if (noteSpecifiedAccentFee > 0) benchLabor += 60;

  const total = metalRetail + stoneRetail + settingFee + cadFee + benchLabor + sculpturalFee + accentStoneFee + noteSpecifiedAccentFee;
  return {
    weight,
    metalCost,
    metalRetail,
    stoneCost,
    stoneRetail,
    settingFee,
    cadFee,
    benchLabor,
    sculpturalFee,
    sculpturalLabel,
    accentStoneFee,
    noteSpecifiedAccent,
    noteSpecifiedAccentFee,
    total,
    hasSculpturalComplexity,
    hasStone: !effectiveNoStone,
    hasAccentStones,
    parsedTextFeatures,
    chainWeight,
    chainAssemblyFee,
    chainRetail,
    repeatingBracelet,
  };
};

export const exponentialStonePrice = (oneCaratBase: number, caratValue: number): number => {
  if (oneCaratBase <= 0 || caratValue <= 0) return 0;
  return oneCaratBase * Math.pow(caratValue, 1.35);
};

export const calculateMinimumBaseline = (input: PricingInput, spots?: MetalSpotMap | null): number => computeLineItems(input, spots).total;

export const calculateEstimate = (input: PricingInput, spots?: MetalSpotMap | null): Estimate => calculateEstimateForStudy(input, 0, spots);

export const calculateEstimateForStudy = (input: PricingInput, studyIndex: number, spots?: MetalSpotMap | null): Estimate => {
  void studyMultipliers[studyIndex];
  const items = computeLineItems(input, spots);
  const budgetLimit = getBudgetLimit(input.budget);
  const settlement = quoteSettlement(items.total);
  const isOverBudget = settlement.totalWithTax > budgetLimit;

  const total = items.total;
  const metalRetail = items.metalRetail;
  const stoneRetail = items.stoneRetail;
  const settingFee = items.settingFee;
  const cadFee = items.cadFee;
  const benchLabor = items.benchLabor;
  const sculpturalFee = items.sculpturalFee;
  const accentStoneFee = items.accentStoneFee;
  const noteSpecifiedAccentFee = items.noteSpecifiedAccentFee;

  const minEstimate = total;
  const maxEstimate = Math.round(minEstimate * 1.28);

  return {
    weight: items.weight,
    metalCost: items.metalCost,
    metalRetail,
    stoneCost: items.stoneCost,
    stoneRetail,
    settingFee,
    cadFee,
    benchLabor,
    sculpturalFee,
    sculpturalLabel: items.sculpturalLabel,
    accentStoneFee,
    noteSpecifiedAccent: items.noteSpecifiedAccent,
    noteSpecifiedAccentFee,
    total,
    gst: settlement.gst,
    pst: settlement.pst,
    totalWithTax: settlement.totalWithTax,
    minEstimate,
    maxEstimate,
    budgetLimit,
    isOverBudget,
    isClamped: isOverBudget,
    hasSculpturalComplexity: items.hasSculpturalComplexity,
    hasStone: items.hasStone,
    hasAccentStones: items.hasAccentStones,
    parsedTextFeatures: items.parsedTextFeatures,
    chainWeight: items.chainWeight,
    chainAssemblyFee: items.chainAssemblyFee,
    chainRetail: items.chainRetail,
    repeatingBracelet: items.repeatingBracelet,
  };
};

export const formatCad = (value: number): string =>
  new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 }).format(value);
