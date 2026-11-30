import { computeBooking, reconcileAtSigning, FEE_CONFIG } from '../src/utils/commissionMath';
import { decideRender, addCreditPack } from '../src/utils/renderQuota';
import { briefForPartner } from '../src/lib/partnerBrief';
import { calculateEstimate, autoLockedTier, belowProjectFloor, MIN_PROJECT_FLOOR_CENTS, atelierMetals, BASELINE_SPOT_CAD_PER_OZ, type MetalOption } from '../src/utils/pricing';
import { acceptWeeklySpot, plausibleSpot } from '../src/utils/metalSpots';
import { stoneFaceMm } from '../src/utils/stoneScale';
import { compileStrictJewelryPrompt } from '../src/utils/promptCompiler';
import { defaultAccentStones, type Commission } from '../src/store/commissionStore';

const assert = (label: string, actual: unknown, expected: unknown) => {
  if (actual !== expected) throw new Error(`${label}: expected ${expected}, got ${actual}`);
};

const thousand = computeBooking('jwlr', 100_000);
assert('1000 client', thousand.clientFeeCents, 7_500);
assert('1000 partner', thousand.partnerFeeCents, 7_500);
assert('1000 total', thousand.clientTotalCents, 107_500);
assert('1000 deposit', thousand.depositCents, 7_500);
assert('1000 counter', thousand.counterBalanceDueCents, 100_000);
assert('1000 net', thousand.partnerNetCents, 92_500);
assert('1000 gross', thousand.platformGrossCents, 15_000);

const nine = computeBooking('jwlr', 90_000);
assert('900 client', nine.clientFeeCents, 6_750);
assert('900 partner', nine.partnerFeeCents, 6_750);
assert('900 total', nine.clientTotalCents, 96_750);
assert('900 deposit', nine.depositCents, 6_750);
assert('900 counter', nine.counterBalanceDueCents, 90_000);
assert('900 net', nine.partnerNetCents, 83_250);
assert('900 gross', nine.platformGrossCents, 13_500);

const five = computeBooking('jwlr', 50_000);
assert('500 client', five.clientFeeCents, 6_000);
assert('500 partner', five.partnerFeeCents, 3_750);
assert('500 total', five.clientTotalCents, 56_000);
assert('500 deposit', five.depositCents, 6_000);
assert('500 counter', five.counterBalanceDueCents, 50_000);
assert('500 net', five.partnerNetCents, 46_250);
assert('500 gross', five.platformGrossCents, 9_750);
assert('mode', FEE_CONFIG.jwlr.partnerFeeMode, 'remit_after_signing');

const recon = reconcileAtSigning('jwlr', 6_000, 50_000);
assert('reconcile delta', recon.depositDeltaCents, 0);

const alloy = (label: string): MetalOption => {
  const found = atelierMetals.find((metal) => metal.label === label);
  if (!found) throw new Error(`missing alloy ${label}`);
  return found;
};

const within = (actual: number, target: number): boolean => Math.abs(actual - target) / target <= 0.02;

const gold = calculateEstimate({
  category: 'Ring',
  metal: alloy('14k Yellow Gold'),
  stoneType: 'None (Solid Metalwork / No Gemstones)',
  carat: '0.5 ct',
  budget: 'Under $2,500 CAD',
  motif: 'hand-carved relief',
  size: '8.5',
  gemstoneArrangement: 'accents-only',
  ringStyle: 'heavy',
  backConstruction: 'hollow',
  accentStones: { ...defaultAccentStones, enabled: true, count: 2, variety: 'Royal Ceylon Sapphire', size: 'medium' },
});
const silver = calculateEstimate({
  category: 'Ring',
  metal: alloy('925 Sterling Silver'),
  stoneType: 'None (Solid Metalwork / No Gemstones)',
  carat: '0.5 ct',
  budget: 'Under $2,500 CAD',
  motif: '',
  size: '7.0',
  gemstoneArrangement: 'center-only',
  ringStyle: 'delicate',
  backConstruction: 'hollow',
  accentStones: { ...defaultAccentStones, enabled: false, count: 0 },
});

assert('gold accents', gold.accentStoneFee, 170);
assert('gold relief', gold.sculpturalFee, 150);
assert('gold floor', within(gold.total, 2478), true);
assert('gold ceiling', within(gold.maxEstimate, 3172), true);
assert('gold ceiling rule', gold.maxEstimate, Math.round(gold.total * 1.28));
assert('gold tier', autoLockedTier(gold.total).name, 'Essential Bespoke');
assert('silver floor', within(silver.total, 480), true);
assert('silver ceiling', within(silver.maxEstimate, 614), true);
assert('silver ceiling rule', silver.maxEstimate, Math.round(silver.total * 1.28));
assert('silver above minimum', belowProjectFloor(silver.total), false);
assert('minimum cents', MIN_PROJECT_FLOOR_CENTS, 45000);

const goldHigher = calculateEstimate({
  category: 'Ring',
  metal: alloy('14k Yellow Gold'),
  stoneType: 'None (Solid Metalwork / No Gemstones)',
  carat: '0.5 ct',
  budget: 'Under $2,500 CAD',
  motif: 'hand-carved relief',
  size: '8.5',
  gemstoneArrangement: 'accents-only',
  ringStyle: 'heavy',
  backConstruction: 'hollow',
  accentStones: { ...defaultAccentStones, enabled: true, count: 2, variety: 'Royal Ceylon Sapphire', size: 'medium' },
}, { XAU: BASELINE_SPOT_CAD_PER_OZ.XAU * 1.1 });
assert('gold plus 10% still a ring', goldHigher.total > gold.total, true);
assert('gold plus 10% is not the whole floor', goldHigher.total < Math.round(gold.total * 1.1), true);
assert('gold plus 10% ceiling', goldHigher.maxEstimate, Math.round(goldHigher.total * 1.28));
assert('labour not indexed', goldHigher.benchLabor, gold.benchLabor);
assert('cad not indexed', goldHigher.cadFee, gold.cadFee);
assert('stones not indexed', goldHigher.accentStoneFee, gold.accentStoneFee);
assert('relief not indexed', goldHigher.sculpturalFee, gold.sculpturalFee);
assert('melt indexed', goldHigher.metalRetail > gold.metalRetail, true);
const silverBesideGold = calculateEstimate({
  category: 'Ring',
  metal: alloy('925 Sterling Silver'),
  stoneType: 'None (Solid Metalwork / No Gemstones)',
  carat: '0.5 ct',
  budget: 'Under $2,500 CAD',
  motif: '',
  size: '7.0',
  gemstoneArrangement: 'center-only',
  ringStyle: 'delicate',
  backConstruction: 'hollow',
  accentStones: { ...defaultAccentStones, enabled: false, count: 0 },
}, { XAU: BASELINE_SPOT_CAD_PER_OZ.XAU * 1.1 });
assert('silver ignores a gold print', silverBesideGold.total, silver.total);
const goldFallback = calculateEstimate({
  category: 'Ring',
  metal: alloy('14k Yellow Gold'),
  stoneType: 'None (Solid Metalwork / No Gemstones)',
  carat: '0.5 ct',
  budget: 'Under $2,500 CAD',
  motif: 'hand-carved relief',
  size: '8.5',
  gemstoneArrangement: 'accents-only',
  ringStyle: 'heavy',
  backConstruction: 'hollow',
  accentStones: { ...defaultAccentStones, enabled: true, count: 2, variety: 'Royal Ceylon Sapphire', size: 'medium' },
}, { XAU: 0 });
assert('bad print falls back', goldFallback.total, gold.total);
assert('first week accepted', acceptWeeklySpot(null, 5200), true);
assert('ten percent week accepted', acceptWeeklySpot(5000, 5500), true);
assert('quarter move kept', acceptWeeklySpot(5000, 6250), true);
assert('large move rejected', acceptWeeklySpot(5000, 6300), false);
assert('implausible gold rejected', plausibleSpot('XAU', 50), false);

assert('0.5 ct round mm', stoneFaceMm('Round Brilliant', 0.5).lengthMm, 5.2);
assert('1 ct round mm', stoneFaceMm('Round', 1).lengthMm, 6.5);
assert('2 ct round mm', stoneFaceMm('Round Brilliant', 2).lengthMm, 8.2);
const scalePrompt = (carat: string) => compileStrictJewelryPrompt({
  category: 'Ring',
  metal: alloy('14k Yellow Gold'),
  stoneType: 'Lab-Grown Diamond',
  carat,
  budget: 'Under $2,500 CAD',
  motif: '',
  size: '7.0',
  shape: 'Round Brilliant',
  gemstoneArrangement: 'center-and-accents',
  ringStyle: 'delicate',
  accentStones: { ...defaultAccentStones, enabled: true, count: 2, size: 'medium', variety: 'Royal Ceylon Sapphire' },
});
for (const [carat, mm] of [['0.5 ct', '5.2'], ['1.0 ct', '6.5'], ['2.0 ct', '8.2']] as const) {
  const compiled = scalePrompt(carat);
  if (!compiled.positive.includes(`${mm} mm across`)) throw new Error(`${carat} prompt missing ${mm} mm`);
  if (!compiled.positive.includes('times the band width')) throw new Error(`${carat} prompt missing the band ratio`);
  if (!compiled.positive.includes('delicate band 1.8 mm wide')) throw new Error(`${carat} prompt missing the band width`);
  if (!compiled.positive.includes('each 2.4 mm')) throw new Error(`${carat} prompt missing accent millimetres`);
  if (!compiled.positive.includes('clearly smaller than the center stone')) throw new Error(`${carat} prompt missing the accent comparison`);
  if (!compiled.negative.includes('oversized center stone')) throw new Error(`${carat} negative missing the scale ban`);
}
const halfPrompt = scalePrompt('0.5 ct').positive;
const onePrompt = scalePrompt('1.0 ct').positive;

const piece = (label: string, input: Parameters<typeof calculateEstimate>[0]) => {
  const estimate = calculateEstimate(input);
  return { label, floor: estimate.total, ceiling: estimate.maxEstimate, tier: autoLockedTier(estimate.total).name };
};
const none = 'None (Solid Metalwork / No Gemstones)';
const quiet = { ...defaultAccentStones, enabled: false, count: 0 };
const representative = [
  piece('925 delicate band', { category: 'Ring', metal: alloy('925 Sterling Silver'), stoneType: none, carat: '0.5 ct', budget: 'Under $2,500 CAD', motif: '', size: '7.0', gemstoneArrangement: 'center-only', ringStyle: 'delicate', backConstruction: 'hollow', accentStones: quiet }),
  piece('14k hollow sculptural', { category: 'Ring', metal: alloy('14k Yellow Gold'), stoneType: none, carat: '0.5 ct', budget: 'Under $2,500 CAD', motif: 'hand-carved relief', size: '8.5', gemstoneArrangement: 'accents-only', ringStyle: 'heavy', backConstruction: 'hollow', accentStones: { ...defaultAccentStones, enabled: true, count: 2, variety: 'Royal Ceylon Sapphire', size: 'medium' } }),
  piece('14k 1ct lab solitaire', { category: 'Ring', metal: alloy('14k Yellow Gold'), stoneType: 'Lab-Grown Diamond', carat: '1.0 ct', budget: 'Under $2,500 CAD', motif: '', size: '7.0', gemstoneArrangement: 'center-only', ringStyle: 'delicate', backConstruction: 'hollow', accentStones: quiet }),
  piece('14k 1ct natural solitaire', { category: 'Ring', metal: alloy('14k Yellow Gold'), stoneType: 'Natural Mined Diamond', carat: '1.0 ct', budget: 'Under $2,500 CAD', motif: '', size: '7.0', gemstoneArrangement: 'center-only', ringStyle: 'delicate', backConstruction: 'hollow', accentStones: quiet }),
  piece('18k hollow sculptural', { category: 'Ring', metal: alloy('18k Yellow Gold'), stoneType: none, carat: '0.5 ct', budget: 'Under $2,500 CAD', motif: 'hand-carved relief', size: '8.5', gemstoneArrangement: 'accents-only', ringStyle: 'heavy', backConstruction: 'hollow', accentStones: { ...defaultAccentStones, enabled: true, count: 2, variety: 'Royal Ceylon Sapphire', size: 'medium' } }),
  piece('platinum hollow sculptural', { category: 'Ring', metal: alloy('950 Platinum'), stoneType: none, carat: '0.5 ct', budget: 'Under $2,500 CAD', motif: 'hand-carved relief', size: '8.5', gemstoneArrangement: 'accents-only', ringStyle: 'heavy', backConstruction: 'hollow', accentStones: { ...defaultAccentStones, enabled: true, count: 2, variety: 'Royal Ceylon Sapphire', size: 'medium' } }),
  piece('14k classic pendant, 1ct lab', { category: 'Pendant / Medallion', metal: alloy('14k Yellow Gold'), stoneType: 'Lab-Grown Diamond', carat: '1.0 ct', budget: 'Under $2,500 CAD', motif: '', size: 'Classic · 2.5cm', gemstoneArrangement: 'center-only', ringStyle: 'delicate', backConstruction: 'hollow', accentStones: quiet }),
  piece('925 petite pendant', { category: 'Pendant / Medallion', metal: alloy('925 Sterling Silver'), stoneType: none, carat: '0.5 ct', budget: 'Under $2,500 CAD', motif: '', size: 'Petite · 1.8cm', gemstoneArrangement: 'center-only', ringStyle: 'delicate', backConstruction: 'hollow', accentStones: quiet }),
];
assert('samples ordered inside the table', gold.total < representative.find((row) => row.label.startsWith('18k'))!.floor, true);
assert('platinum above 18k sculptural', representative[5].floor > representative[4].floor, true);

const masked = briefForPartner({
  client_name: 'Ada', client_phone: '2505550100', client_email: 'ada@example.com',
  deposit_status: 'awaiting_deposit', status: 'quote_received',
} as Commission, false);
assert('name hidden', masked.client_name, 'Private client');
assert('phone hidden', masked.client_phone, '');
assert('email hidden', masked.client_email, '');
const revealed = briefForPartner({ ...masked, client_name: 'Ada', client_phone: '2505550100', client_email: 'ada@example.com', deposit_status: 'secured' } as Commission, false);
assert('name after deposit', revealed.client_name, 'Ada');

const cleared = decideRender({ freeUsed: 3, creditsRemaining: 0, sessionId: 'server-owned', redesignsUsed: 0 }, false);
assert('storage clear does not mint renders', cleared.ok, false);
const packed = decideRender(addCreditPack({ freeUsed: 3, creditsRemaining: 0, sessionId: 'server-owned', redesignsUsed: 0 }), false);
assert('pack adds a render', packed.ok, true);

console.log(JSON.stringify({
  gold: { floor: gold.total, ceiling: gold.maxEstimate, tier: autoLockedTier(gold.total).name, accents: gold.accentStoneFee, relief: gold.sculpturalFee },
  goldPlus10: { floor: goldHigher.total, ceiling: goldHigher.maxEstimate, metal: goldHigher.metalRetail, baselineMetal: gold.metalRetail },
  silver: { floor: silver.total, ceiling: silver.maxEstimate, tier: autoLockedTier(silver.total).name },
  representative,
  promptHalf: halfPrompt.match(/Center stone:[^.]*\.[^.]*\.[^.]*\./)?.[0] ?? halfPrompt,
  promptOne: onePrompt.match(/Center stone:[^.]*\.[^.]*\.[^.]*\./)?.[0] ?? onePrompt,
}, null, 2));
console.log('acceptance checks passed');
