import type { Estimate, MetalOption } from '@/utils/pricing';

export type CommissionStatus = 'awaiting_review' | 'quote_received' | 'quote_sent' | 'quote_ready' | 'deposit_secured' | 'declined' | 'in_production';
export type ConsultationWindow = { id: string; label: string };
export type AccentStoneSize = 'small' | 'medium' | 'large';
export type AccentStonePlacement = 'Eyes / Features' | 'Halo / Border' | 'Pavé Band' | 'Custom Placement';
export type GemstoneArrangement = 'center-only' | 'accents-only' | 'center-and-accents';
export type AccentStoneCut = 'Round Brilliant' | 'Marquise / Teardrop' | 'Pear' | 'Baguette / Emerald Cut' | 'Princess';
export type AccentStoneConfig = {
  enabled: boolean;
  variety: string;
  size: AccentStoneSize;
  count: number;
  placement: AccentStonePlacement;
  accentsOnly: boolean;
  cut: AccentStoneCut;
};
export type RingStyle = 'delicate' | 'heavy';
export type CommissionConfig = { category: string; metal: MetalOption; stoneType: string; carat: string; budget: string; motif: string; size: string; shape: string; chainLength: string; chainStyle: string; accentStones: AccentStoneConfig; backConstruction: 'hollow' | 'solid'; gemstoneArrangement: GemstoneArrangement; ringStyle: RingStyle; includeMatchingChain: boolean };
export type Commission = {
  id: string;
  commission_id: string;
  client_name: string;
  client_phone: string;
  client_email: string;
  preferred_region: string;
  category: string;
  configuration: CommissionConfig;
  prompt: string;
  estimate: Estimate;
  render_label: string;
  generated_image: string | null;
  cad_blueprint_image: string | null;
  reference_image: string | null;
  status: CommissionStatus;
  bench_notes: string;
  bench_amount: number | null;
  jeweler_platform_fee: number | null;
  client_platform_fee: number | null;
  base_price: number | null;
  platform_fee: number | null;
  total_quote: number | null;
  consultation_windows: ConsultationWindow[];
  selected_window: string | null;
  deposit_status: string;
  deposit_amount: number;
  production_ledger_amount: number;
  jeweler_name: string | null;
  jeweler_craftsman: string | null;
  jeweler_address: string | null;
  jeweler_phone: string | null;
  deposit_paid_timestamp: string | null;
  created_at: string;
  updated_at: string;
};

export type LeadStatus = 'pending_review' | 'quote_received' | 'quote_sent' | 'quote_ready' | 'deposit_secured' | 'declined' | 'in_production';
export type Lead = {
  id: string;
  timestamp: string;
  clientName: string;
  clientPhone: string;
  clientEmail: string;
  region: string;
  status: LeadStatus;
  imageUrl: string | null;
  cadBlueprintUrl: string | null;
  specs: { category: string; metal: string; stone: string; cut: string; carat: string; notes: string };
  breakdown: { metalCost: number; stoneCost: number; cadFee: number; benchLabor: number; sculpturalFee: number; totalRetail: number };
  jewelerNetQuote: number | null;
  availableSlots: ConsultationWindow[];
  commission: Commission;
};

export type LeadInput = Omit<Lead, 'id' | 'timestamp' | 'commission'> & { id?: string; timestamp?: string; commission: Commission };

export const commissionStorageKey = 'jewelr_active_commission';
export const activeIdStorageKey = 'jewelr_active_id';
export const leadsStorageKey = 'jewelr_leads';
export const allLeadsStorageKey = 'jewelr_leads_master';
export const commissionsStorageKey = 'jwlr_commissions_data';
const legacyCommissionsStorageKeys = ['jwlr_active_commissions', 'jewelr_commissions'];
export const commissionUpdatedEvent = 'commission-state-change';
const legacyLeadsStorageKey = 'jewelr_all_leads';
const leadsChangedEvent = 'jewelr_leads_changed';

const commissionByIdKey = (id: string): string => `jewelr_commission_${id}`;

const commissionStatusPriority: Record<CommissionStatus, number> = {
  awaiting_review: 1,
  declined: 2,
  quote_received: 3,
  quote_sent: 3,
  quote_ready: 3,
  deposit_secured: 4,
  in_production: 5,
};

const isNewerCommission = (commission: Commission, existing: Commission): boolean => {
  const priorityDifference = commissionStatusPriority[commission.status] - commissionStatusPriority[existing.status];
  if (priorityDifference !== 0) return priorityDifference > 0;
  return commission.updated_at >= existing.updated_at;
};

export const readLocalCommission = (): Commission | null => {
  const activeId = window.localStorage.getItem(activeIdStorageKey);
  if (activeId) {
    const active = readLocalCommissions().find((commission) => commission.commission_id === activeId);
    if (active) return active;
  }
  const raw = window.localStorage.getItem(commissionStorageKey);
  if (!raw) return null;
  try { return JSON.parse(raw) as Commission; } catch { return null; }
};
export const writeLocalCommission = (commission: Commission): void => {
  const commissions = readLocalCommissions().filter((item) => item.commission_id !== commission.commission_id);
  commissions.unshift(commission);
  window.localStorage.setItem(commissionsStorageKey, JSON.stringify(commissions));
  window.localStorage.setItem(commissionStorageKey, JSON.stringify(commission));
  window.localStorage.setItem(activeIdStorageKey, commission.commission_id);
  window.localStorage.setItem(commissionByIdKey(commission.commission_id), JSON.stringify(commission));
  window.dispatchEvent(new Event(commissionUpdatedEvent));
};

export const readLocalCommissions = (): Commission[] => {
  const byId = new Map<string, Commission>();
  const addLatest = (commission: Commission): void => {
    const existing = byId.get(commission.commission_id);
    if (!existing || isNewerCommission(commission, existing)) byId.set(commission.commission_id, commission);
  };
  const rawSources = [window.localStorage.getItem(commissionsStorageKey), ...legacyCommissionsStorageKeys.map((key) => window.localStorage.getItem(key))];
  for (const raw of rawSources) {
    if (!raw) continue;
    try {
      for (const commission of JSON.parse(raw) as Commission[]) addLatest(commission);
    } catch { /* ignore */ }
  }
  for (const lead of readAllLeads()) addLatest(leadToCommission(lead));
  for (const commissionId of Array.from(byId.keys())) {
    const directRaw = window.localStorage.getItem(commissionByIdKey(commissionId));
    if (!directRaw) continue;
    try {
      const directCommission = JSON.parse(directRaw) as Commission;
      if (directCommission.commission_id === commissionId && isNewerCommission(directCommission, byId.get(commissionId) as Commission)) byId.set(commissionId, directCommission);
    } catch { /* ignore */ }
  }
  return Array.from(byId.values());
};
export const readCommissionById = (id: string): Commission | null => {
  const raw = window.localStorage.getItem(commissionByIdKey(id));
  if (!raw) return null;
  try { return JSON.parse(raw) as Commission; } catch { return null; }
};
export const readActiveCommissionId = (): string | null => window.localStorage.getItem(activeIdStorageKey);
export const makeCommissionId = (): string => `JW-${Math.floor(1000 + Math.random() * 9000)}`;
export const formatCommissionId = (raw: string): string => {
  const trimmed = raw.trim().toUpperCase();
  if (/^JW-?\d{4}$/i.test(trimmed)) return trimmed.startsWith('JW-') ? trimmed : `JW-${trimmed.slice(2)}`;
  return trimmed;
};
export const jewelerPlatformFeeFor = (benchAmount: number): number => Math.round(benchAmount * 0.07 * 100) / 100;
export const clientPlatformFeeFor = (basePrice: number): number => Math.round(basePrice * 0.07 * 100) / 100;
export const platformFeeFor = (amount: number): number => Math.round(amount * 0.14 * 100) / 100;
export const totalOnlineDepositFor = (benchQuote: number): number => Math.round(benchQuote * 0.14 * 100) / 100;
export const depositFor = (totalQuote: number): number => totalOnlineDepositFor(totalQuote);
export const bookingDepositFor = (atelierQuote: number): number => totalOnlineDepositFor(atelierQuote);
export const defaultAccentStones: AccentStoneConfig = { enabled: false, variety: 'Royal Ceylon Sapphire', size: 'medium', count: 2, placement: 'Custom Placement', accentsOnly: false, cut: 'Round Brilliant' };
export const defaultGemstoneArrangement: GemstoneArrangement = 'center-and-accents';
export const defaultBackConstruction: 'hollow' | 'solid' = 'hollow';
export const defaultRingStyle: RingStyle = 'delicate';

export const readAllLeads = (): Lead[] => {
  const raw = window.localStorage.getItem(allLeadsStorageKey);
  const legacyRaw = window.localStorage.getItem(legacyLeadsStorageKey);
  let leads: Lead[] = [];
  if (raw) { try { leads = JSON.parse(raw) as Lead[]; } catch { /* ignore */ } }
  if (leads.length === 0 && legacyRaw) {
    try {
      const legacy = JSON.parse(legacyRaw) as Lead[];
      if (legacy.length > 0) {
        leads = legacy;
        window.localStorage.setItem(allLeadsStorageKey, JSON.stringify(legacy));
      }
    } catch { /* ignore */ }
  }
  return leads;
};

const notifyLeadsChanged = (): void => { window.dispatchEvent(new Event(leadsChangedEvent)); };

export const dispatchNewLead = (leadData: LeadInput): Lead => {
  const lead: Lead = {
    ...leadData,
    id: leadData.id ?? makeCommissionId(),
    timestamp: leadData.timestamp ?? new Date().toISOString(),
  };
  const leads = readAllLeads().filter((item) => item.id !== lead.id);
  leads.unshift(lead);
  const serialized = JSON.stringify(leads);
  window.localStorage.setItem(allLeadsStorageKey, serialized);
  window.localStorage.setItem(legacyLeadsStorageKey, serialized);
  window.localStorage.setItem(`jewelr_lead_${lead.id}`, JSON.stringify(lead));
  window.localStorage.setItem(activeIdStorageKey, lead.id);
  window.localStorage.setItem(commissionStorageKey, JSON.stringify(lead.commission));
  notifyLeadsChanged();
  return lead;
};

export const updateLead = (lead: Lead): void => {
  const leads = readAllLeads().map((item) => item.id === lead.id ? lead : item);
  const serialized = JSON.stringify(leads);
  window.localStorage.setItem(allLeadsStorageKey, serialized);
  window.localStorage.setItem(legacyLeadsStorageKey, serialized);
  window.localStorage.setItem(`jewelr_lead_${lead.id}`, JSON.stringify(lead));
  writeLocalCommission(lead.commission);
  notifyLeadsChanged();
};

export const subscribeToLeads = (listener: () => void): (() => void) => {
  const onStorage = (event: StorageEvent): void => { if (event.key === allLeadsStorageKey) { listener(); } };
  window.addEventListener(leadsChangedEvent, listener);
  window.addEventListener('storage', onStorage);
  return () => { window.removeEventListener(leadsChangedEvent, listener); window.removeEventListener('storage', onStorage); };
};

export const isQuoteReceived = (status: CommissionStatus | LeadStatus): boolean => status === 'quote_received' || status === 'quote_sent' || status === 'quote_ready';

export const commissionToLead = (commission: Commission): Lead => {
  const linesTotal = commission.estimate.metalRetail + commission.estimate.stoneRetail + commission.estimate.cadFee + commission.estimate.benchLabor + commission.estimate.settingFee + commission.estimate.sculpturalFee + commission.estimate.accentStoneFee;
  return {
    id: commission.commission_id,
    timestamp: commission.created_at,
    clientName: commission.client_name,
    clientPhone: commission.client_phone,
    clientEmail: commission.client_email,
    region: commission.preferred_region,
    status: commission.status === 'awaiting_review' ? 'pending_review' : commission.status,
    imageUrl: commission.generated_image,
    cadBlueprintUrl: commission.cad_blueprint_image,
    specs: { category: commission.category, metal: commission.configuration.metal.label, stone: commission.configuration.stoneType, cut: commission.configuration.shape, carat: commission.configuration.carat, notes: commission.prompt },
    breakdown: { metalCost: commission.estimate.metalRetail, stoneCost: commission.estimate.stoneRetail, cadFee: commission.estimate.cadFee, benchLabor: commission.estimate.benchLabor + commission.estimate.settingFee, sculpturalFee: commission.estimate.sculpturalFee + commission.estimate.accentStoneFee, totalRetail: linesTotal },
    jewelerNetQuote: commission.bench_amount,
    availableSlots: commission.consultation_windows,
    commission,
  };
};

export const leadToCommission = (lead: Lead): Commission => ({ ...lead.commission, status: lead.status === 'pending_review' ? 'awaiting_review' : lead.status, bench_amount: lead.jewelerNetQuote, consultation_windows: lead.availableSlots });

export const readLocalLeads = (): Commission[] => readAllLeads().map(leadToCommission);
export const appendLocalLead = (commission: Commission): void => { dispatchNewLead(commissionToLead(commission)); };

export const getLeadById = (id: string): Lead | null => readAllLeads().find((lead) => lead.id === id) ?? null;

export const getLeadByIdWithFallback = (id: string): Lead | null => {
  const normalized = id.trim().toUpperCase();
  try {
    // 1. Master leads array
    const masterRaw = window.localStorage.getItem(allLeadsStorageKey);
    if (masterRaw) {
      const masterList = JSON.parse(masterRaw) as Lead[];
      const found = masterList.find((item) => item.id === normalized);
      if (found) return found;
    }
    // 2. Legacy all_leads array
    const legacyRaw = window.localStorage.getItem(legacyLeadsStorageKey);
    if (legacyRaw) {
      const legacyList = JSON.parse(legacyRaw) as Lead[];
      const found = legacyList.find((item) => item.id === normalized);
      if (found) return found;
    }
    // 3. Per-lead storage key
    const perLeadRaw = window.localStorage.getItem(`jewelr_lead_${normalized}`);
    if (perLeadRaw) {
      const parsed = JSON.parse(perLeadRaw) as Lead;
      if (parsed && parsed.id === normalized) return parsed;
    }
    // 4. Per-commission storage key
    const directRaw = window.localStorage.getItem(`jewelr_commission_${normalized}`);
    if (directRaw) {
      const commission = JSON.parse(directRaw) as Commission;
      if (commission && commission.commission_id === normalized) return commissionToLead(commission);
    }
    // 5. Active commission in session
    const activeRaw = window.localStorage.getItem(commissionStorageKey);
    if (activeRaw) {
      const active = JSON.parse(activeRaw) as Commission;
      if (active && (active.commission_id === normalized || !normalized)) return commissionToLead(active);
    }
  } catch (e) {
    console.error('Lead lookup error:', e);
  }
  return null;
};

export const makeLead = (commission: Commission): Lead => commissionToLead(commission);
