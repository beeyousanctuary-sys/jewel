/**
 * All money values are integer cents in CAD.
 * Rates are basis points (750 = 7.5%).
 * Every screen that shows a fee, deposit, or balance must read it from computeBooking.
 */

export type Vertical = 'jwlr' | 'venues' | 'stone_timber';
export type PartnerFeeMode = 'remit_after_signing' | 'deducted_from_counter_balance';
export interface FeeConfig { clientBps: number; partnerBps: number; clientCapCents?: number; partnerCapCents?: number; minClientFeeCents?: number; partnerFeeMode: PartnerFeeMode; }
export const FEE_CONFIG: Record<Vertical, FeeConfig> = {
  // 7.5% client + 7.5% jeweler = 15% of the jeweler's quote (client fee minimum $60)
  jwlr: { clientBps: 750, partnerBps: 750, minClientFeeCents: 6000, partnerFeeMode: 'remit_after_signing' },
  venues: { clientBps: 600, partnerBps: 500, clientCapCents: 250000, partnerCapCents: 250000, partnerFeeMode: 'remit_after_signing' },
  // 6% homeowner + 6% builder = 12%
  stone_timber: { clientBps: 600, partnerBps: 600, partnerFeeMode: 'remit_after_signing' },
};
export interface Booking { vertical: Vertical; partnerQuoteCents: number; clientFeeCents: number; partnerFeeCents: number; clientTotalCents: number; depositCents: number; counterBalanceDueCents: number; partnerFeeToRemitCents: number; partnerNetCents: number; platformGrossCents: number; }
function fee(quoteCents: number, bps: number, capCents?: number): number { const raw = Math.round((quoteCents * bps) / 10000); return capCents !== undefined ? Math.min(raw, capCents) : raw; }
export function computeBooking(vertical: Vertical, partnerQuoteCents: number, cfg: FeeConfig = FEE_CONFIG[vertical]): Booking {
  if (!Number.isInteger(partnerQuoteCents) || partnerQuoteCents <= 0) throw new Error('partnerQuoteCents must be a positive integer (cents)');
  let clientFeeCents = fee(partnerQuoteCents, cfg.clientBps, cfg.clientCapCents);
  if (cfg.minClientFeeCents !== undefined) clientFeeCents = Math.max(clientFeeCents, cfg.minClientFeeCents);
  const partnerFeeCents = fee(partnerQuoteCents, cfg.partnerBps, cfg.partnerCapCents);
  const clientTotalCents = partnerQuoteCents + clientFeeCents;
  const deducted = cfg.partnerFeeMode === 'deducted_from_counter_balance';
  const depositCents = deducted ? clientFeeCents + partnerFeeCents : clientFeeCents;
  const counterBalanceDueCents = clientTotalCents - depositCents;
  return { vertical, partnerQuoteCents, clientFeeCents, partnerFeeCents, clientTotalCents, depositCents, counterBalanceDueCents, partnerFeeToRemitCents: deducted ? 0 : partnerFeeCents, partnerNetCents: partnerQuoteCents - partnerFeeCents, platformGrossCents: clientFeeCents + partnerFeeCents };
}
export interface Reconciliation { expected: Booking; depositDeltaCents: number; }
export function reconcileAtSigning(vertical: Vertical, depositPaidCents: number, signedPriceCents: number, cfg: FeeConfig = FEE_CONFIG[vertical]): Reconciliation { const expected = computeBooking(vertical, signedPriceCents, cfg); return { expected, depositDeltaCents: expected.depositCents - depositPaidCents }; }
export function formatCad(cents: number): string { const dollars = cents / 100; const hasCents = cents % 100 !== 0; return dollars.toLocaleString('en-CA', { style: 'currency', currency: 'CAD', minimumFractionDigits: hasCents ? 2 : 0, maximumFractionDigits: 2 }); }
