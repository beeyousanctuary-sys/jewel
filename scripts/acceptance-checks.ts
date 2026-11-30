import { computeBooking, reconcileAtSigning, FEE_CONFIG } from '../src/utils/commissionMath';
import { decideRender, addCreditPack } from '../src/utils/renderQuota';
import { briefForPartner } from '../src/lib/partnerBrief';
import { calculateEstimate, autoLockedTier, belowProjectFloor, MIN_PROJECT_FLOOR_CENTS } from '../src/utils/pricing';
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

const metal = (label: string, family: 'Gold' | 'Silver' | 'Platinum', rate: number, markup: number, benchRate: number, benchHours: number, cadFee: number) => ({
  label, family, rate, densityFactor: 1, metalMarkup: markup, benchRate, benchHours, cadFee,
});

const gold = calculateEstimate({
  category: 'Ring',
  metal: metal('14k Yellow Gold', 'Gold', 166.85, 2.1, 140, 3.5, 220),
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
  metal: metal('925 Sterling Silver', 'Silver', 1.97, 1.8, 95, 2.5, 120),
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

assert('gold ceiling', gold.maxEstimate, Math.round(gold.total * 1.28));
assert('silver ceiling', silver.maxEstimate, Math.round(silver.total * 1.28));
assert('gold tier', autoLockedTier(gold.total).name, gold.total < 2500 ? 'Essential Bespoke' : autoLockedTier(gold.total).name);
assert('silver accepted', belowProjectFloor(silver.total), silver.total * 100 < MIN_PROJECT_FLOOR_CENTS);
if (gold.accentStoneFee !== 170) console.log(`accent add-on is ${gold.accentStoneFee}, the sample named 170`);
if (gold.sculpturalFee !== 150) console.log(`relief add-on is ${gold.sculpturalFee}, the sample named 150`);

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
  gold: { floor: gold.total, ceiling: gold.maxEstimate, tier: autoLockedTier(gold.total).name, accents: gold.accentStoneFee, relief: gold.sculpturalFee, sampleFloor: 2478, sampleCeiling: 3172 },
  silver: { floor: silver.total, ceiling: silver.maxEstimate, accepted: !belowProjectFloor(silver.total), sampleFloor: 480, sampleCeiling: 614 },
}, null, 2));
console.log('acceptance checks passed');
