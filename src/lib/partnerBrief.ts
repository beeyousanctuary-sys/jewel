import type { Commission } from '@/store/commissionStore';

/** Partners see the design, the budget, and the city. Contact stays hidden until the deposit is paid. */
export const briefForPartner = (commission: Commission, isAdmin: boolean): Commission => {
  const paid = commission.deposit_status === 'secured' || commission.status === 'in_production' || commission.status === 'deposit_secured';
  if (isAdmin || paid) return commission;
  return { ...commission, client_name: 'Private client', client_phone: '', client_email: '' };
};

export const cityFromRegion = (region: string): string => region.split(' (')[0]?.trim() || region;

export const PARTNER_RESPONSE_HOURS = 4;

export type PartnerAction = 'accept' | 'unavailable' | 'question';
