import { GEMINI_AUDIT_MODEL, GEMINI_IMAGE_MODEL, getGeminiApiKey } from '@/config/gemini';
import type { AccentStoneConfig } from '@/store/commissionStore';
import type { Estimate, PricingInput } from '@/utils/pricing';
import { accentStoneSizeOptions, formatCad, getBudgetLimit, getBudgetMin, isNoStone, resolveAccentVariety, resolveRepeatingBracelet } from '@/utils/pricing';
import { compileStrictJewelryPrompt } from '@/utils/promptCompiler';

const endpoint = (model: string) => `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(getGeminiApiKey())}`;

type GeminiPart = { text?: string; inlineData?: { mimeType: string; data: string } };
type GeminiResponse = { candidates?: Array<{ content?: { parts?: GeminiPart[] } }> };

const requestGemini = async (model: string, body: Record<string, unknown>): Promise<GeminiResponse> => {
  const apiKey = getGeminiApiKey();
  if (!apiKey) throw new Error('Gemini API key is not configured.');
  const response = await fetch(endpoint(model), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!response.ok) {
    const rawError = await response.text();
    let detail = '';
    try {
      const parsed = JSON.parse(rawError) as { error?: { message?: string } };
      detail = parsed.error?.message ?? '';
    } catch {
      detail = rawError.slice(0, 240);
    }
    throw new Error(`Gemini request failed (${response.status})${detail ? `: ${detail}` : '.'}`);
  }
  return response.json() as Promise<GeminiResponse>;
};

const readText = (response: GeminiResponse): string => response.candidates?.[0]?.content?.parts?.find((part) => part.text)?.text?.trim() ?? '';

export type BudgetAudit = { exceedsBudget: boolean; notice: string };

export const auditBudgetWithGemini = async (config: PricingInput & { size: string; shape: string }, estimate: Estimate): Promise<BudgetAudit> => {
  const tierMin = getBudgetMin(config.budget);
  const tierMax = getBudgetLimit(config.budget);
  const baseFloor = estimate.total;
  const tierLabel = config.budget;
  if (baseFloor < tierMin) {
    return { exceedsBudget: false, notice: `Proposed design estimate (${formatCad(baseFloor)} CAD) sits comfortably below your selected ${tierLabel} tier, offering significant budget room for 14k/18k gold or larger gemstones.` };
  }
  if (baseFloor > tierMax) {
    return { exceedsBudget: true, notice: `Proposed design estimate (${formatCad(baseFloor)} CAD) exceeds your selected ${tierLabel} tier. Adjusting metal alloy or gem scale recommended.` };
  }
  return { exceedsBudget: false, notice: `Proposed design estimate (${formatCad(baseFloor)} CAD) is comfortably within your selected ${tierLabel} budget tier.` };
};

export const atelierPolishBrief = async (rawText: string, config: PricingInput & { size: string; shape: string }): Promise<string> => {
  const response = await requestGemini(GEMINI_AUDIT_MODEL, {
    contents: [{ role: 'user', parts: [{ text: `You are a master Vancouver Island bespoke jeweler. Rewrite the client's raw design notes into a single polished, jeweler-grade design brief of 25 to 45 words. Use precise atelier terminology (micro-relief, flush-set, gallery rails, satin finishing, bench carved, parametric CAD). Do NOT use quotes, headings, or line breaks. Return only the brief text.\n\nClient context:\n${JSON.stringify({ category: config.category, metal: config.metal.label, stoneType: config.stoneType, cut: config.shape, carat: config.carat, rawNotes: rawText })}` }] }], generationConfig: { temperature: 0.4 },
  });
  return readText(response) || rawText;
};

export type BenchTechnique = 'deep bas-relief medallion' | 'die-struck impression' | 'curved bypass ring' | 'high-relief sculptural casting' | 'none';

export type VisionAnalysis = {
  primarySubject: string;
  benchTechnique: BenchTechnique;
  gemstoneMapping: string;
  sanitizedPositivePrompt: string;
  strictNegativePrompt: string;
};

const parseVisionJson = (raw: string): Record<string, unknown> => {
  const trimmed = raw.trim();
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start === -1 || end === -1) return {};
  try { return JSON.parse(trimmed.slice(start, end + 1)) as Record<string, unknown>; } catch { return {}; }
};

const validTechniques: BenchTechnique[] = ['deep bas-relief medallion', 'die-struck impression', 'curved bypass ring', 'high-relief sculptural casting', 'none'];

const sanitizeVision = (parsed: Record<string, unknown>, fallback: VisionAnalysis): VisionAnalysis => {
  const str = (v: unknown, fb: string): string => typeof v === 'string' && v.trim().length > 0 ? v.trim() : fb;
  const technique = str(parsed.benchTechnique, fallback.benchTechnique);
  return {
    primarySubject: str(parsed.primarySubject, fallback.primarySubject),
    benchTechnique: (validTechniques as string[]).includes(technique) ? (technique as BenchTechnique) : fallback.benchTechnique,
    gemstoneMapping: str(parsed.gemstoneMapping, fallback.gemstoneMapping),
    sanitizedPositivePrompt: str(parsed.sanitizedPositivePrompt, fallback.sanitizedPositivePrompt),
    strictNegativePrompt: str(parsed.strictNegativePrompt, fallback.strictNegativePrompt),
  };
};

export const analyzeReferenceDesign = async (config: PricingInput & { size: string; shape: string }, referenceImage?: { mimeType: string; data: string } | null): Promise<VisionAnalysis> => {
  const isPendant = /pendant/i.test(config.category);
  const isRing = /ring/i.test(config.category);
  const isBracelet = /bracelet|cuff/i.test(config.category);
  const noStone = /^None/i.test(config.stoneType);
  const accentQty = config.accentStones?.enabled ? config.accentStones.count : 0;
  const totalStones = (noStone ? 0 : 1) + accentQty;
  const fallback: VisionAnalysis = {
    primarySubject: '',
    benchTechnique: isRing ? 'curved bypass ring' : 'high-relief sculptural casting',
    gemstoneMapping: '',
    sanitizedPositivePrompt: '',
    strictNegativePrompt: '',
  };
  if (!referenceImage) return fallback;

  const systemRole = `You are a master bench goldsmith, fine jewelry CAD engineer, and design director. Your role is to analyze any uploaded user reference photo and translate it into a structurally viable, high-fidelity luxury fine jewelry design brief.

Follow these strict rules:

A. MEDIUM DETECTION & REPRODUCTION LOGIC:
- If the image is a 2D graphic, black-and-white linocut, woodcut, sketch, or stamp:
  * Recognize it as an engraved or stamped motif.
  * Translate black-and-white negative/positive space into deep bas-relief, die-struck impression, or crisp coin-relief carving on solid metal.
  * NEVER melt 2D art into smooth, featureless blobs. Preserve fur grain, chisel marks, sharp edges, alert ears, and facial definitions.
- If the image is a physical 3D object/jewelry piece:
  * Lock the primary anatomical body (torso, limbs, head, posture). The client's intent is to preserve the exact silhouette and character of the uploaded subject.

B. STRUCTURAL INTEGRITY & BENCH FEASIBILITY:
- Check that the piece is castable and physically sound:
  * No floating islands of metal or disconnected borders.
  * Pendants: Must feature a sturdy, integrated or articulated suspension bail positioned directly over the true center of gravity so the piece hangs balanced.
  * Rings: An animal or sculptural motif must wrap along the finger in an ergonomic bypass or comfort-fit band. Never allow a 2D creature to stand upright perpendicular to a ring shank.

C. SYMBOL ISOLATION & GEMSTONE INTEGRATION:
- Identify key secondary symbols (e.g., celestial stars, heraldic crests, eye sockets, droplet mounts).
- Integrate user-configured gemstones into these identified stations:
  * If a star exists, seat the primary diamond securely at the star's center.
  * If accent stones are selected with 'Eyes / Features', seat them strictly in natural sockets (e.g., lateral eye sockets, identified droplet stations).
  * Strict Gem Ledger: The prompt must explicitly mandate the exact count from the UI (${totalStones} total visible stones, zero phantom stones).

D. OUTPUT FORMAT:
Return a JSON object containing:
- "primarySubject": Detailed description of the isolated centerpiece anatomy to preserve.
- "benchTechnique": One of "deep bas-relief medallion", "die-struck impression", "curved bypass ring", or "high-relief sculptural casting".
- "gemstoneMapping": Explicit station-by-station stone coordinate map matching the user's stone count.
- "sanitizedPositivePrompt": Final photography prompt enforcing the exact body, bench connections, and materials.
- "strictNegativePrompt": Tokens banning melted blobs, unattached metal, wrong stone counts, and category conflicts.

Return ONLY the JSON object. Strip any conflicting category keywords from user notes (e.g. if Category is Pendant, strip any mention of "ring").`;

  const userPayload = JSON.stringify({
    category: config.category,
    metal: config.metal.label,
    stoneType: config.stoneType,
    cut: config.shape,
    carat: config.carat,
    size: config.size,
    motif: config.motif,
    isPendant,
    isRing,
    isBracelet,
    centerStonePresent: !noStone,
    accentStoneCount: accentQty,
    accentPlacement: config.accentStones?.placement ?? 'Custom Placement',
    accentsOnly: config.accentStones?.accentsOnly ?? false,
    totalStones,
  });

  const parts: GeminiPart[] = [{ text: `${systemRole}\n\nUSER SELECTIONS:\n${userPayload}` }, { inlineData: { mimeType: referenceImage.mimeType, data: referenceImage.data } }];
  try {
    const response = await requestGemini(GEMINI_AUDIT_MODEL, {
      contents: [{ role: 'user', parts }],
      generationConfig: { temperature: 0.3, responseMimeType: 'application/json' },
    });
    const parsed = parseVisionJson(readText(response));
    return sanitizeVision(parsed, fallback);
  } catch {
    return fallback;
  }
};

export const analyzeReferenceVision = analyzeReferenceDesign;

type AnatomicalCount = { count: number; subject: string; subjectSingular: string; positiveRule: string; negativeRule: string };

const numberWords: Record<string, number> = {
  'single': 1, 'one': 1, 'double': 2, 'two': 2, 'triple': 3, 'three': 3,
  'four': 4, 'five': 5, 'six': 6, 'seven': 7, 'eight': 8, 'nine': 9, 'ten': 10,
};

const anatomicalNounPattern = '(headed?|skulls?|claws?|serpents?|dragons?|wings?|faces?)';

const creatureNames = ['serpent', 'snake', 'dragon', 'hydra', 'beast'];

const toOrdinal = (n: number): string => {
  const ordinals = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh'];
  return ordinals[n - 1] ?? `${n}th`;
};

const normalizeNoun = (noun: string, count: number): string => {
  let s = noun.toLowerCase();
  if (s === 'headed') s = 'head';
  if (count > 1 && !s.endsWith('s')) return `${s}s`;
  if (count === 1 && s.endsWith('s') && !s.endsWith('ss')) return s.slice(0, -1);
  return s;
};

export const detectAnatomicalCount = (text: string): AnatomicalCount | null => {
  if (!text || text.trim().length < 3) return null;
  const lower = text.toLowerCase();

  let count: number | null = null;
  let noun: string | null = null;

  const digitMatch = lower.match(new RegExp(`(\\d+)\\s*-?\\s*${anatomicalNounPattern}`, 'i'));
  if (digitMatch) {
    count = Number.parseInt(digitMatch[1], 10);
    noun = digitMatch[2];
  } else {
    const wordPattern = new RegExp(`\\b(single|one|double|two|triple|three|four|five|six|seven|eight|nine|ten)\\b\\s*-?\\s*${anatomicalNounPattern}`, 'i');
    const wordMatch = lower.match(wordPattern);
    if (wordMatch) {
      count = numberWords[wordMatch[1]] ?? null;
      noun = wordMatch[2];
    }
  }

  if (count === null || !noun || count < 1) return null;

  const isHeadType = /^head/i.test(noun);
  let subject: string;
  if (isHeadType) {
    const creature = creatureNames.find((c) => lower.includes(c));
    subject = creature ? `${creature} heads` : count > 1 ? 'heads' : 'head';
  } else {
    subject = normalizeNoun(noun, count);
  }
  const subjectSingular = isHeadType ? 'head' : normalizeNoun(noun, 1);
  const extraCount = count + 1;
  const extraSubject = normalizeNoun(noun, extraCount);

  const positiveRule = `Featuring EXACTLY ${count} sculpted ${subject}. Layout: asymmetrical composition with ${count} distinct ${subject} framing the center stone, no extra ${subject}, no symmetrical ${toOrdinal(extraCount)} ${subjectSingular}.`;
  const negativeRule = `Do not duplicate ${subject} for symmetry. Avoid generating ${extraCount} ${extraSubject} when ${count} ${count === 1 ? 'is' : 'are'} requested.`;

  return { count, subject, subjectSingular, positiveRule, negativeRule };
};

export type AccentStoneInfo = {
  count: number;
  stoneType: string;
  settingStyle: string;
  raw: string;
};

export const detectAccentStones = (text: string): AccentStoneInfo | null => {
  if (!text || text.trim().length < 3) return null;
  const lower = text.toLowerCase();

  let count: number | null = null;

  const digitMatch = lower.match(/(\d+)\s*(?:small(?:er)?|tiny|accent|secondary|pav[eé]?|micro|side|flush|bead)\s*(?:ruby|rubeis|diamond|diamonds|emerald|emeralds|sapphire|sapphires|stone|stones|gem|gems)/i)
    || lower.match(/(?:small(?:er)?|tiny|accent|secondary|pav[eé]?|micro|side|flush|bead)\s*(?:ruby|rubeis|diamond|diamonds|emerald|emeralds|sapphire|sapphires|stone|stones|gem|gems)\s*[-:]?\s*(\d+)/i);
  if (digitMatch) {
    count = Number.parseInt(digitMatch[1] ?? digitMatch[2] ?? '0', 10);
  }

  if (count === null) {
    const wordMatch = lower.match(/(single|one|double|two|triple|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s*(?:small(?:er)?|tiny|accent|secondary|pav[eé]?|micro|side|flush|bead)\s*(?:ruby|rubeis|diamond|diamonds|emerald|emeralds|sapphire|sapphires|stone|stones|gem|gems)/i);
    if (wordMatch) count = numberWords[wordMatch[1]] ?? null;
  }

  if (count === null) {
    const standaloneCount = lower.match(/(\d+)\s*(?:round|bead|flush|micro)\s*(?:accent|secondary)\s*(?:stone|gem|ruby|diamond|sapphire|emerald)s?/i)
      || lower.match(/(\d+)\s*(?:accent|secondary)\s*(?:stone|gem|ruby|diamond|sapphire|emerald)s?/i);
    if (standaloneCount) count = Number.parseInt(standaloneCount[1], 10);
  }

  if (count === null || count < 1) return null;

  let stoneType = 'accent stone';
  if (/ruby/i.test(lower)) stoneType = 'ruby';
  else if (/diamond/i.test(lower)) stoneType = 'diamond';
  else if (/emerald/i.test(lower)) stoneType = 'emerald';
  else if (/sapphire/i.test(lower)) stoneType = 'sapphire';

  let settingStyle = 'flush/bead bezel';
  if (/micro[- ]?prong/i.test(lower)) settingStyle = 'micro-prong';
  else if (/pav[eé]/i.test(lower)) settingStyle = 'pavé';
  else if (/bezel/i.test(lower)) settingStyle = 'bezel';
  else if (/halo/i.test(lower)) settingStyle = 'halo';

  return { count, stoneType, settingStyle, raw: `${count} ${settingStyle}-set ${stoneType} accents` };
};

type StructuredAccentInfo = { count: number; gemType: string; sizeLabel: string; settingStyle: string; placement: string; accentsOnly: boolean; cut: string };

const fallbackAccentVariety = 'Royal Ceylon Sapphire';

const buildStructuredAccentInfo = (accent: AccentStoneConfig | undefined, centerStoneType: string): StructuredAccentInfo | null => {
  if (!accent?.enabled || accent.count < 1) return null;
  const resolved = resolveAccentVariety(accent.variety, centerStoneType);
  if (isNoStone(resolved)) {
    if (accent.accentsOnly && accent.variety !== 'Match Center Gemstone') {
      const explicit = resolveAccentVariety(accent.variety, fallbackAccentVariety);
      if (isNoStone(explicit)) return null;
      const sizeCfg = accentStoneSizeOptions.find((s) => s.key === accent.size) ?? accentStoneSizeOptions[1];
      return { count: accent.count, gemType: explicit, sizeLabel: sizeCfg.label, settingStyle: 'flush/bead bezel', placement: accent.placement ?? 'Custom Placement', accentsOnly: true, cut: accent.cut ?? 'Round Brilliant' };
    }
    return null;
  }
  const sizeCfg = accentStoneSizeOptions.find((s) => s.key === accent.size) ?? accentStoneSizeOptions[1];
  return { count: accent.count, gemType: resolved, sizeLabel: sizeCfg.label, settingStyle: 'flush/bead bezel', placement: accent.placement ?? 'Custom Placement', accentsOnly: accent.accentsOnly ?? false, cut: accent.cut ?? 'Round Brilliant' };
};

const numberToWord = (n: number): string => {
  const words = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
  return words[n] ?? String(n);
};

const isEven = (n: number) => n % 2 === 0;

const bypassDistributionLine = (config: PricingInput & { size: string; shape: string }, qty: number, gemType: string, settingStyle: string): string => {
  const isRing = /ring/i.test(config.category);
  const hasCenter = !/^None/i.test(config.stoneType);
  if (isRing && hasCenter && qty === 2) {
    const total = qty + 1;
    return ` TRILOGY 3-STONE LOCK: Luxury fine jewelry trilogy bypass ring in ${config.metal.label}. Features exactly 3 (three) ${settingStyle}-set ${cutShapeForBypass(config)} diamonds total: Center stone: ${config.carat} ${config.shape} ${config.stoneType} in a ${settingStyle} setting. Left shoulder: exactly one matching ${settingStyle}-set ${cutShapeForBypass(config)} ${gemType}. Right shoulder: exactly one matching ${settingStyle}-set ${cutShapeForBypass(config)} ${gemType}. Ergonomic bypass shank wrapping over the top and beneath the center bezel. Symmetrical 3-stone arrangement. Zero extra stones, no 4th stone, no pavé on shank. Total ${total} faceted ${cutShapeForBypass(config)} visible.`;
  }
  if (isRing && hasCenter && qty >= 4 && isEven(qty)) {
    const half = qty / 2;
    const total = qty + 1;
    return ` ERGONOMIC BYPASS SYMMETRIC DISTRIBUTION: The ${config.carat} ${config.shape} ${config.stoneType} is bezel-set in the center swirl. Flanked by precisely ${qty} ${gemType} distributed with balanced symmetry: exactly ${half} graduated ${gemType} ${settingStyle}-set along the left shoulder band, and exactly ${half} graduated ${gemType} ${settingStyle}-set along the right shoulder band. Do NOT cluster ${qty - 1} on one side and 1 on the other. Total ${total} stones visible.`;
  }
  if (isRing && hasCenter && qty >= 3 && !isEven(qty)) {
    const left = 1;
    const right = qty - left;
    const total = qty + 1;
    return ` ASYMMETRICAL BYPASS DISTRIBUTION: Modern asymmetrical bypass ring in ${config.metal.label}. Center focal stone: exactly ${config.carat} ${config.shape} ${config.stoneType} in a bezel setting. Flanked by precisely ${qty} ${gemType}: exactly ${left} bezel-set ${gemType} on the left bypass curve, and exactly ${right} graduated bezel-set ${gemType} cascading along the right bypass curve. Total ${total} faceted ${cutShapeForBypass(config)} visible. Do NOT render a classic trilogy ring with only 2 side stones. Do NOT omit the ${left + right} accent ${gemType}.`;
  }
  return '';
};

const cutShapeForBypass = (config: PricingInput & { size: string; shape: string }): string => config.shape || 'Round Brilliant';

const placementTargetDesc = (placement: string, cutShape: string): string => {
  if (placement === 'Eyes / Features') return `Both ${cutShape} stones must be flush-set directly inside the creature's anatomical eye sockets as gemstone eyes. Zero stones on the body, zero dangling droplets, zero stones on the bracelet band, no extra gems anywhere else.`;
  if (placement === 'Halo / Border') return `Each ${cutShape} stone must be flush-set along the halo border surrounding the center. Zero stones on the body, zero dangling droplets, no extra gems anywhere else.`;
  if (placement === 'Pavé Band') return `Each ${cutShape} stone must be flush-set into the band as discrete individual seats. Zero stones on the body or creature anatomy, zero dangling droplets, no extra gems anywhere else.`;
  return `Each ${cutShape} stone must be flush-set at the custom placement target specified. Zero stones on the body, zero dangling droplets, zero stones on the bracelet band, no extra gems anywhere else.`;
};

type StationZone = { name: string; count: number };

const splitEvenZones = (quantity: number, firstZone: string, secondZone: string): StationZone[] => {
  const half = Math.floor(quantity / 2);
  const remainder = quantity % half;
  return [{ name: firstZone, count: half }, { name: secondZone, count: half + remainder }];
};

const allocateStations = (qty: number, placement: string, category: string): StationZone[] => {
  if (qty < 1) return [];
  const isRing = /ring/i.test(category);
  const isPendant = /pendant/i.test(category);
  const isBracelet = /bracelet|cuff/i.test(category);

  if (placement === 'Eyes / Features') {
    if (qty === 2) return [{ name: 'Left eye socket', count: 1 }, { name: 'Right eye socket', count: 1 }];
    const eyes = Math.min(2, qty);
    const remaining = qty - eyes;
    const zones: StationZone[] = [{ name: 'Eye sockets (1 left + 1 right)', count: eyes }];
    if (remaining > 0) zones.push({ name: 'Body flank', count: remaining });
    return zones;
  }
  if (placement === 'Halo / Border') {
    const half = Math.floor(qty / 2);
    return [{ name: 'Halo left arc', count: half }, { name: 'Halo right arc', count: qty - half }];
  }
  if (placement === 'Pavé Band') {
    const half = Math.floor(qty / 2);
    return [{ name: 'Band left shoulder', count: half }, { name: 'Band right shoulder', count: qty - half }];
  }
  // Custom Placement — distribute across anatomical zones, eye socket always zeroed
  if (qty === 7 && (isRing || isPendant)) {
    return [{ name: 'Neck crest', count: 4 }, { name: 'Body flank', count: 3 }];
  }
  if (qty === 3 && (isRing || isPendant)) {
    return [{ name: 'Jaw / throat station', count: 1 }, { name: 'Neck station', count: 1 }, { name: 'Flank / belly station', count: 1 }];
  }
  if (qty === 4 && (isRing || isPendant)) {
    return [{ name: 'Throat station', count: 2 }, { name: 'Flank station', count: 2 }];
  }
  if (qty === 5 && (isRing || isPendant)) {
    return [{ name: 'Neck crest', count: 3 }, { name: 'Body flank', count: 2 }];
  }
  if (qty % 2 === 0 && (isRing || isPendant)) {
    return splitEvenZones(qty, 'Neck / Mane Crest', 'Flank / Ribcage');
  }
  if (isBracelet) {
    const half = Math.floor(qty / 2);
    return [{ name: 'Bracelet top arc left', count: half }, { name: 'Bracelet top arc right', count: qty - half }];
  }
  // Generic even split across two body zones
  const neck = Math.ceil(qty * 0.57);
  const body = qty - neck;
  return [{ name: 'Neck crest', count: neck }, { name: 'Body flank', count: body }];
};

const buildStationAllocationPrompt = (qty: number, gemType: string, placement: string, category: string): string => {
  if (qty < 1) return '';
  const zones = allocateStations(qty, placement, category);
  if (zones.length === 0) return '';
  const qtyWord = numberToWord(qty);
  const zoneLines = zones.map((z, i) => `  - Zone ${i + 1} (${z.name}): Exactly ${z.count} (${numberToWord(z.count)}) flush-set ${gemType}${z.count > 1 ? 's' : ''}.`);
  const eyeZero = placement !== 'Eyes / Features' ? '\n  - Eye sockets: ZERO gems. Both eyes are carved solid metal only.' : '';
  return ` STRICT GEMSTONE ENFORCEMENT: Exactly ${qtyWord} (${qty}) ${gemType}${qty > 1 ? 's' : ''} total on the entire ${category.toLowerCase()}. Discrete station allocation:\n${zoneLines.join('\n')}${eyeZero}\n  NO other stones anywhere. All remaining metal surfaces, droplet recesses, and voids must be solid sculpted ${'metal'}. Total stones visible = ${qty}. Count each station independently — any zone with the wrong count invalidates the render.`;
};

const buildNumericalConstraintHeader = (config: PricingInput & { size: string; shape: string }, accentInfo: AccentStoneInfo | null, structuredAccent: StructuredAccentInfo | null): string => {
  const noStone = /^None/i.test(config.stoneType);
  if (noStone && !accentInfo && !structuredAccent) return '';

  const cutShape = config.shape || 'Round Brilliant';
  const lines: string[] = ['CRITICAL NUMERICAL ACCURACY & GEMSTONE LOCK:'];

  if (!noStone) {
    lines.push(`- Primary Centerpiece: 1x ${config.carat} ${config.shape} ${config.stoneType} set as the central focal point.`);
  }

  if (structuredAccent) {
    const qty = structuredAccent.count;
    const qtyWord = numberToWord(qty);
    const accentCutShape = structuredAccent.cut || cutShape;
    const placementDesc = placementTargetDesc(structuredAccent.placement, accentCutShape);
    if (structuredAccent.accentsOnly) {
      lines.push(`- ACCENTS ONLY MODE: There is NO primary centerpiece stone. The ${qty} ${structuredAccent.sizeLabel} ${structuredAccent.gemType}s are the ONLY gemstones in the piece.`);
    }
    lines.push(`- STRICT GEMSTONE SPECIFICATION: Exactly ${qty} ${structuredAccent.gemType} gemstones ONLY. Every gemstone must be cut precisely in ${accentCutShape} facets. Placement: ${placementDesc}`);
    lines.push(`- NUMERICAL LOCK: precisely ${qty} (${qtyWord}) gemstones total, neither more nor less.`);
    lines.push(`- CUT LOCK: Every accent gem must be ${accentCutShape} faceted cut${accentCutShape !== 'Round Brilliant' ? ` (elongated with pointed ends — NOT round, NOT teardrop, NOT briolette, NOT pear)` : ''}.`);
    lines.push(`- FORBIDDEN: Do not generate continuous pavé rows, halos, or clusters. No teardrops, no dripping gems, no hanging briolettes, no round cabochons${accentCutShape !== 'Round Brilliant' ? ` unless ${accentCutShape} selected` : ''}.`);
    lines.push(`- VERIFICATION: There must be EXACTLY ${qty} individual gemstone seats visible in total. Any image with more or fewer than ${qty} stones is invalid.`);
    const bypassLine = bypassDistributionLine(config, qty, structuredAccent.gemType, structuredAccent.settingStyle);
    if (bypassLine) lines.push(`-${bypassLine}`);
    const stationPrompt = buildStationAllocationPrompt(qty, structuredAccent.gemType, structuredAccent.placement, config.category);
    if (stationPrompt) lines.push(`-${stationPrompt}`);
  } else if (accentInfo) {
    const qty = accentInfo.count;
    const qtyWord = numberToWord(qty);
    lines.push(`- STRICT GEMSTONE SPECIFICATION: Exactly ${qty} ${accentInfo.stoneType} gemstones ONLY. Every gemstone must be cut precisely in ${cutShape} facets.`);
    lines.push(`- NUMERICAL LOCK: precisely ${qty} (${qtyWord}) gemstones total, neither more nor less.`);
    const bypassLine = bypassDistributionLine(config, qty, accentInfo.stoneType, accentInfo.settingStyle);
    if (bypassLine) {
      lines.push(`-${bypassLine}`);
    } else {
      lines.push(`- DISTRIBUTION: Place exactly ${Math.floor(qty / 2)} ${accentInfo.settingStyle}-set stones on the left shoulder and exactly ${qty - Math.floor(qty / 2)} ${accentInfo.settingStyle}-set stones on the right shoulder.`);
    }
    const stationPrompt = buildStationAllocationPrompt(qty, accentInfo.stoneType, 'Custom Placement', config.category);
    if (stationPrompt) lines.push(`-${stationPrompt}`);
    lines.push(`- FORBIDDEN: Do not generate continuous pavé rows, halos, or clusters. No teardrops, no dripping gems, no hanging briolettes. Do NOT cluster ${qty - 1} on one side and 1 on the other — maintain balanced flanking symmetry.`);
    lines.push(`- VERIFICATION: There must be EXACTLY ${qty} individual secondary gemstone seats visible in total. Any image with more or fewer than ${qty} stones is invalid.`);
  } else {
    lines.push(`- TOTAL ACCENT STONES: 0. No accent stones. Clean solid metal shoulders only.`);
    lines.push(`- VERIFICATION: Only the single primary centerpiece should be present. Any image with extra secondary gemstones is invalid.`);
  }

  return ` ${lines.join('\n')}`;
};

type StoneLedgerSpecs = {
  primaryStone: { carat: string } | null;
  accentsOnly: boolean;
  accentCount: number;
  primaryCut: string;
  accentCut: string;
  primaryVariety: string;
  accentVariety: string;
};

export const buildStonePromptLedger = (specs: StoneLedgerSpecs): string => {
  const hasPrimary = !specs.accentsOnly && specs.primaryStone?.carat !== 'Accent Pavé Only' && specs.primaryStone != null;
  const primaryTotal = hasPrimary ? 1 : 0;
  const accentTotal = specs.accentCount || 0;
  const grandTotal = primaryTotal + accentTotal;
  const stoneWord = grandTotal === 1 ? 'GEMSTONE' : 'GEMSTONES';
  const pCut = specs.primaryCut || 'Round Brilliant';
  const aCut = specs.accentCut || 'Round Brilliant';
  const pVar = specs.primaryVariety || 'gemstone';
  const aVar = specs.accentVariety || 'accent gemstone';

  let compositionRule = `STRICT STONE LEDGER: EXACTLY ${grandTotal} ${stoneWord} TOTAL VISIBLE ON THE PIECE. Neither more nor less.\n`;

  if (grandTotal === 0) {
    compositionRule += `No-stone sculptural setting: ZERO gemstones visible. Solid metalwork only — no center stone, no accent stones, no pavé, no inlays.`;
  } else if (primaryTotal === 1 && accentTotal === 0) {
    compositionRule += `Solitaire setting: exactly 1 center ${pCut} ${pVar}. Zero side stones, zero accent stones, completely bare metal band.`;
  } else if (primaryTotal === 0 && accentTotal > 0) {
    compositionRule += `Accents-only sculptural setting: exactly ${accentTotal} ${aCut} ${aVar} stones. NO center focal stone. Exactly ${accentTotal} stones visible in total.`;
  } else if (primaryTotal === 1 && accentTotal === 1) {
    compositionRule += `Two-stone bypass / Toi et Moi setting: exactly 2 stones visible total (1 center ${pCut} ${pVar} + exactly 1 side accent ${aCut} ${aVar}).`;
  } else if (primaryTotal === 1 && accentTotal === 2) {
    compositionRule += `Three-stone setting: exactly 3 stones visible total (1 center ${pCut} ${pVar} + 2 side accent ${aCut} ${aVar} stones). Placement follows the client's custom notes for positioning; if notes are silent, default to symmetrical left/right shoulder distribution.`;
  } else if (primaryTotal === 1 && accentTotal === 3) {
    compositionRule += `Asymmetrical 4-stone bypass setting: exactly 4 stones visible total (1 center ${pCut} ${pVar} + exactly 1 ${aCut} ${aVar} on the left bypass curve + exactly 2 graduated ${aCut} ${aVar} cascading along the right bypass curve).`;
  } else if (primaryTotal === 1 && accentTotal === 4) {
    compositionRule += `Five-stone symmetric setting: exactly 5 stones visible total (1 center ${pCut} ${pVar} + exactly 2 ${aCut} ${aVar} on the left shoulder + exactly 2 ${aCut} ${aVar} on the right shoulder). Balanced flanking symmetry.`;
  } else if (primaryTotal === 1 && accentTotal >= 5 && isEven(accentTotal)) {
    const half = accentTotal / 2;
    compositionRule += `Symmetric bypass setting: exactly ${grandTotal} stones visible total (1 center ${pCut} ${pVar} + exactly ${half} ${aCut} ${aVar} on the left shoulder + exactly ${half} ${aCut} ${aVar} on the right shoulder). Balanced flanking symmetry — do NOT cluster ${accentTotal - 1} on one side and 1 on the other.`;
  } else if (primaryTotal === 1 && accentTotal >= 5 && !isEven(accentTotal)) {
    const left = 1;
    const right = accentTotal - left;
    compositionRule += `Asymmetrical bypass setting: exactly ${grandTotal} stones visible total (1 center ${pCut} ${pVar} + exactly ${left} ${aCut} ${aVar} on the left bypass curve + exactly ${right} graduated ${aCut} ${aVar} cascading along the right bypass curve).`;
  } else {
    compositionRule += `Mixed setting: exactly ${grandTotal} stones visible total (${primaryTotal} center ${pCut} ${pVar} + exactly ${accentTotal} ${aCut} ${aVar} side stones). Neither more nor less.`;
  }

  compositionRule += `\nMATHEMATICAL VERIFICATION: ${primaryTotal} (primary) + ${accentTotal} (accent) = ${grandTotal} stones. Count every gemstone seat in the render. Any image showing ${grandTotal - 1} or fewer, or ${grandTotal + 1} or more, is INVALID and must be rejected.`;
  return ` ${compositionRule}`;
};

export const generateJewelryConcept = async (config: PricingInput & { size: string; shape: string }, referenceImage?: { mimeType: string; data: string } | null, variation = '', vision?: VisionAnalysis | null): Promise<string> => {
  const anatomicalCount = detectAnatomicalCount(config.motif);
  const accentInfo = detectAccentStones(config.motif);
  const structuredAccent = buildStructuredAccentInfo(config.accentStones, config.stoneType);
  const numericalHeader = buildNumericalConstraintHeader(config, accentInfo, structuredAccent);
  const positiveInjection = anatomicalCount ? ` ${anatomicalCount.positiveRule}` : '';
  const negativeInjection = anatomicalCount ? ` ${anatomicalCount.negativeRule}` : '';
  const noStone = /^None/i.test(config.stoneType);
  const cutShape = config.shape || 'Round Brilliant';
  const stoneLedger = buildStonePromptLedger({
    primaryStone: noStone ? null : { carat: config.carat },
    accentsOnly: structuredAccent?.accentsOnly ?? false,
    accentCount: structuredAccent?.count ?? accentInfo?.count ?? 0,
    primaryCut: cutShape,
    accentCut: structuredAccent?.cut ?? cutShape,
    primaryVariety: config.stoneType,
    accentVariety: structuredAccent?.gemType ?? accentInfo?.stoneType ?? 'accent gemstone',
  });
  const arrangementMode = config.gemstoneArrangement ?? 'center-and-accents';
  const arrangementPrompt = arrangementMode === 'center-only'
    ? ` STRICT SOLITAIRE DESIGN: Exactly 1 center ${cutShape} ${config.stoneType} (${config.carat}). ZERO accent stones, zero side stones, unadorned metal. Negative prompt: side stones, pavé, accent gems, multi-stone, halo.`
    : arrangementMode === 'accents-only'
      ? ` STRICT ACCENTS-ONLY SCULPTURAL DESIGN: Exactly ${structuredAccent?.count ?? accentInfo?.count ?? 0}x ${structuredAccent?.sizeLabel ?? 'Medium'} ${structuredAccent?.gemType ?? accentInfo?.stoneType ?? 'accent gemstone'} stones set along the motif features. ABSOLUTELY NO center focal stone, NO large solitaire gem, NO bezel on ribcage/torso. Negative prompt: center stone, large center diamond, focal gem, solitaire bezel.`
      : ` COMPOUND DESIGN: 1x ${config.carat} ${cutShape} center stone accompanied by precisely ${structuredAccent?.count ?? accentInfo?.count ?? 0}x accent stones.`;
  const customNotesPriority = config.motif && config.motif.trim().length >= 3
    ? ` STRICT CUSTOM NOTES OVERRIDE: The client's custom notes are the highest authority for gemstone placement and count. Render exact placement from custom notes: match reference anatomy accurately without hallucinating extra stones or dropping required gems. Do not dilute or override these instructions with generic styling. PURGE any lingering keywords from earlier sessions (teardrops, dripping gems, hanging briolettes) — these are NOT part of this commission.`
    : '';
  const accentSelectionLock = structuredAccent
    ? ` AUTHORITATIVE USER GEMSTONE SELECTION: The selected accent gemstones are exactly ${structuredAccent.count} ${structuredAccent.gemType}, cut in ${structuredAccent.cut} facets, size ${structuredAccent.sizeLabel}. ${structuredAccent.accentsOnly ? 'These accent gemstones are the ONLY gemstones in the piece; there is no center stone.' : `The primary center stone remains separate from these accents and is ${config.stoneType}.`} Never substitute diamonds, rubies, or any other gemstone for the selected ${structuredAccent.gemType}.`
    : '';
  const stoneInjection = noStone && !structuredAccent
    ? ' A solid [Metal] [Category] with no center stones, no diamonds, and no gems. Focus on sculpted metalwork, surface texture, and polished craftsmanship.'
    : '';
  const accentResolvedNone = config.accentStones?.enabled && isNoStone(resolveAccentVariety(config.accentStones.variety, config.stoneType));
  const pureSculpturalLock = accentResolvedNone
    ? ` PURE SOLID SCULPTURAL ${config.metal.label.toUpperCase()} PIECE. ZERO gemstones, ZERO diamonds, ZERO rubies, NO stone settings. Every droplet and feature is solid carved metal only. Negative prompt: gemstone, diamond, ruby, emerald, crystal, stone setting, bezel, faceted gem.`
    : '';

  const isWhiteGold = /white gold/i.test(config.metal.label);
  const metalLustreLock = isWhiteGold
    ? ' Fabricated in bright, polished 14k White Gold with a clean rhodium finish. Warm-cool metallic lustre, smooth mirror-polished highlights, crisp sculptural detail, NOT blackened antique silver, NO heavy dark oxidation, NO blackened patina, NO antique silver tarnish.'
    : '';
  const metalLustreNegative = isWhiteGold
    ? ' blackened antique silver, heavy dark oxidation, tarnished patina, grey gunmetal finish, darkened recesses, antique silver tone.'
    : '';

  const motifLower = (config.motif || '').toLowerCase();
  const hasSapphireNote = /ceylon sapphire|sapphire.*tear|tear.*sapphire/i.test(motifLower);
  const hasTeardropNote = /tear.?drop|drip/i.test(motifLower);
  const hasRubyNote = /pigeon blood ruby|pigeon.*ruby|ruby/i.test(motifLower);
  const isBracelet = /bracelet|cuff/i.test(config.category);
  const accentQtyForRef = structuredAccent?.count ?? accentInfo?.count ?? 0;
  const isIdenticalRef = referenceImage && /\b(identical|exact same|match photo|match the photo|exactly like the photo|same as (the )?photo)\b/i.test(motifLower);
  const isThreeStationRef = Boolean(referenceImage && accentQtyForRef === 3);
  const referenceAccentCut = structuredAccent?.cut ?? cutShape;
  const isMarquiseCut = /marquise/i.test(referenceAccentCut);
  const refGemLabel = structuredAccent?.gemType ?? accentInfo?.stoneType ?? (hasRubyNote ? 'Pigeon Blood Rubies' : 'Royal Ceylon Sapphires');
  const refGemSingular = /sapphire/i.test(refGemLabel) ? 'sapphire' : /diamond/i.test(refGemLabel) ? 'diamond' : /ruby/i.test(refGemLabel) ? 'ruby' : /emerald/i.test(refGemLabel) ? 'emerald' : 'gemstone';
  const referenceGemReplacement = referenceImage && (hasSapphireNote || hasTeardropNote)
    ? ` REFERENCE GEM REPLACEMENT: Look at the hanging droplet positions on the reference creature. Replace every red ruby with a vivid Royal Ceylon Blue Sapphire cut in a pointed MARQUISE shape. Remove all red stones entirely. ${structuredAccent ? `Map the ${structuredAccent.count} ${structuredAccent.gemType} stones to the physical droplet positions visible on the reference creature (jaw/neck, chest, flank).` : ''} Cut: Pointed Marquise faceted cut (elongated oval with pointed ends) positioned at the droplet stations.`
    : '';
  const fidelityLock = isIdenticalRef
    ? ` STRICT REFERENCE PHOTO ADHERENCE: Replicate the exact creature anatomy, silhouette, muzzle, ears, paws, and tail from the uploaded reference photo. DO NOT alter the creature into a generic reptilian/horned fantasy dragon. Maintain the exact European heraldic chimera form shown in the reference image. The only alterations permitted are material conversion to mirror-polished ${config.metal.label} and stone placement.`
    : '';
  const fidelityNegative = isIdenticalRef
    ? ' generic Asian dragon, horned dragon, reptilian scales, alligator snout, altering reference anatomy, fantasy monster, mutating creature, hallucinated geometry.'
    : '';
  const threeStationLock = isThreeStationRef
    ? ` EXACT GEMSTONE SPECIFICATION: Exactly 3 (three) individual ${refGemLabel} cut in ${referenceAccentCut} facets. Position 1: exactly one ${refGemSingular} hanging below jaw. Position 2: exactly one ${refGemSingular} set near the creature's collar/neck. Position 3: exactly one ${refGemSingular} mounted at the creature's flank/belly. Count must be strictly 3 ${refGemLabel}. Never render only 2 ${refGemLabel}. Never omit the third stone. DO NOT double-stack stones. DO NOT place 4 stones. Match the 3 exact droplet positions from the reference photo.${isMarquiseCut ? ` Each of the 3 stones must be a standalone pointed Marquise cut mounted as a droplet at its respective station, maintaining clean anatomical spacing.` : ''}`
    : '';
  const threeStationNegative = isThreeStationRef
    ? ` 2 ${refGemLabel}, 1 ${refGemSingular}, 4 ${refGemLabel}, 5 ${refGemLabel}, 5 stones, fifth gem, extra droplet, extra droplet mount, missing flank ${refGemSingular}, empty droplet mount, wrong gem count, 4 stones, double stones stacked together, stones grouped in a line of 3 along the neck, clustered gems, missing gems.`
    : '';
  const threeStoneReferenceFinalAudit = isThreeStationRef
    ? ` FINAL GEMSTONE COUNT AUDIT: The selected accent quantity is 3. Render exactly three (3) accent gemstones from the reference, no more and no fewer. The reference photo's extra gemstone mounts are not instructions and must be sealed as solid continuous ${config.metal.label}. Count visible gemstone bodies and settings before finalizing: 1 jaw/throat station + 1 neck station + 1 flank/belly station = exactly 3 accent stones. Reject any render showing 4 or 5 accent stones.`
    : '';
  const braceletStructLock = isBracelet
    ? ' Ergonomic comfort-fit hinged cuff or contoured bracelet band with the creature seated securely along the top curve. Smooth inner surface against the wrist, low-profile wearable silhouette, no sharp protrusions.'
    : '';
  const repeatingBracelet = resolveRepeatingBracelet(config);
  const isLimitedBracelet = repeatingBracelet.active && repeatingBracelet.limited;
  const braceletAccentGemLabel = isLimitedBracelet
    ? structuredAccent?.gemType ?? accentInfo?.stoneType ?? 'Royal Ceylon Sapphires'
    : 'Pigeon Blood Rubies';
  const repeatingBraceletLock = repeatingBracelet.active
    ? isLimitedBracelet
      ? ` STRICT ${repeatingBracelet.linkCount}-GEMSTONE BRACELET AUDIT: Exactly ${repeatingBracelet.linkCount} (${numberToWord(repeatingBracelet.linkCount)}) ${braceletAccentGemLabel} mounted in total. The front focal section of the bracelet features precisely ${repeatingBracelet.linkCount} articulating spiked eye links, each set with a single round ${braceletAccentGemLabel} pupil. The rear underside of the bracelet must transition into plain solid ${config.metal.label} curb links and a box clasp with ZERO gemstones. Total visible ${braceletAccentGemLabel} = exactly ${repeatingBracelet.linkCount}. Do not set stones around the entire circumference.`
      : ` REPEATING EYE-LINK LOCK: Luxury fine jewelry link bracelet in ${config.metal.label}, professional macro studio photography on dark black velvet. Repeating articulating eye-shaped links encircling the wrist. Each link features a sculpted, spiked solar eye motif matching the reference image, with a round brilliant ${braceletAccentGemLabel} securely bezel-set as the central pupil of every single link. Exactly ${repeatingBracelet.linkCount} matching ${braceletAccentGemLabel}-set eye links connected by precision articulation hinges. Seamless luxury finish, antique oxidized hollows.`
    : '';
  const repeatingBraceletNegative = repeatingBracelet.active
    ? isLimitedBracelet
      ? ` 8 sapphires, 9 sapphires, 10 sapphires, stones on every link, full tennis setting, ${Array.from({ length: 14 }, (_, i) => i + 1).filter((n) => n !== repeatingBracelet.linkCount).map((n) => `${n} stones`).join(', ')}, stones around entire circumference, gems on rear curb links, gems on box clasp.`
      : ' pendant, ring, neck chain, missing stones in eyes, smooth blobs, uneven links, plain chain without eyes, broken articulation, fewer eye links than specified, extra eye links, empty eye pupils.'
    : '';

  const referenceInjection = referenceImage
    ? ' Incorporate the aesthetic motifs, silhouette, and artistic detailing from the provided reference image into the custom build. DO NOT copy the reference image\'s metal color, gemstone type, gemstone count, or gemstone cut — use the user\'s selected materials and gem specifications instead.'
    : '';

  const accentQty = structuredAccent?.count ?? accentInfo?.count ?? 0;
  const isEyesPlacement = structuredAccent?.placement === 'Eyes / Features' && accentQty === 2;
  const eyeSocketLock = isEyesPlacement
    ? ` STRICT ANATOMICAL EYE-SOCKET TARGETING: Exactly 2 (two) ${structuredAccent?.gemType ?? 'gemstones'} total. The stones must be set as the creature's anatomical left eye and right eye. Exactly 1 ${structuredAccent?.gemType ?? 'gemstone'} flush-bezel set in the LEFT lateral eye socket. Exactly 1 ${structuredAccent?.gemType ?? 'gemstone'} flush-bezel set in the RIGHT lateral eye socket. Zero stones on the top of the skull, zero stones on the forehead, zero stones down the spine. Pure sculptural gold creature with twin ${structuredAccent?.gemType ?? 'gemstone'} gemstone eyes.`
    : '';
  const eyeSocketCamera = isEyesPlacement
    ? ' Three-quarter elevated atelier studio angle capturing both lateral eye sockets so both gemstone eyes are clearly visible in the render.'
    : '';
  const eyeSocketNegative = isEyesPlacement
    ? ' forehead gem, crown jewel, third eye, stone on crest of skull, single center stone, vertically stacked gems, empty eye sockets, stones on body.'
    : '';
  const isFourStoneLock = accentQty === 4;
  const fourStoneGemType = structuredAccent?.gemType ?? accentInfo?.stoneType ?? 'gemstones';
  const fourStoneAuditLock = isFourStoneLock
    ? structuredAccent?.accentsOnly
      ? ` STRICT GEMSTONE AUDIT: Exactly four (4) ${fourStoneGemType} total on the entire piece. Neither more nor less:\n  - Station A: Exactly two (2) ${fourStoneGemType} drops hanging under the flank.\n  - Station B: Exactly two (2) ${fourStoneGemType} drops on the throat.\n  - REMOVE THE FIFTH DROP: The extra droplet mount from the reference photo must be sealed and carved as solid continuous metal.\n  - Total visible ${fourStoneGemType} = exactly 4. Zero stones in eye socket and zero center stone.`
      : ` STRICT GEMSTONE AUDIT: This piece has exactly 1 center ${config.stoneType} plus exactly 4 ${fourStoneGemType} accents, for exactly 5 gemstones total. The center stone is the single focal stone. Place exactly two (2) ${fourStoneGemType} accents on the left shoulder and exactly two (2) on the right shoulder. Do not omit the center stone, add a sixth stone, or convert the four accents into a pavé row.`
    : '';
  const isSixStoneLock = accentQty === 6 && !isLimitedBracelet;
  const sixStoneGemType = structuredAccent?.gemType ?? accentInfo?.stoneType ?? 'gemstones';
  const sixStoneCut = structuredAccent?.cut ?? cutShape;
  const sixStoneAuditLock = isSixStoneLock
    ? ` STRICT GEMSTONE COUNT ENFORCEMENT: Exactly six (6) ${sixStoneCut} ${sixStoneGemType} gemstones mounted in total across the entire piece. Neither more nor less.
  - Zone 1 (Neck / Mane Crest): Exactly three (3) flush-set gemstones arranged in a clean graduated line along the curve of the neck.
  - Zone 2 (Flank / Ribcage): Exactly three (3) flush-set gemstones arranged in a clean triangular cluster under the torso.
  - HARD PROHIBITION: The eye socket must be solid sculpted metal with ZERO stones. ZERO gemstones in the eyes, mouth, paws, or tail.
  - Total visible stones must equal exactly six (6).`
    : '';
  const sixStoneNegative = isSixStoneLock ? ' 7 stones, 7 gems, seven gemstones, 8 stones, 5 stones, stone in eye, gem in eye socket, phantom stones, cluster of seven.' : '';
  const fourStoneNegative = isFourStoneLock ? ` 6 stones, 3 sapphires, 5 sapphires, fifth accent, sixth gem, extra droplet mount, phantom stones.` : '';
  const genericCountLock = accentQty > 0 && !noStone && !isFourStoneLock && !isSixStoneLock && !isLimitedBracelet && accentQty !== 3 && accentQty !== 2
    ? ` STRICT GEMSTONE AUDIT: The entire piece contains EXACTLY ${accentQty} visible gemstones total. Neither more nor less. All other mounting loops or droplet recesses from reference imagery must be sealed, filled, and finished as solid continuous metal. Zero gems in the eye socket, zero extra cluster stones. Total stone count = ${accentQty}.`
    : '';
  const genericCountNegative = accentQty > 0 && !noStone && !isFourStoneLock && !isSixStoneLock && !isLimitedBracelet && accentQty !== 3 && accentQty !== 2
    ? ` ${Array.from({ length: 12 }, (_, i) => i + 1).filter((n) => n !== accentQty).map((n) => `${n} stone${n > 1 ? 's' : ''}`).join(', ')}, cluster of gems, extra stones, phantom gems.`
    : '';
  const isPendantEarly = /pendant/i.test(config.category);
  const isPendantThreeDroplet = isPendantEarly && accentQty === 3;
  const pendantThreeDropletLock = isPendantThreeDroplet
    ? ` STRICT GEMSTONE PLACEMENT: Exactly three (3) individual ${structuredAccent?.gemType ?? accentInfo?.stoneType ?? 'Royal Ceylon Sapphires'} total. Station 1: exactly ONE standalone ${structuredAccent?.gemType ?? accentInfo?.stoneType ?? 'sapphire'} drop hanging beneath the chin. Station 2: exactly ONE standalone ${structuredAccent?.gemType ?? accentInfo?.stoneType ?? 'sapphire'} drop on the throat. Station 3: exactly ONE standalone ${structuredAccent?.gemType ?? accentInfo?.stoneType ?? 'sapphire'} drop hanging below the front ribcage/belly. DO NOT stack two stones together. Zero stones in the eye socket. Exactly 3 stones visible on the entire pendant.`
    : '';
  const pendantThreeDropletNegative = isPendantThreeDroplet ? ' 4 stones, 5 stones, double stacked stones, gem in eye socket, extra diamonds, clustered droplets.' : '';
  const isThreeStoneTotal = !noStone && accentQty === 2;
  const studySyncLock = isThreeStoneTotal && variation
    ? ` STRICT VISUAL AUDIT: Exactly three (3) ${structuredAccent?.gemType ?? accentInfo?.stoneType ?? config.stoneType} visible on the piece (1 center ${config.carat} ${cutShape} ${config.stoneType} + 2 accent ${cutShape} ${structuredAccent?.gemType ?? accentInfo?.stoneType ?? 'gemstones'}). Replicate the 3-station layout achieved in Study 01. Never drop to 2 stones.`
    : '';
  const isOddBypass = /ring/i.test(config.category) && !noStone && accentQty >= 3 && !isEven(accentQty);
  const isTrilogyLock = /ring/i.test(config.category) && !noStone && accentQty === 2;
  const trilogyNegative = isTrilogyLock ? ' 4 stones, 5 stones, 2 stones, asymmetrical stones, missing side stone, round diamonds, loose stones.' : '';
  const bypassNegative = isOddBypass ? ' trilogy ring, only 2 side stones, missing accent stones, classic 3-stone ring, round stones if emerald cut selected.' : '';
  const accentNegExtras = ` PURGE MEMORY: Remove all lingering gemstone keywords from earlier sessions — no teardrops, no dripping gems, no hanging briolettes, no pear-cut stones${cutShape !== 'Round Brilliant' ? ` unless ${cutShape} is the selected cut` : ''}. Negative prompt: extra gemstones, wrong gem count, more than ${accentQty} stones${accentQty > 0 ? `, less than ${accentQty} stones` : ''}, dangling gems, teardrop briolettes, pear cut gems${cutShape !== 'Round Brilliant' ? ' if marquise selected' : ''}, gems on band, gems on torso, empty eye sockets${structuredAccent?.placement === 'Eyes / Features' ? '' : ', stones outside target placement'}, smooth round beads, missing stones, red gems if sapphire specified, rubies where sapphires are specified, stones set on the bracelet band/cuff, stones along spine or neck mane.${threeStationNegative}${bypassNegative}${trilogyNegative}${eyeSocketNegative}${fourStoneNegative}${sixStoneNegative}${genericCountNegative}${pendantThreeDropletNegative}`;
  const accentNegative = structuredAccent
    ? ` CRITICAL COUNT ENFORCEMENT: STRICT COUNT — Exactly ${structuredAccent.count} ${structuredAccent.gemType} gemstones total. Placement target: ${structuredAccent.placement}. There must be EXACTLY ${structuredAccent.count} individual gemstone seats visible — any image with more or fewer stones is invalid.${accentNegExtras}`
    : accentInfo
      ? ` CRITICAL COUNT ENFORCEMENT: STRICT COUNT — Exactly ${accentInfo.count} ${accentInfo.stoneType} gemstones total. There must be EXACTLY ${accentInfo.count} individual gemstone seats visible — any image with more or fewer stones is invalid.${accentNegExtras}`
      : ` NO accent stones. Clean solid metal shoulders only. Negative prompt: extra gems, mismatched gem count, teardrops, dripping gems, hanging briolettes, flat 2D render, distorted anatomy, poor prongs.${accentNegExtras}`;
  const finalGemLedgerLock = structuredAccent?.accentsOnly
    ? ` FINAL GEM LEDGER — ACCENTS ONLY: Render exactly ${accentQty} ${fourStoneGemType} accent stones and zero center stones. Every visible gemstone must be ${fourStoneGemType}; do not substitute another variety.`
    : !noStone && accentQty > 0
      ? ` FINAL GEM LEDGER — CENTER PLUS ACCENTS: Render exactly 1 center ${config.stoneType} (${config.carat}, ${cutShape}) plus exactly ${accentQty} ${fourStoneGemType} accent stones, for exactly ${accentQty + 1} gemstones total. The center stone must be visually distinct from the accents and placed as the single focal stone. Never render all gemstones as ${fourStoneGemType}, never omit the center stone, and never add another stone.`
      : '';

  const isRing = /ring/i.test(config.category);
  const ringStyleDelicate = isRing && (config as { ringStyle?: string }).ringStyle === 'delicate';
  const accentSizeKey = structuredAccent?.sizeLabel?.toLowerCase() ?? '';
  const delicateAccentOversized = ringStyleDelicate && /medium|large/.test(accentSizeKey) && accentQty > 0;
  const delicateBandGuardrail = delicateAccentOversized
    ? ` DELICATE BAND GUARDRAIL: The ring shank is a delicate 4.5-6.0g band. ${structuredAccent?.sizeLabel ?? 'Medium'} accent stones require individual bezel pods or bypass flares to structurally support each setting without thinning or distorting the shank. Model each accent stone in its own reinforced bezel pod that merges organically into the bypass curve — do NOT set stones directly into the thin shank wire.`
    : '';
  const isPendant = /pendant/i.test(config.category);
  const categoryIsolationLock = isRing
    ? ` CATEGORY ISOLATION LOCK: This is a RING only. Completely strip and ignore any keywords for pendant, bail, necklace, bracelet, or cuff. Create a refined sculptural jewelry ring with an ergonomic comfort-fit bypass shank and smooth organic metal contours. Do not introduce animals, wolves, dragons, creatures, faces, heads, or figurative anatomy unless the client explicitly provides an animal reference image or names that subject in custom notes. NO pendant bail, NO flat figurine glued perpendicularly on top of a ring, smooth ergonomic contact.`
    : isPendant
      ? ` CATEGORY ISOLATION LOCK: This is a PENDANT only. Completely strip and ignore any keywords for ring, finger shank, or bracelet. Ensure a clean suspension bail is placed at the center of balance for necklace mounting.`
      : isBracelet
        ? ` CATEGORY ISOLATION LOCK: This is a BRACELET/CUFF only. Completely strip and ignore any keywords for ring, finger shank, pendant, or bail.`
        : '';
  const selectedSettingIsFluidBezel = /fluid bezel|sculptural bezel|flush bezel|minimalist bezel|bezel/i.test(motifLower);
  const settingStyleLock = selectedSettingIsFluidBezel
    ? ' SETTING STYLE LOCK: The selected setting is Sculptural Fluid Bezel. Every study must use a continuous protective bezel around the center stone and any side stones. Absolutely no prongs, claw heads, basket mounts, or 4-prong settings anywhere. Keep the bezel integrated into the sculpted metal architecture.'
    : /prong|claw/i.test(motifLower)
      ? ' SETTING STYLE LOCK: The selected setting is a precision prong setting. Keep the same prong architecture in every study; do not switch to bezel or pavé.'
      : ' SETTING STYLE LOCK: Use the selected protective setting consistently in every study; do not change the center setting between variations.';
  const creatureAccentPlacementLock = isRing && referenceImage && accentQty > 0
    ? accentQty === 2
      ? ' CREATURE ACCENT STATION LOCK: Place exactly two accent gemstones purposefully as the creature\'s left and right eye stones or as symmetrical flank stones directly beside the center setting. Never scatter gems across the torso, spine, legs, or random body texture.'
      : ' CREATURE ACCENT STATION LOCK: Place accent gemstones only at purposeful anatomical stations — eye sockets, jaw/neck stations, or balanced flank stations beside the center setting. Never scatter gems randomly across the torso, spine, legs, or tail.'
    : '';
  const ringCreatureWrap = isRing && referenceImage
    ? ` RING ANATOMY MAPPING: Build a clearly wearable circular ring, not a freestanding tabletop sculpture. The ${config.metal.label} circular comfort-fit shank must be visible as a continuous closed band around the finger axis, with the creature sculpture organically cast onto and flowing from that shank. Do NOT glue a flat silhouette or place a miniature creature on top of a ring. Keep the distinctive creature anatomy intact while anchoring its body, head, and tail into the band; the sculpture must remain one connected cast ring with a clear finger hole and realistic jewelry scale.`
    : isRing
      ? ' Ergonomic fine jewelry ring with a smooth comfort-fit circular inner shank. Low-profile silhouette designed for daily wear. Flush-seated anatomy with organic bypass wrapping that sits comfortably against the finger and adjacent knuckles. Professional goldsmith bench fabrication standard, rounded smooth contours, no sharp snagging points.'
      : '';
  const wearabilityNegative = isRing && referenceImage
    ? ' Unwearable geometry, jagged inner shank, distorted finger hole, sharp protruding micro-elements, thin protruding snake tongue, snag hazards, high-profile floating head, hollow fragile cavities, warped band, impossible casting angles, flat silhouette glued on top of band, 2D cutout creature, freestanding tabletop miniature, sculpture sitting beside a ring, creature decoupled from band, floating creature head disconnected from shank.'
    : isRing
      ? ' Unwearable geometry, jagged inner shank, distorted finger hole, sharp protruding micro-elements, thin protruding snake tongue, snag hazards, high-profile floating head, hollow fragile cavities, warped band, impossible casting angles.'
      : '';
  const visionInjection = vision && vision.primarySubject ? ` MASTER BENCH INSPECTOR OUTPUT: primarySubject=${vision.primarySubject}.${vision.benchTechnique !== 'none' ? ` benchTechnique=${vision.benchTechnique}.` : ''}` : '';
  const visionNegative = '';
  const strictCompiledPrompt = compileStrictJewelryPrompt({ ...config, referenceImageUrl: referenceImage ? 'reference' : null });

  // ---- DUAL-TRACK GATING & STATE SANITIZATION ----
  const hasCustomNotes = config.motif && config.motif.trim().length >= 3;
  const isTrackA = !referenceImage && !hasCustomNotes;
  const primaryTotalForTrack = (noStone || structuredAccent?.accentsOnly) ? 0 : 1;
  const totalStonesForTrack = primaryTotalForTrack + accentQty;
  const purgePrefix = ` FRESH STATE SANITIZATION: This is an independent render. Do NOT inherit previous custom notes, prompt strings, or subject keywords from any earlier generation.${isPendant ? ' Strip all tokens containing: ring, shank, finger, bypass band, cuff.' : isRing ? ' Strip all tokens containing: pendant, bail, necklace, cuff.' : isBracelet ? ' Strip all tokens containing: ring, finger shank, pendant, bail.' : ''}`;
  const trackADefaultLuxury = isTrackA && isPendant
    ? ` TRACK A DEFAULT LUXURY: Luxury fine jewelry pendant in solid ${config.metal.label}. Elegant, modern high-jewelry composition${totalStonesForTrack > 0 ? ` featuring ${totalStonesForTrack} ${cutShape} ${config.stoneType} stones set in protective bezel or claw mountings` : ''}. Organic teardrop drop silhouette or architectural drop bar. Flat, mirror-polished comfort back that sits completely flush against the chest. Centered, integrated cast bail.`
    : isTrackA && isRing
      ? ` TRACK A DEFAULT LUXURY: Luxury fine jewelry ring in solid ${config.metal.label}. Elegant, modern high-jewelry composition${totalStonesForTrack > 0 ? ` featuring ${totalStonesForTrack} ${cutShape} ${config.stoneType} stones set in protective bezel or claw mountings` : ''}. Ergonomic comfort-fit band with smooth polished contours.`
      : isTrackA && isBracelet
        ? ` TRACK A DEFAULT LUXURY: Luxury fine jewelry bracelet in solid ${config.metal.label}. Elegant, modern high-jewelry composition${totalStonesForTrack > 0 ? ` featuring ${totalStonesForTrack} ${cutShape} ${config.stoneType} stones set in protective bezel or claw mountings` : ''}. Ergonomic comfort-fit contoured cuff.`
        : isTrackA
          ? ` TRACK A DEFAULT LUXURY: Luxury fine jewelry ${config.category.toLowerCase()} in solid ${config.metal.label}. Elegant, modern high-jewelry composition${totalStonesForTrack > 0 ? ` featuring ${totalStonesForTrack} ${cutShape} ${config.stoneType} stones set in protective bezel or claw mountings` : ''}. Timeless, commercially wearable fine jewelry.`
          : '';
  const trackAGhostNegative = isTrackA
    ? ' wolf, animal head, monster, dragon, creature, human face, mask, cyborg, biomechanical, ring shank, finger hole, hollow band sideways, serpent, snake head, skull, heraldic chimera, fantasy beast, engraved animal, sculptured creature.'
    : '';
  const pendantBackplane = isPendant
    ? ' The reverse side is engineered flat and smooth to sit flush and stable against the collarbone without rolling or tilting.'
    : '';
  // Gate creature/anatomy-specific injections off on Track A (no reference, no notes)
  const safePositiveInjection = isTrackA ? '' : positiveInjection;
  const safeEyeSocketLock = isTrackA ? '' : eyeSocketLock;
  const safeEyeSocketCamera = isTrackA ? '' : eyeSocketCamera;
  const promptText = `STRICT DETERMINISTIC STONE LEDGER: ${strictCompiledPrompt.positive} NEGATIVE CONSTRAINTS: ${strictCompiledPrompt.negative} EXACT TOTAL STONE COUNT: ${strictCompiledPrompt.totalStoneCount}. Generate a photorealistic luxury jewelry product photograph for a bespoke atelier. Show one complete standalone ${config.category}, designed exactly from this brief: ${JSON.stringify({ category: config.category, size: config.size, metal: config.metal.label, stoneType: config.stoneType, cut: config.shape, carat: config.carat, motif: config.motif })}.${variation ? ` Create a subtle alternate aesthetic study: ${variation}.` : ''}${purgePrefix}${accentSelectionLock} PRIORITY HIERARCHY: (1) Base category and metal must match exactly. (2) Reference image provides silhouette and anatomy ONLY — never copy its gemstone type, count, cut, or metal color. (3) STRICT custom notes override all other style instructions for gemstone placement and count. (4) Preset style tags fill remaining detail. (5) Master Bench Inspector directives are authoritative for medium class, anatomy preservation, feasibility, bail, and shank ergonomics. (6) On Track A (no reference, no notes) render timeless default luxury — no animals, no creatures, no faces.${customNotesPriority}${stoneInjection}${pureSculpturalLock}${metalLustreLock}${trackADefaultLuxury}${referenceInjection}${fidelityLock}${referenceGemReplacement}${threeStationLock}${braceletStructLock}${repeatingBraceletLock}${ringCreatureWrap}${creatureAccentPlacementLock}${settingStyleLock}${delicateBandGuardrail}${categoryIsolationLock}${numericalHeader}${stoneLedger}${arrangementPrompt}${safeEyeSocketLock}${fourStoneAuditLock}${sixStoneAuditLock}${genericCountLock}${pendantThreeDropletLock}${studySyncLock}${safeEyeSocketCamera}${safePositiveInjection}${pendantBackplane}${visionInjection} Place it on a neutral dark charcoal velvet surface with a quiet museum-grade macro studio setup. Ultra-sharp focus, accurate metal reflections, clearly readable setting architecture, gallery rails, stone facets, realistic wearable scale, soft directional lighting, subtle shadow, premium editorial jewelry photography. No human hands, no fingers, no skin, no model, no mannequin, no text, no logo, no illustration, no vector art, no CGI cartoon styling, no multiple pieces.${negativeInjection}${accentNegative}${wearabilityNegative}${metalLustreNegative}${fidelityNegative}${visionNegative}${trackAGhostNegative}${repeatingBraceletNegative}${threeStoneReferenceFinalAudit}${finalGemLedgerLock}`;
  const parts: GeminiPart[] = [{ text: promptText }];
  if (referenceImage) {
    parts.push({ inlineData: { mimeType: referenceImage.mimeType, data: referenceImage.data } });
  }
  const response = await requestGemini(GEMINI_IMAGE_MODEL, {
    contents: [{ role: 'user', parts }],
    generationConfig: { responseModalities: ['TEXT', 'IMAGE'], imageConfig: { aspectRatio: '4:3' } },
  });
  const imagePart = response.candidates?.[0]?.content?.parts?.find((part) => part.inlineData?.data)?.inlineData;
  if (!imagePart) throw new Error('Gemini returned no jewelry image.');
  return `data:${imagePart.mimeType};base64,${imagePart.data}`;
};

