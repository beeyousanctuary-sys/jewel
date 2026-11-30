import { getSupabase, isSupabaseConfigured } from '@/lib/supabase';
import {
  jewelerPlatformFeeFor,
  type Commission,
  type CommissionConfig,
  type CommissionStatus,
  type ConsultationWindow,
} from '@/store/commissionStore';
import type { Estimate } from '@/utils/pricing';

const IMAGE_LIMIT = 900_000;

const commissionStatuses: CommissionStatus[] = [
  'awaiting_review',
  'quote_received',
  'quote_sent',
  'quote_ready',
  'deposit_secured',
  'declined',
  'in_production',
];

export type SyncResult =
  | { ok: true; warning?: string }
  | { ok: false; reason: string; skipped?: boolean };

type LeadRow = {
  id: string;
  commission_id: string | null;
  client_name: string | null;
  client_phone: string | null;
  client_email: string | null;
  preferred_region: string | null;
  category: string | null;
  configuration: unknown;
  prompt: string | null;
  estimate: unknown;
  render_label: string | null;
  generated_image: string | null;
  reference_image: string | null;
  status: string | null;
  bench_notes: string | null;
  bench_amount: number | string | null;
  platform_fee: number | string | null;
  total_quote: number | string | null;
  consultation_windows: unknown;
  selected_window: string | null;
  deposit_status: string | null;
  deposit_amount: number | string | null;
  production_ledger_amount: number | string | null;
  jeweler_name: string | null;
  jeweler_craftsman: string | null;
  jeweler_address: string | null;
  jeweler_phone: string | null;
  created_at: string | null;
  updated_at: string | null;
  quote_needs_reapproval?: boolean | null;
  client_reapproved?: boolean | null;
  partner_response?: string | null;
  partner_verified_at?: string | null;
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

const asStatus = (value: string | null): CommissionStatus => (
  commissionStatuses.includes(value as CommissionStatus) ? value as CommissionStatus : 'awaiting_review'
);

const asNumber = (value: number | string | null | undefined): number | null => {
  if (value == null || value === '') return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const asMoney = (value: number | string | null | undefined, fallback = 0): number => asNumber(value) ?? fallback;

const clipImage = (value: string | null): string | null => {
  if (!value) return null;
  return value.length <= IMAGE_LIMIT ? value : null;
};

const isConfig = (value: unknown): value is CommissionConfig => {
  if (!isRecord(value) || !isRecord(value.metal)) return false;
  return typeof value.category === 'string'
    && typeof value.metal.label === 'string'
    && typeof value.stoneType === 'string'
    && typeof value.carat === 'string'
    && typeof value.shape === 'string';
};

const asWindows = (value: unknown): ConsultationWindow[] => {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!isRecord(item) || typeof item.id !== 'string' || typeof item.label !== 'string') return [];
    return [{ id: item.id, label: item.label }];
  });
};

export const isBriefUuid = (value: string): boolean => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

/** A fresh brief only. Quote, deposit, and jeweler fields are forced empty so the insert matches RLS. */
export const freshBriefRow = (commission: Commission) => ({
  id: commission.id,
  commission_id: commission.commission_id,
  client_name: commission.client_name,
  client_phone: commission.client_phone,
  client_email: commission.client_email,
  preferred_region: commission.preferred_region,
  category: commission.category,
  configuration: commission.configuration,
  prompt: commission.prompt,
  estimate: commission.estimate,
  render_label: commission.render_label,
  generated_image: clipImage(commission.generated_image),
  reference_image: clipImage(commission.reference_image),
  status: 'awaiting_review',
  bench_notes: '',
  bench_amount: null,
  platform_fee: null,
  total_quote: null,
  consultation_windows: [],
  selected_window: null,
  deposit_status: 'awaiting_deposit',
  deposit_amount: 0,
  production_ledger_amount: 0,
  jeweler_name: null,
  jeweler_craftsman: null,
  jeweler_address: null,
  jeweler_phone: null,
});

const quoteFields = (commission: Commission) => ({
  status: commission.status,
  bench_notes: commission.bench_notes,
  bench_amount: commission.bench_amount,
  platform_fee: commission.platform_fee,
  total_quote: commission.total_quote,
  consultation_windows: commission.consultation_windows,
  jeweler_name: commission.jeweler_name,
  jeweler_craftsman: commission.jeweler_craftsman,
  jeweler_address: commission.jeweler_address,
  jeweler_phone: commission.jeweler_phone,
  updated_at: commission.updated_at,
});

export const rowToCommission = (row: LeadRow): Commission | null => {
  if (!row.id || !isConfig(row.configuration) || !isRecord(row.estimate)) return null;
  const bench = asNumber(row.bench_amount);
  const total = asNumber(row.total_quote);
  const base = total ?? bench;
  return {
    id: row.id,
    commission_id: (row.commission_id || row.id).toUpperCase(),
    client_name: row.client_name || 'Private Client',
    client_phone: row.client_phone || 'Unlisted',
    client_email: row.client_email || 'Unlisted',
    preferred_region: row.preferred_region || 'Greater Victoria',
    category: row.category || row.configuration.category,
    configuration: row.configuration,
    prompt: row.prompt || '',
    estimate: row.estimate as Estimate,
    render_label: row.render_label || 'Bespoke concept render',
    generated_image: row.generated_image,
    cad_blueprint_image: null,
    reference_image: row.reference_image,
    status: asStatus(row.status),
    bench_notes: row.bench_notes || '',
    bench_amount: bench,
    jeweler_platform_fee: bench == null ? null : jewelerPlatformFeeFor(bench),
    client_platform_fee: bench == null || base == null ? null : base - bench,
    base_price: base,
    platform_fee: asNumber(row.platform_fee),
    total_quote: total,
    consultation_windows: asWindows(row.consultation_windows),
    selected_window: row.selected_window,
    deposit_status: row.deposit_status || 'awaiting_deposit',
    deposit_amount: asMoney(row.deposit_amount),
    production_ledger_amount: asMoney(row.production_ledger_amount),
    jeweler_name: row.jeweler_name,
    jeweler_craftsman: row.jeweler_craftsman,
    jeweler_address: row.jeweler_address,
    jeweler_phone: row.jeweler_phone,
    deposit_paid_timestamp: null,
    quote_needs_reapproval: Boolean(row.quote_needs_reapproval),
    client_reapproved: Boolean(row.client_reapproved),
    partner_response: row.partner_response ?? null,
    partner_verified_at: row.partner_verified_at ?? null,
    created_at: row.created_at || new Date().toISOString(),
    updated_at: row.updated_at || row.created_at || new Date().toISOString(),
  };
};

const skipped = { ok: false as const, skipped: true, reason: 'Supabase is not configured. This brief stays in this browser.' };

const rpcError = (error: { message: string }): string => error.message.replace(/^.*?:\s*/, '');

export const submitBrief = async (commission: Commission): Promise<SyncResult> => {
  const client = getSupabase();
  if (!client || !isSupabaseConfigured) return skipped;
  const row = freshBriefRow(commission);
  const imageDropped = (Boolean(commission.generated_image) && !row.generated_image)
    || (Boolean(commission.reference_image) && !row.reference_image);
  const { error } = await client.from('bespoke_leads').insert(row);
  if (error) return { ok: false, reason: `The brief was not sent. ${error.message}` };
  if (imageDropped) return { ok: true, warning: 'The brief was sent. Its image stayed on this device because it was too large to upload.' };
  return { ok: true };
};

export const updateBriefAsPartner = async (commission: Commission): Promise<SyncResult> => {
  const client = getSupabase();
  if (!client || !isSupabaseConfigured) return skipped;
  const extended = { ...quoteFields(commission), quote_needs_reapproval: Boolean(commission.quote_needs_reapproval), client_reapproved: Boolean(commission.client_reapproved), partner_response: commission.partner_response ?? null, partner_verified_at: commission.partner_verified_at ?? null };
  let { data, error } = await client.from('bespoke_leads').update(extended).eq('id', commission.id).select('id');
  if (error && /column/i.test(error.message)) {
    ({ data, error } = await client.from('bespoke_leads').update(quoteFields(commission)).eq('id', commission.id).select('id'));
  }
  if (error) return { ok: false, reason: `The quote was not saved to the atelier network. ${error.message}` };
  if (!data?.length) return { ok: false, reason: 'Sign in as a partner before sending a quote. The network did not keep this change.' };
  return { ok: true };
};

export type BriefResult = { ok: true; commission: Commission } | { ok: false; reason: string; skipped?: boolean };

const briefFromRpc = (data: unknown): BriefResult => {
  const commission = rowToCommission(data as LeadRow);
  if (!commission) return { ok: false, reason: 'The brief came back in a shape this studio could not read.' };
  return { ok: true, commission };
};

export const fetchOwnBrief = async (id: string): Promise<BriefResult> => {
  const client = getSupabase();
  if (!client || !isSupabaseConfigured) return { ...skipped, reason: skipped.reason };
  const { data, error } = await client.rpc('client_get_brief', { p_id: id });
  if (error) return { ok: false, reason: rpcError(error) };
  return briefFromRpc(data);
};

export const declineOwnQuote = async (id: string): Promise<BriefResult> => {
  const client = getSupabase();
  if (!client || !isSupabaseConfigured) return { ...skipped, reason: skipped.reason };
  const { data, error } = await client.rpc('client_decline_quote', { p_id: id });
  if (error) return { ok: false, reason: rpcError(error) };
  return briefFromRpc(data);
};

export const selectOwnWindow = async (id: string, windowId: string): Promise<BriefResult> => {
  const client = getSupabase();
  if (!client || !isSupabaseConfigured) return { ...skipped, reason: skipped.reason };
  const { data, error } = await client.rpc('client_select_window', { p_id: id, p_window_id: windowId });
  if (error) return { ok: false, reason: rpcError(error) };
  return briefFromRpc(data);
};

export const fetchPartnerContact = async (id: string): Promise<{ name: string; phone: string; email: string } | null> => {
  const client = getSupabase();
  if (!client || !isSupabaseConfigured) return null;
  const { data, error } = await client.rpc('partner_contact', { p_id: id });
  if (error || !data || typeof data !== 'object') return null;
  const row = data as { client_name?: string; client_phone?: string; client_email?: string };
  if (!row.client_name && !row.client_phone && !row.client_email) return null;
  return { name: row.client_name || 'Private client', phone: row.client_phone || '', email: row.client_email || '' };
};

export const recordOwnDeposit = async (id: string, windowId: string): Promise<BriefResult> => {
  const client = getSupabase();
  if (!client || !isSupabaseConfigured) return { ...skipped, reason: skipped.reason };
  const { data, error } = await client.rpc('client_record_deposit', { p_id: id, p_window_id: windowId });
  if (error) return { ok: false, reason: rpcError(error) };
  return briefFromRpc(data);
};

export const fetchRemoteCommissions = async (): Promise<Commission[] | null> => {
  const client = getSupabase();
  if (!client) return null;
  const partnerColumns = 'id,commission_id,category,configuration,prompt,estimate,render_label,generated_image,reference_image,status,bench_notes,bench_amount,platform_fee,total_quote,consultation_windows,selected_window,deposit_status,deposit_amount,production_ledger_amount,jeweler_name,jeweler_craftsman,jeweler_address,jeweler_phone,preferred_region,created_at,updated_at';
  const withBooking = `${partnerColumns},quote_needs_reapproval,client_reapproved,partner_response,partner_verified_at`;
  const first = await client.from('bespoke_leads').select(withBooking).order('updated_at', { ascending: false }).limit(100);
  const second = first.error && /column/i.test(first.error.message)
    ? await client.from('bespoke_leads').select(partnerColumns).order('updated_at', { ascending: false }).limit(100)
    : first;
  if (second.error || !second.data) return null;
  return (second.data as unknown as LeadRow[]).flatMap((row) => {
    const commission = rowToCommission(row);
    return commission ? [commission] : [];
  });
};

export const subscribeRemoteCommissions = (onChange: () => void): (() => void) => {
  const client = getSupabase();
  if (!client) return () => undefined;
  const channel = client
    .channel('bespoke-leads-partners')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'bespoke_leads' }, () => onChange())
    .subscribe();
  return () => { void client.removeChannel(channel); };
};
