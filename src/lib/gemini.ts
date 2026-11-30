import { GEMINI_AUDIT_MODEL, GEMINI_IMAGE_MODEL, getGeminiApiKey } from '@/config/gemini';
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase';
import type { Estimate, PricingInput } from '@/utils/pricing';
import { formatCad, getBudgetLimit, getBudgetMin } from '@/utils/pricing';
import { compileStrictJewelryPrompt } from '@/utils/promptCompiler';

const endpoint = (model: string) => `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(getGeminiApiKey())}`;

type GeminiInline = { mimeType?: string; mime_type?: string; data?: string };
type GeminiPart = { text?: string; inlineData?: GeminiInline; inline_data?: GeminiInline };
type GeminiResponse = { promptFeedback?: { blockReason?: string }; candidates?: Array<{ content?: { parts?: GeminiPart[] } }> };

const readInlineImage = (response: GeminiResponse): string | null => {
  const parts = response.candidates?.[0]?.content?.parts ?? [];
  for (let index = parts.length - 1; index >= 0; index -= 1) {
    const inline = parts[index]?.inlineData ?? parts[index]?.inline_data;
    if (!inline?.data) continue;
    const mime = inline.mimeType || inline.mime_type || 'image/png';
    return `data:${mime};base64,${inline.data}`;
  }
  return null;
};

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
  const isRing = /ring/i.test(config.category);
  const fallback: VisionAnalysis = {
    primarySubject: '',
    benchTechnique: isRing ? 'curved bypass ring' : 'high-relief sculptural casting',
    gemstoneMapping: '',
    sanitizedPositivePrompt: '',
    strictNegativePrompt: '',
  };
  if (!referenceImage) return fallback;

  const instruction = `Describe only the physical subject in this reference image so a jeweler can preserve its silhouette. Return JSON with "primarySubject" (one sentence: what the object is and its pose) and "benchTechnique" (one of "deep bas-relief medallion", "die-struck impression", "curved bypass ring", "high-relief sculptural casting", "none"). Do not mention gemstone counts, metal colors, or a photography prompt. The finished piece category is ${config.category}.`;
  const parts: GeminiPart[] = [{ text: instruction }, { inlineData: { mimeType: referenceImage.mimeType, data: referenceImage.data } }];
  try {
    const response = await requestGemini(GEMINI_AUDIT_MODEL, {
      contents: [{ role: 'user', parts }],
      generationConfig: { temperature: 0.2, responseMimeType: 'application/json' },
    });
    return sanitizeVision(parseVisionJson(readText(response)), fallback);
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

export const canRenderConcepts = (): boolean => isSupabaseConfigured || Boolean(getGeminiApiKey());

const renderThroughStudio = async (promptText: string, isRedesign: boolean): Promise<string | null> => {
  const client = getSupabase();
  if (!client || !isSupabaseConfigured) return null;
  const { data, error } = await client.functions.invoke('render-concept', { body: { prompt: promptText, isRedesign } });
  if (error) {
    const message = error.message || '';
    if (/credits_required|402/i.test(message)) throw new Error('The three free concept renders are used. A $10 CAD credit pack adds 15 more.');
    if (/redesign_limit/i.test(message)) throw new Error('This design session already has its three redesigns.');
    throw new Error(message || 'The studio could not make this concept render.');
  }
  const image = (data as { image?: string } | null)?.image;
  if (!image) throw new Error('The studio returned no concept render.');
  return image;
};

export const generateJewelryConcept = async (config: PricingInput & { size: string; shape: string }, referenceImage?: { mimeType: string; data: string } | null, variation = '', vision?: VisionAnalysis | null): Promise<string> => {
  const compiled = compileStrictJewelryPrompt({
    ...config,
    referenceImageUrl: referenceImage ? 'attached' : null,
    referenceSubject: vision?.primarySubject?.trim() || null,
  });
  const samePiece = variation
    ? ` This is another photograph of that same piece. Change only the light: ${variation}. Do not change the camera, the crop, the pose, the metal, the category, the subject, the stone types, the stone count, or the stone scale.`
    : '';
  const promptText = `${compiled.positive}${samePiece} Avoid: ${compiled.negative}.`;
  const hosted = await renderThroughStudio(promptText, Boolean(variation));
  if (hosted) return hosted;
  if (!getGeminiApiKey()) throw new Error('Concept renders run on the studio server. Add Supabase and the render-concept function, or set VITE_GEMINI_API_KEY for a local preview. A local key does not enforce the free-render limit.');
  const parts: GeminiPart[] = [{ text: promptText }];
  if (referenceImage) parts.push({ inlineData: { mimeType: referenceImage.mimeType, data: referenceImage.data } });
  const response = await requestGemini(GEMINI_IMAGE_MODEL, {
    contents: [{ role: 'user', parts }],
    generationConfig: { responseModalities: ['TEXT', 'IMAGE'], imageConfig: { aspectRatio: '4:3' } },
  });
  const image = readInlineImage(response);
  if (!image) {
    const reason = response.promptFeedback?.blockReason;
    throw new Error(reason ? `The atelier could not render this brief (${reason}). Adjust the notes and try again.` : 'Gemini returned no jewelry image.');
  }
  return image;
};
