import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, CalendarPlus, Check, Copy, Download, ExternalLink, MapPin, Minus, Plus, Send, Trash2, Upload, X, ZoomIn } from 'lucide-react';
import { getGeminiApiKey } from '@/config/gemini';
import { atelierPolishBrief, generateJewelryConcept, analyzeReferenceDesign, canRenderConcepts, type VisionAnalysis } from '@/lib/gemini';
import { declineOwnQuote, fetchOwnBrief, fetchPartnerContact, fetchRemoteCommissions, isBriefUuid, recordOwnDeposit, selectOwnWindow, submitBrief, subscribeRemoteCommissions, updateBriefAsPartner } from '@/lib/leadsSync';
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase';
import { sendMagicLink, signInWithPassword, signOutPartner, usePartnerAccess } from '@/lib/partnerAuth';
import { PartnerSignIn } from '@/components/PartnerSignIn';
import { calculateEstimate, calculateEstimateForStudy, formatCad, indicativeTotals, isNoStone, resolveAccentVariety, accentStoneVarietyOptions, accentStoneSizeOptions, accentStoneCutOptions, detectAccentStoneCount, autoBumpBudgetTier, autoLockedTier, belowProjectFloor, type Estimate, type MetalOption } from '@/utils/pricing';
import { accentDetail, pluralizeStone, settingLabel, styleLabel } from '@/utils/pieceCopy';
import { formatCad as formatCents, FEE_CONFIG } from '@/utils/commissionMath';
import { briefForPartner, cityFromRegion } from '@/lib/partnerBrief';
import { trackOnce } from '@/lib/tracking';
import { PrivacyPolicy, RefundPolicy, StudioFooter, TermsOfService } from '@/components/LegalPages';
import { sizingFor } from '@/utils/sizing';
import { commissionToLead, dispatchNewLead, getLeadByIdWithFallback, leadToCommission, makeCommissionId, mergeRemoteCommissions, bookingForQuoteDollars, readAllLeads, readLocalCommission, readLocalCommissions, readCommissionById, subscribeToLeads, updateLead, isQuoteReceived, commissionUpdatedEvent, writeLocalCommission, defaultAccentStones, defaultBackConstruction, defaultGemstoneArrangement, defaultRingStyle, type AccentStoneConfig, type AccentStoneCut, type AccentStonePlacement, type Commission, type CommissionConfig, type CommissionStatus, type GemstoneArrangement, type Lead, type RingStyle } from '@/store/commissionStore';
import { SiteHeader, type View } from '@/components/Header';
import { ConfigNotice } from '@/components/ConfigNotice';
import { GeneratingScreen } from '@/components/GeneratingScreen';
import { LuxuryDropdown, MetalSwatch, StoneSwatch, ShapeGrid, FloatingLedger, GemstoneArrangementSelector, type DropdownOption } from '@/components/LuxuryControls';

type Category = 'Ring' | 'Pendant / Medallion' | 'Bracelet / Bangle' | 'Chain Only';
type ReferenceImageData = { mimeType: string; data: string } | null;
type Concept = { id: string; image: string; estimate: Estimate };
type Config = CommissionConfig;

const categories: Category[] = ['Ring', 'Pendant / Medallion', 'Bracelet / Bangle', 'Chain Only'];
const metals: MetalOption[] = [
  { label: '925 Sterling Silver', family: 'Silver', rate: 1.97, densityFactor: 1, metalMarkup: 1.8, benchRate: 95, benchHours: 2.5, cadFee: 120 },
  { label: '10k Yellow Gold', family: 'Gold', rate: 166.85, densityFactor: 1.15, metalMarkup: 2, benchRate: 120, benchHours: 3, cadFee: 180 },
  { label: '10k White Gold', family: 'Gold', rate: 166.85, densityFactor: 1.15, metalMarkup: 2, benchRate: 120, benchHours: 3, cadFee: 180 },
  { label: '14k Yellow Gold', family: 'Gold', rate: 166.85, densityFactor: 1.3, metalMarkup: 2.1, benchRate: 140, benchHours: 3.5, cadFee: 220 },
  { label: '14k White Gold', family: 'Gold', rate: 166.85, densityFactor: 1.3, metalMarkup: 2.1, benchRate: 140, benchHours: 3.5, cadFee: 220 },
  { label: '14k Rose Gold', family: 'Gold', rate: 166.85, densityFactor: 1.3, metalMarkup: 2.1, benchRate: 140, benchHours: 3.5, cadFee: 220 },
  { label: '18k Yellow Gold', family: 'Gold', rate: 166.85, densityFactor: 1.55, metalMarkup: 2.1, benchRate: 150, benchHours: 4, cadFee: 260 },
  // TODO(owner): platinum floors are below 18k gold at every weight; verify with a jeweler quote before relying on them.
  { label: '950 Platinum', family: 'Platinum', rate: 60, densityFactor: 2.14, metalMarkup: 2.15, benchRate: 165, benchHours: 4, cadFee: 280 },
];
const stoneTypes = ['None (Solid Metalwork / No Gemstones)', 'Lab-Grown Diamond', 'Natural Mined Diamond', 'Royal Ceylon Sapphire', 'Colombian Emerald', 'Moissanite', 'Black Onyx', 'Pigeon Blood Ruby'];
const shapes = ['Round Brilliant', 'Oval', 'Emerald Cut', 'Pear', 'Cushion', 'Marquise', 'Princess'];
const carats = ['0.5 ct', '1.0 ct', '1.5 ct', '2.0 ct', '3.0 ct', 'Accent Pavé Only'];
const pendantSizes = ['Petite · 1.8cm', 'Classic · 2.5cm', 'Statement · 3.5cm'];
const chainStyles = ['Cable Link', 'Box Chain', 'Curb Link', 'Cuban Link', 'Rope Chain', 'Wheat Chain'];
const regions = ['Greater Victoria (Downtown, Oak Bay, Sidney)', 'Cowichan Valley (Duncan, Cobble Hill)', 'Central Island (Nanaimo, Parksville)', 'North Island (Courtenay, Comox)'];
const motifs = ['Coiled Serpent / Snake', 'Dragon Scales & Claws', 'Gothic Skull Crest', 'Art Deco Geometric', 'Organic Woodland / Bark', 'Minimalist Flush Bezel'];
const accentPlacementOptions: AccentStonePlacement[] = ['Eyes / Features', 'Halo / Border', 'Pavé Band', 'Custom Placement'];
const defaultConfig: Config = { category: 'Ring', metal: metals[3], stoneType: 'Lab-Grown Diamond', carat: '1.0 ct', budget: '$2,800–$4,200 CAD', motif: '', size: '7.0', shape: 'Emerald Cut', chainLength: '18"', chainStyle: 'Cable Link', accentStones: { ...defaultAccentStones }, backConstruction: defaultBackConstruction, gemstoneArrangement: defaultGemstoneArrangement, ringStyle: defaultRingStyle, includeMatchingChain: false };

const Money = ({ value }: { value: number }) => <span>{formatCad(value)}</span>;

function App() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [view, setView] = useState<View>('studio');
  const [config, setConfig] = useState<Config>(defaultConfig);
  const [estimate, setEstimate] = useState<Estimate>(() => calculateEstimate(defaultConfig));
  const [generatedImage, setGeneratedImage] = useState<string | null>(null);
  const [studies, setStudies] = useState<Concept[]>([]);
  const studiesRef = useRef(studies);
  studiesRef.current = studies;
  const [activeStudyIndex, setActiveStudyIndex] = useState(0);
  const [draftId, setDraftId] = useState(() => makeCommissionId());
  const [referenceImage, setReferenceImage] = useState<string | null>(null);
  const [referenceImageData, setReferenceImageData] = useState<ReferenceImageData>(null);
  const [generationError, setGenerationError] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [polishing, setPolishing] = useState(false);
  const [zoomImage, setZoomImage] = useState<string | null>(null);
  const [dispatchOpen, setDispatchOpen] = useState(false);
  const [toast, setToast] = useState('');
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveContact, setSaveContact] = useState('');
  const [saveConsent, setSaveConsent] = useState(false);
  const [inviteToken, setInviteToken] = useState<string | null>(null);
  const [pendingSyncCount, setPendingSyncCount] = useState<number | null>(null);
  const [visionCache, setVisionCache] = useState<VisionAnalysis | null>(null);
  const [missingId, setMissingId] = useState('');
  const [briefLoading, setBriefLoading] = useState(false);
  const partnerAccess = usePartnerAccess();
  const generationRef = useRef(0);

  const [commission, setCommission] = useState<Commission | null>(() => {
    try { const saved = window.localStorage.getItem('jewelr_active_commission'); return saved ? JSON.parse(saved) as Commission : null; } catch { return null; }
  });
  const [allLeads, setAllLeads] = useState<Lead[]>(() => {
    try {
      const saved = window.localStorage.getItem('jewelr_leads_master');
      if (saved) { const parsed = JSON.parse(saved); if (Array.isArray(parsed)) return parsed as Lead[]; }
      const legacy = window.localStorage.getItem('jewelr_all_leads');
      if (legacy) { const parsed = JSON.parse(legacy); if (Array.isArray(parsed)) return parsed as Lead[]; }
    } catch { /* ignore */ }
    return [];
  });

  const pricingConfig = useMemo<Config>(() => {
    const arrangement = config.gemstoneArrangement ?? defaultGemstoneArrangement;
    const includesAccents = arrangement !== 'center-only';
    return {
      ...config,
      accentStones: {
        ...config.accentStones,
        enabled: includesAccents && !isNoStone(resolveAccentVariety(config.accentStones.variety, config.stoneType)),
        accentsOnly: arrangement === 'accents-only',
      },
    };
  }, [config]);
  const calculatedPricing = useMemo(() => calculateEstimate(pricingConfig), [pricingConfig]);
  useEffect(() => { setEstimate(calculatedPricing); }, [calculatedPricing]);
  useEffect(() => {
    const refresh = (): void => {
      setAllLeads(readAllLeads());
      const active = readLocalCommission();
      if (active) setCommission(active);
    };
    const unsubscribe = subscribeToLeads(refresh);
    window.addEventListener(commissionUpdatedEvent, refresh);
    return () => { unsubscribe(); window.removeEventListener(commissionUpdatedEvent, refresh); };
  }, []);
  useEffect(() => { if (view !== 'studio') return; const detected = detectAccentStoneCount(config.motif); if (detected && detected.count !== config.accentStones.count && detected.count >= 1) { const t = window.setTimeout(() => { setPendingSyncCount(detected.count); showToast(`Detected ${detected.count} accent stones in notes.`); }, 600); return () => window.clearTimeout(t); } setPendingSyncCount(null); }, [config.motif, config.accentStones.count, view]);

  const showToast = (message: string) => { setToast(message); window.setTimeout(() => { setToast(''); setPendingSyncCount(null); }, 5200); };
  const syncAccentCount = (count: number) => { if (!config.accentStones.enabled) updateConfig('accentStones', { ...config.accentStones, enabled: true, count }); else updateConfig('accentStones', { ...config.accentStones, count }); setPendingSyncCount(null); setToast(''); showToast(`Accent quantity updated to ${count} from your notes.`); };
  const reportSync = (result: { ok: boolean; reason?: string; warning?: string; skipped?: boolean }, savedLocally: string) => {
    if (result.ok) { showToast(result.warning ?? 'Your brief is saved. Check back on this page once a jeweller in your region accepts.'); return; }
    showToast(result.skipped ? savedLocally : (result.reason ?? 'The atelier network did not keep this change.'));
  };
  const findPiece = (rawId: string): Commission | null => {
    const decoded = decodeURIComponent(rawId).trim();
    if (isBriefUuid(decoded)) {
      const key = decoded.toLowerCase();
      return readLocalCommissions().find((item) => item.id.toLowerCase() === key) ?? readCommissionById(key);
    }
    const id = decoded.toUpperCase();
    const stored = readCommissionById(id) ?? readLocalCommissions().find((item) => item.commission_id.toUpperCase() === id) ?? null;
    if (stored) return stored;
    const lead = getLeadByIdWithFallback(id);
    return lead ? leadToCommission(lead) : null;
  };
  const pathFor = (next: View, piece?: Commission | null): string => {
    if (next === 'client_pieces_gallery') return '/my-pieces';
    if (next === 'jeweler_portal' || next === 'jeweler_outbound') return '/atelier';
    if (next === 'jeweler_work_order' && piece) return `/atelier/orders/${piece.id}`;
    if (next === 'client_confirmed' && piece) return `/commission/${piece.id}/confirmed`;
    if (next === 'client_dashboard' && piece) return `/commission/${piece.id}`;
    if (next === 'not_found') return window.location.pathname;
    return '/';
  };
  const navigate = (next: View, piece?: Commission | null) => {
    const target = piece === undefined ? commission : piece;
    const path = pathFor(next, target);
    if (window.location.pathname !== path) window.history.pushState({}, '', path);
    if (piece) setCommission(piece);
    setMissingId('');
    setView(next);
    setMenuOpen(false);
  };
  const goView = (next: View) => navigate(next);
  const openPieces = () => navigate('client_pieces_gallery');
  const openCommission = (piece: Commission) => navigate(piece.status === 'in_production' || piece.status === 'deposit_secured' ? 'client_confirmed' : 'client_dashboard', piece);
  useEffect(() => {
    const syncRoute = (): void => {
      const hashTrack = window.location.hash.match(/^#track\/([^/?#]+)/i);
      if (hashTrack) {
        window.history.replaceState({}, '', `/commission/${decodeURIComponent(hashTrack[1])}`);
      }
      const path = window.location.pathname.replace(/\/+$/, '') || '/';
      if (path === '/') { setView((current) => current === 'generating' || current === 'reveal' ? current : 'studio'); return; }
      if (path === '/my-pieces') { setView('client_pieces_gallery'); return; }
      if (path === '/refund-policy') { setView('refund_policy'); return; }
      if (path === '/privacy') { setView('privacy'); return; }
      if (path === '/terms') { setView('terms'); return; }
      if (path === '/atelier') { setInviteToken(null); setView((current) => current === 'jeweler_outbound' ? current : 'jeweler_portal'); return; }
      const inviteMatch = path.match(/^\/atelier\/invite\/([^/]+)$/i);
      if (inviteMatch) {
        const token = decodeURIComponent(inviteMatch[1]);
        const raw = window.localStorage.getItem('jwlr_brief_invites');
        let invite: { token: string; briefId: string; expiresAt: string; usedAt: string | null } | null = null;
        try { invite = (JSON.parse(raw || '[]') as Array<{ token: string; briefId: string; expiresAt: string; usedAt: string | null }>).find((item) => item.token === token) ?? null; } catch { invite = null; }
        const piece = invite ? findPiece(invite.briefId) : null;
        if (!invite || !piece || invite.usedAt || Date.parse(invite.expiresAt) < Date.now()) {
          setMissingId(token);
          setView('not_found');
          return;
        }
        setInviteToken(token);
        setCommission(briefForPartner(piece, false));
        setView('jeweler_work_order');
        return;
      }
      const orderMatch = path.match(/^\/atelier\/orders\/([^/]+)$/i);
      if (orderMatch) {
        const piece = findPiece(orderMatch[1]);
        setBriefLoading(false);
        if (!piece) { setMissingId(decodeURIComponent(orderMatch[1])); setView('not_found'); return; }
        setCommission(piece); setView('jeweler_work_order'); return;
      }
      const openClient = (raw: string, confirmed: boolean) => {
        const piece = findPiece(raw);
        if (piece) {
          setBriefLoading(false);
          setCommission(piece);
          setView(confirmed || piece.status === 'in_production' || piece.status === 'deposit_secured' ? 'client_confirmed' : 'client_dashboard');
          return;
        }
        if (isBriefUuid(raw)) { setMissingId(decodeURIComponent(raw).toLowerCase()); setBriefLoading(true); setView('client_dashboard'); return; }
        setBriefLoading(false);
        setMissingId(decodeURIComponent(raw).toUpperCase());
        setView('not_found');
      };
      const confirmedMatch = path.match(/^\/commission\/([^/]+)\/confirmed$/i);
      if (confirmedMatch) { openClient(confirmedMatch[1], true); return; }
      const match = path.match(/^\/commission\/([^/]+)$/i);
      if (match) { openClient(match[1], false); return; }
      setBriefLoading(false);
      setMissingId(path);
      setView('not_found');
    };
    syncRoute();
    window.addEventListener('popstate', syncRoute);
    return () => window.removeEventListener('popstate', syncRoute);
  }, []);
  useEffect(() => {
    if (partnerAccess.status !== 'partner') return;
    let cancelled = false;
    const pullRemote = () => {
      void fetchRemoteCommissions().then((remote) => {
        if (cancelled || !remote) return;
        try { mergeRemoteCommissions(remote); } catch (error) { console.error('Could not merge atelier briefs', error); }
      });
    };
    pullRemote();
    const unsubscribe = subscribeRemoteCommissions(pullRemote);
    return () => { cancelled = true; unsubscribe(); };
  }, [partnerAccess.status]);
  useEffect(() => {
    if (!briefLoading || !isBriefUuid(missingId)) return;
    let cancelled = false;
    void fetchOwnBrief(missingId).then((result) => {
      if (cancelled) return;
      setBriefLoading(false);
      if (!result.ok) { setView('not_found'); return; }
      try { writeLocalCommission(result.commission); } catch { /* the screen can still show the returned brief */ }
      setCommission(result.commission);
      setView(result.commission.status === 'in_production' || result.commission.status === 'deposit_secured' ? 'client_confirmed' : 'client_dashboard');
    });
    return () => { cancelled = true; };
  }, [briefLoading, missingId]);
  useEffect(() => {
    const titles: Record<View, string> = {
      studio: 'Studio | JWLR',
      generating: 'Composing your study | JWLR',
      reveal: 'Concept study | JWLR',
      client_dashboard: 'Commission | JWLR',
      client_confirmed: 'Fitting confirmed | JWLR',
      client_pieces_gallery: 'My Pieces | JWLR',
      jeweler_portal: 'Atelier queue | JWLR',
      jeweler_work_order: 'Work order | JWLR',
      jeweler_outbound: 'Quote sent | JWLR',
      refund_policy: 'Refund policy | JWLR',
      privacy: 'Privacy | JWLR',
      terms: 'Terms | JWLR',
      not_found: 'Brief not found | JWLR',
    };
    document.title = titles[view];
  }, [view]);

  const noStone = isNoStone(config.stoneType);
  const hasChainControls = config.category === 'Chain Only';
  const isRingCategory = config.category === 'Ring';
  const isPendantCategory = config.category === 'Pendant / Medallion';
  const sizingContext = sizingFor(config.category);
  const sizeOptions = sizingContext.options;
  const indicative = indicativeTotals(calculatedPricing);
  const minimumBaseline = indicative.low;
  useEffect(() => { const autoTier = autoBumpBudgetTier(minimumBaseline); if (autoTier !== config.budget) setConfig((current) => ({ ...current, budget: autoTier })); }, [minimumBaseline, config.budget]);

  const updateConfig = <K extends keyof Config>(key: K, value: Config[K]) => setConfig((current) => {
    let next = { ...current, [key]: value };
    if (key === 'stoneType' && isNoStone(String(value))) next = { ...next, shape: 'Round Brilliant', carat: '0.5 ct' };
    if (key === 'category') { const category = value as Category; const ctx = sizingFor(category); if (ctx.field === 'chainLength') { next = { ...next, chainLength: ctx.options[1] ?? ctx.options[0], size: category === 'Pendant / Medallion' ? pendantSizes[1] : '7.0' }; } else { next = { ...next, size: ctx.options[Math.min(6, ctx.options.length - 1)] ?? ctx.options[0] }; } if (category !== 'Ring') next = { ...next, ringStyle: defaultRingStyle }; if (category !== 'Pendant / Medallion') next = { ...next, includeMatchingChain: false }; }
    return next;
  });

  const uploadReference = (file: File) => { setUploadError(''); if (file.size > 10 * 1024 * 1024) { setUploadError('Reference must be 10MB or smaller.'); return; } if (file.type && !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { setUploadError('Use a JPG, PNG, or WebP reference. Export HEIC photos before uploading.'); return; } const reader = new FileReader(); reader.onload = () => { const result = String(reader.result); setReferenceImage(result); setReferenceImageData({ mimeType: file.type || 'image/jpeg', data: result.split(',')[1] ?? '' }); }; reader.onerror = () => setUploadError('The reference image could not be read.'); reader.readAsDataURL(file); };
  const polishBrief = async () => { if (config.motif.trim().split(/\s+/).filter(Boolean).length < 3 || polishing) return; if (!getGeminiApiKey()) { setGenerationError('Wording refinement needs VITE_GEMINI_API_KEY. Add it to .env.local and reload.'); return; } setPolishing(true); try { updateConfig('motif', await atelierPolishBrief(config.motif, config)); } catch (error) { setGenerationError(error instanceof Error ? error.message : 'Wording refinement could not complete.'); } finally { setPolishing(false); } };
  const customize = async () => {
    if (!canRenderConcepts()) { setGenerationError('Concept renders need the studio server, or VITE_GEMINI_API_KEY for a local preview. Pricing and the rest of the studio still work. A local key does not enforce the free-render limit.'); return; }
    const token = generationRef.current + 1; generationRef.current = token; setView('generating'); setGenerationError(''); setGeneratedImage(null); setStudies([]); setActiveStudyIndex(0); setDraftId(makeCommissionId()); const sanitizedConfig: Config = pricingConfig.gemstoneArrangement === 'accents-only' ? { ...pricingConfig, stoneType: 'None (Solid Metalwork / No Gemstones)', carat: '0.5 ct' } : pricingConfig; const nextEstimate = calculateEstimateForStudy(sanitizedConfig, 0); try { const vision = await analyzeReferenceDesign(sanitizedConfig, referenceImageData); if (generationRef.current !== token) return; setVisionCache(vision); const image = await generateJewelryConcept(sanitizedConfig, referenceImageData, '', vision); if (generationRef.current !== token) return; setEstimate(nextEstimate); setGeneratedImage(image); setStudies([{ id: 'study-01', image, estimate: nextEstimate }]); setActiveStudyIndex(0); setView('reveal'); window.setTimeout(() => document.getElementById('concept-result')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 40); } catch (error) { if (generationRef.current !== token) return; setGenerationError(error instanceof Error ? error.message : 'The atelier engine could not complete this concept. Please try again.'); setView('studio'); }
  };
  const refineConcept = async () => { if (studies.length >= 3) return; if (!canRenderConcepts()) { setGenerationError('Concept renders need the studio server, or VITE_GEMINI_API_KEY for a local preview.'); setView('reveal'); return; } const token = generationRef.current + 1; generationRef.current = token; const studyIdx = studies.length; setView('generating'); const nextIndex = studiesRef.current.length; const sanitizedConfig: Config = pricingConfig.gemstoneArrangement === 'accents-only' ? { ...pricingConfig, stoneType: 'None (Solid Metalwork / No Gemstones)', carat: '0.5 ct' } : pricingConfig; const studyEstimate = calculateEstimateForStudy(sanitizedConfig, 0); try { const variation = studyIdx === 1 ? 'the same piece from the opposite three-quarter angle in warmer light' : 'the same piece in a closer macro with quieter overhead light'; const image = await generateJewelryConcept(sanitizedConfig, referenceImageData, variation, visionCache); if (generationRef.current !== token) return; const nextStudy = { id: `study-0${studies.length + 1}`, image, estimate: studyEstimate }; setStudies((current) => [...current, nextStudy].slice(0, 3)); setActiveStudyIndex(nextIndex); setGeneratedImage(image); setEstimate(studyEstimate); setView('reveal'); window.setTimeout(() => document.getElementById('concept-result')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 40); } catch (error) { if (generationRef.current !== token) return; setGenerationError(error instanceof Error ? error.message : 'The atelier could not refine this concept. Please try again.'); setView('reveal'); } };
  const saveActiveStudy = async () => { const image = studies[activeStudyIndex]?.image ?? generatedImage; if (!image) return; try { const response = await fetch(image); const blob = await response.blob(); const file = new File([blob], `JEWELR-Study-${activeStudyIndex + 1}.png`, { type: 'image/png' }); if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ title: 'My JEWELR Bespoke Concept', text: 'Custom jewelry design created with JEWELR Bespoke Atelier.', files: [file] }); return; } const url = window.URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = `JEWELR-Study-${activeStudyIndex + 1}.png`; document.body.appendChild(link); link.click(); document.body.removeChild(link); window.URL.revokeObjectURL(url); } catch { window.open(image, '_blank'); } };

  // bench_amount is the jeweller's whole-dollar quote. Every client and partner figure comes from computeBooking.
  const acceptQuote = async (benchAmount: number, notes: string, windows: string[]) => {
    if (!commission) { setView('jeweler_portal'); return; }
    const jewellerPrice = Math.round(benchAmount);
    const booking = bookingForQuoteDollars(jewellerPrice);
    if (!booking) return;
    const floor = commission.estimate?.total ?? 0;
    const ceiling = commission.estimate?.maxEstimate ?? Math.round(floor * 1.28);
    const outside = floor > 0 && (jewellerPrice < floor || jewellerPrice > ceiling);
    const clientPlatformFee = booking.clientFeeCents / 100;
    const jewelerFee = booking.partnerFeeCents / 100;
    const clientTotal = booking.clientTotalCents / 100;
    const bookingDeposit = booking.depositCents / 100;
    const finalizedNotes = notes.trim() || 'Handcrafted to client specifications.';
    const finalizedWindows = windows.map((w, i) => w.trim() || (['Tuesday, 2:00 PM', 'Thursday, 11:00 AM', 'Saturday, 1:30 PM'][i] ?? 'By appointment'));
    const updated: Commission = {
      ...commission,
      status: 'quote_received' as CommissionStatus,
      bench_amount: jewellerPrice,
      jeweler_platform_fee: jewelerFee,
      base_price: clientTotal,
      client_platform_fee: clientPlatformFee,
      platform_fee: jewelerFee,
      total_quote: clientTotal,
      deposit_amount: bookingDeposit,
      quote_needs_reapproval: outside,
      client_reapproved: false,
      partner_response: 'accepted',
      bench_notes: finalizedNotes,
      consultation_windows: finalizedWindows.map((label, index) => ({ id: `window-${index + 1}`, label })),
      jeweler_name: 'Official Bespoke Atelier Partner',
      jeweler_craftsman: 'Michael Chen',
      jeweler_address: '720 Johnson St, Victoria, BC',
      jeweler_phone: '250 555 0188',
      updated_at: new Date().toISOString(),
    };
    setCommission(updated);
    try {
      writeLocalCommission(updated);
      const existingLead = readAllLeads().find((lead) => lead.id === commission.commission_id);
      if (existingLead) {
        updateLead({ ...commissionToLead(updated), id: existingLead.id, timestamp: existingLead.timestamp, status: 'quote_received', jewelerNetQuote: benchAmount, availableSlots: updated.consultation_windows, commission: updated });
      } else {
        dispatchNewLead({ ...commissionToLead(updated), id: commission.commission_id, timestamp: commission.created_at, status: 'quote_received' as const, jewelerNetQuote: benchAmount, availableSlots: updated.consultation_windows, commission: updated });
      }
    } catch (err) { showToast(err instanceof Error ? err.message : 'The quote could not be saved on this device.'); return; }
    const saved = await updateBriefAsPartner(updated);
    if (!saved.ok) {
      showToast(saved.skipped ? 'The quote is saved on this device. Sign in on a configured Supabase project to send it.' : saved.reason);
      if (!saved.skipped) return;
    }
    navigate('jeweler_outbound', updated);
  };

  const declineQuote = async () => {
    if (!commission) return;
    const updated: Commission = { ...commission, status: 'declined' as CommissionStatus, updated_at: new Date().toISOString() };
    setCommission(updated);
    try {
      writeLocalCommission(updated);
      const existingLead = readAllLeads().find((lead) => lead.id === commission.commission_id);
      if (existingLead) { updateLead({ ...commissionToLead(updated), id: existingLead.id, timestamp: existingLead.timestamp, status: 'declined', commission: updated }); }
    } catch (err) { showToast(err instanceof Error ? err.message : 'The decline could not be saved on this device.'); return; }
    const saved = await updateBriefAsPartner(updated);
    if (!saved.ok) { if (!saved.skipped) { showToast(saved.reason); return; } }
    navigate('jeweler_portal');
  };
  const questionQuote = async (notes: string) => {
    if (!commission) return;
    const updated: Commission = { ...commission, partner_response: 'question', bench_notes: notes.trim() || commission.bench_notes, updated_at: new Date().toISOString() };
    try { applyCommission(updated); } catch (err) { showToast(err instanceof Error ? err.message : 'The question could not be saved on this device.'); return; }
    const saved = await updateBriefAsPartner(updated);
    if (!saved.ok && !saved.skipped) showToast(saved.reason);
    else showToast('Question saved on the brief. The owner can follow up.');
  };

  const applyCommission = (updated: Commission) => {
    writeLocalCommission(updated);
    const existingLead = readAllLeads().find((lead) => lead.id === updated.commission_id);
    if (existingLead) updateLead({ ...commissionToLead(updated), id: existingLead.id, timestamp: existingLead.timestamp, status: updated.status === 'awaiting_review' ? 'pending_review' : updated.status, commission: updated });
    setCommission(updated);
  };
  const secureDeposit = async (selectedWindow: string) => {
    if (!commission || !selectedWindow) return;
    if (isSupabaseConfigured) {
      const hosted = getSupabase();
      const checkout = await hosted?.functions.invoke('create-deposit-checkout', { body: { briefId: commission.id, reapproved: true } });
      const url = (checkout?.data as { url?: string } | null)?.url;
      if (!checkout?.error && url) { trackOnce('InitiateCheckout', commission.id); window.location.assign(url); return; }
      const result = await recordOwnDeposit(commission.id, selectedWindow);
      if (!result.ok) { showToast(result.reason); return; }
      const updated = { ...result.commission, deposit_paid_timestamp: new Date().toISOString() };
      try { applyCommission(updated); } catch (err) { showToast(err instanceof Error ? err.message : 'The deposit was recorded, but this browser could not store the copy.'); }
      trackOnce('Purchase', updated.id);
      navigate('client_confirmed', updated);
      return;
    }
    const bookingDeposit = (bookingForQuoteDollars(commission.bench_amount ?? 0)?.depositCents ?? 0) / 100;
    const now = new Date().toISOString();
    const updated: Commission = { ...commission, status: 'in_production' as CommissionStatus, deposit_status: 'secured', deposit_amount: bookingDeposit, client_reapproved: true, deposit_paid_timestamp: now, selected_window: selectedWindow, updated_at: now };
    try { applyCommission(updated); } catch (err) { showToast(err instanceof Error ? err.message : 'The deposit could not be saved on this device.'); return; }
    trackOnce('Purchase', updated.id);
    navigate('client_confirmed', updated);
  };
  const declineAsClient = async () => {
    if (!commission) return;
    if (isSupabaseConfigured) {
      const result = await declineOwnQuote(commission.id);
      if (!result.ok) { showToast(result.reason); return; }
      try { applyCommission(result.commission); } catch (err) { showToast(err instanceof Error ? err.message : 'The decline was recorded, but this browser could not store the copy.'); setCommission(result.commission); }
      return;
    }
    const updated: Commission = { ...commission, status: 'declined', updated_at: new Date().toISOString() };
    try { applyCommission(updated); } catch (err) { showToast(err instanceof Error ? err.message : 'The decline could not be saved on this device.'); }
  };
  const chooseWindow = (windowId: string) => {
    if (!commission || !isSupabaseConfigured) return;
    void selectOwnWindow(commission.id, windowId).then((result) => { if (!result.ok && !result.skipped) showToast(result.reason); });
  };
  const resetSession = () => {
    void signOutPartner().finally(() => { window.localStorage.clear(); window.location.reload(); });
  };

  const showHeader = true;
  const studioVisible = view === 'studio' || view === 'generating';

  return (
    <div id="top" className="min-h-screen overflow-x-hidden bg-[#0B0F17] text-[#F8F6F0]">
      <ConfigNotice />
      <div key={view} className="view-stage">
      {showHeader && <SiteHeader menuOpen={menuOpen} setMenuOpen={setMenuOpen} goView={goView} onViewPieces={openPieces} showPartnerPortal={partnerAccess.status === 'partner'} onReset={resetSession} />}
      {studioVisible && <div className={view === 'generating' ? 'invisible' : undefined} aria-hidden={view === 'generating' || undefined}><Configurator config={config} updateConfig={updateConfig} sizeOptions={sizeOptions} sizingContext={sizingContext} hasChainControls={hasChainControls} isRingCategory={isRingCategory} isPendantCategory={isPendantCategory} noStone={noStone} minimumBaseline={minimumBaseline} indicativeHigh={indicative.high} generationError={generationError} polishing={polishing} onPolish={polishBrief} referenceImage={referenceImage} onUpload={uploadReference} onRemove={() => { setReferenceImage(null); setReferenceImageData(null); }} uploadError={uploadError} onCustomize={customize} /><FloatingLedger low={indicative.low} high={indicative.high} config={config} /><div className="h-14" /></div>}
      {view === 'generating' && <GeneratingScreen onCancel={() => { generationRef.current += 1; setView('studio'); }} />}
      {view === 'reveal' && generatedImage && <Reveal config={config} estimate={estimate} studies={studies} activeStudyIndex={activeStudyIndex} onSelectStudy={(index) => { setActiveStudyIndex(index); setGeneratedImage(studies[index].image); setEstimate(studies[index].estimate); }} onRefine={() => void refineConcept()} onEdit={() => setView('studio')} onZoom={(image) => setZoomImage(image)} onSave={() => { setSaveConsent(false); setSaveOpen(true); }} onDispatch={() => setDispatchOpen(true)} />}
      {briefLoading && <main className="mx-auto w-full max-w-xl px-4 py-16 text-center"><p className="text-sm text-stone-400">Opening your brief…</p></main>}
      {view === 'client_dashboard' && commission && !briefLoading && <ClientDashboard commission={commission} onPayDeposit={(windowId) => void secureDeposit(windowId)} onDeclineQuote={() => void declineAsClient()} onSelectWindow={chooseWindow} />}
      {view === 'client_confirmed' && commission && <ClientConfirmedView commission={commission} onBackToPieces={openPieces} />}
      {(view === 'jeweler_portal' || view === 'jeweler_work_order' || view === 'jeweler_outbound') && partnerAccess.status !== 'partner' && !inviteToken && <PartnerSignIn access={partnerAccess} onPassword={signInWithPassword} onMagicLink={sendMagicLink} onSignOut={signOutPartner} />}
      {view === 'jeweler_portal' && partnerAccess.status === 'partner' && <JewelerPortal leads={allLeads} partnerEmail={partnerAccess.email} onSignOut={() => void signOutPartner()} onInspect={(lead) => navigate('jeweler_work_order', leadToCommission(lead))} />}
      {view === 'jeweler_work_order' && (partnerAccess.status === 'partner' || inviteToken) && commission && <JewelerWorkOrder commission={briefForPartner(commission, partnerAccess.role === 'admin')} isAdmin={partnerAccess.role === 'admin'} onAccept={(amount, notes, windows) => void acceptQuote(amount, notes, windows)} onDecline={() => void declineQuote()} onQuestion={(notes) => void questionQuote(notes)} onBack={() => navigate('jeweler_portal')} />}
      {view === 'jeweler_outbound' && partnerAccess.status === 'partner' && commission && <JewelerOutbound commission={commission} onBackToQueue={() => navigate('jeweler_portal')} onPreviewClient={() => openCommission(commission)} />}
      {view === 'client_pieces_gallery' && <ClientPiecesGallery liveCommission={commission} onViewBrief={openCommission} onStartNew={() => navigate('studio')} />}
      {view === 'refund_policy' && <RefundPolicy />}
      {view === 'privacy' && <PrivacyPolicy />}
      {view === 'terms' && <TermsOfService />}
      {view === 'not_found' && <MissingBrief id={missingId} onStudio={() => navigate('studio')} onPieces={openPieces} />}
      <StudioFooter onOpen={(path) => { window.history.pushState({}, '', path); setView(path === '/refund-policy' ? 'refund_policy' : path === '/privacy' ? 'privacy' : 'terms'); }} />
      {dispatchOpen && generatedImage && <DispatchModal config={config} estimate={estimate} image={studies[activeStudyIndex]?.image ?? generatedImage} referenceImage={referenceImage} draftId={draftId} regionOpts={regions} onClose={() => setDispatchOpen(false)} onCreated={(c) => { setCommission(c); const lead = commissionToLead(c); setAllLeads((prev) => [lead, ...prev.filter((l) => l.id !== lead.id)]); setDispatchOpen(false); void submitBrief(c).then((sent) => reportSync(sent, 'Your brief is saved on this device. Check back on this page once a jeweller in your region accepts. Add Supabase to send it to the atelier.')); trackOnce('Lead', c.id); navigate('client_dashboard', c); }} />}
      </div>
      {toast && <div className="fixed bottom-5 left-1/2 z-[60] flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-3 rounded-full border border-amber-300/40 bg-[#17140d] px-5 py-3 text-center text-xs text-amber-100 shadow-2xl"><span>{toast}</span>{pendingSyncCount !== null && <button type="button" onClick={() => syncAccentCount(pendingSyncCount)} className="rounded-full border border-amber-300/50 bg-amber-300/15 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-amber-200 transition hover:bg-amber-300/25">Update to {pendingSyncCount}</button>}</div>}
      {zoomImage && <ZoomModal image={zoomImage} config={config} onClose={() => setZoomImage(null)} />}
      {saveOpen && <div className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4" role="dialog" aria-modal="true" aria-labelledby="save-title"><div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-[#121214] p-6"><h2 id="save-title" className="luxury-serif text-3xl text-stone-100">Save this concept render</h2><p className="mt-3 text-sm leading-6 text-stone-400">Add a mobile number or email if you want the design kept for you.</p><input value={saveContact} onChange={(event) => setSaveContact(event.target.value)} placeholder="Mobile or email" className="mt-4 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-3 text-sm text-stone-200 outline-none focus:border-amber-400/60" /><label className="mt-4 flex items-start gap-2 text-[11px] leading-5 text-stone-400"><input type="checkbox" checked={saveConsent} onChange={(event) => setSaveConsent(event.target.checked)} className="mt-1" /><span>Send me my saved design and updates</span></label><div className="mt-5 flex gap-3"><button type="button" onClick={() => { if (saveConsent && saveContact.trim()) window.localStorage.setItem('jwlr_design_updates', JSON.stringify({ contact: saveContact.trim(), consent: true })); setSaveOpen(false); void saveActiveStudy(); }} className="atelier-cta flex-1 px-4 py-3 text-[10px] font-semibold uppercase tracking-[.14em]">Save concept render</button><button type="button" onClick={() => setSaveOpen(false)} className="border border-zinc-700 px-4 py-3 text-[10px] uppercase tracking-[.14em] text-stone-400">Cancel</button></div></div></div>}
    </div>
  );

}

function Configurator({ config, updateConfig, sizeOptions, sizingContext, hasChainControls, isRingCategory, isPendantCategory, noStone, minimumBaseline, indicativeHigh, generationError, polishing, onPolish, referenceImage, onUpload, onRemove, uploadError, onCustomize }: { config: Config; updateConfig: <K extends keyof Config>(key: K, value: Config[K]) => void; sizeOptions: string[]; sizingContext: { label: string; options: string[]; field: 'size' | 'chainLength' }; hasChainControls: boolean; isRingCategory: boolean; isPendantCategory: boolean; noStone: boolean; minimumBaseline: number; indicativeHigh: number; generationError: string; polishing: boolean; onPolish: () => void; referenceImage: string | null; onUpload: (file: File) => void; onRemove: () => void; uploadError: string; onCustomize: () => void }) {
  const accent = config.accentStones;
  const updateAccent = (patch: Partial<AccentStoneConfig>) => updateConfig('accentStones', { ...accent, ...patch });
  const arrangementMode: GemstoneArrangement = config.gemstoneArrangement ?? defaultGemstoneArrangement;
  const hasCenter = arrangementMode !== 'accents-only' && !noStone;
  const hasAccents = arrangementMode !== 'center-only';
  const accentResolvedVariety = resolveAccentVariety(accent.variety, config.stoneType);
  const accentIsNone = isNoStone(accentResolvedVariety);
  const categoryOpts: DropdownOption[] = categories.map((c) => ({ value: c, label: c }));
  const metalOpts: DropdownOption[] = metals.map((m) => ({ value: m.label, label: m.label }));
  const sizingOpts: DropdownOption[] = sizeOptions.map((s) => ({ value: s, label: s }));
  const chainStyleOpts: DropdownOption[] = chainStyles.map((c) => ({ value: c, label: c }));
  const stoneOpts: DropdownOption[] = stoneTypes.map((s) => ({ value: s, label: s }));
  const caratOpts: DropdownOption[] = carats.map((c) => ({ value: c, label: c }));
  const accentsOnlyMode = arrangementMode === 'accents-only';
  const accentVarietyOpts: DropdownOption[] = (accentsOnlyMode ? accentStoneVarietyOptions.filter((v) => v !== 'Match Center Gemstone') : accentStoneVarietyOptions).map((v) => ({ value: v, label: v }));
  const accentPlacementOpts: DropdownOption[] = accentPlacementOptions.map((p) => ({ value: p, label: p }));
  const sizingValue = sizingContext.field === 'chainLength' ? config.chainLength : config.size;
  const onSizingChange = (val: string) => { if (sizingContext.field === 'chainLength') updateConfig('chainLength', val); else updateConfig('size', val); };
  return <main className="mx-auto w-full max-w-xl px-4 py-8"><div className="space-y-4 pt-2"><section className="flow-card"><StepHeading number="01" title="The foundation" /><div className="space-y-4"><LuxuryDropdown label="Category" value={config.category} onChange={(value) => updateConfig('category', value as Category)} options={categoryOpts} />{isRingCategory && <div className="rounded-lg border border-zinc-800 bg-zinc-950/40 p-4"><span className="eyebrow mb-2 block">Ring style</span><div className="flex gap-2">{[ { key: 'delicate', label: 'Delicate Band', sub: '4–5g · standard' }, { key: 'heavy', label: 'Heavy Sculptural / Signet', sub: '8–10g · solid back' } ].map((opt) => <button key={opt.key} type="button" onClick={() => updateConfig('ringStyle', opt.key as RingStyle)} className={`flex-1 rounded-lg border px-3 py-3 text-left transition ${(config.ringStyle ?? 'delicate') === opt.key ? 'border-amber-300/60 bg-amber-300/10 text-amber-200' : 'border-zinc-800 text-stone-500 hover:border-amber-400/30'}`}><span className="block text-[11px] font-medium uppercase tracking-wider">{opt.label}</span><span className="mt-1 block text-[9px] text-stone-600">{opt.sub}</span></button>)}</div></div>}<div className="grid gap-4 sm:grid-cols-2"><LuxuryDropdown label={sizingContext.label} value={sizingValue} onChange={onSizingChange} options={sizingOpts} /><LuxuryDropdown label="Base metal" value={config.metal.label} onChange={(value) => updateConfig('metal', metals.find((metal) => metal.label === value) ?? metals[0])} options={metalOpts} renderSwatch={(o) => <MetalSwatch label={o.label} />} /></div>{hasChainControls && <LuxuryDropdown label="Link chain style" value={config.chainStyle} onChange={(value) => updateConfig('chainStyle', value)} options={chainStyleOpts} />}{isPendantCategory && <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-zinc-800 bg-zinc-950/40 p-4 transition hover:border-amber-400/30"><input type="checkbox" checked={config.includeMatchingChain ?? false} onChange={(event) => updateConfig('includeMatchingChain', event.target.checked)} className="h-4 w-4 accent-amber-400" /><span className="text-[11px] leading-5 text-stone-300">Include Matching <span className="text-amber-200">{config.metal.label}</span> Chain <span className="text-stone-500">(18" cable)</span></span></label>}{isPendantCategory && config.size === 'Petite · 1.8cm' && (() => { const primaryCarat = Number.parseFloat(config.carat) || 0; const accentCount = accent.enabled ? accent.count : 0; if (primaryCarat >= 0.5 || accentCount > 2) return <div className="rounded-lg border border-amber-400/30 bg-amber-300/[.07] px-4 py-3 text-[11px] leading-5 text-amber-100">Atelier Note on Scale: A {primaryCarat >= 0.5 ? `${config.carat} focal stone` : `${accentCount} accent gemstones`} with multiple accents occupies over 70% of an 18mm silhouette. For balanced sculptural metalwork and breathing room, 'Classic · 2.5cm' is recommended.</div>; return null; })()}{isRingCategory && config.ringStyle === 'heavy' && <div className="rounded-lg border border-zinc-800 bg-zinc-950/40 p-4"><span className="eyebrow mb-2 block">Back construction</span><div className="flex gap-2">{[ { key: 'hollow', label: 'Comfort Hollow Back', sub: '7–9g · 14k gold' }, { key: 'solid', label: 'Solid Heavyweight Back', sub: '13–16g · 14k gold' } ].map((opt) => <button key={opt.key} type="button" onClick={() => updateConfig('backConstruction', opt.key as 'hollow' | 'solid')} className={`flex-1 rounded-lg border px-3 py-3 text-left transition ${(config.backConstruction ?? 'hollow') === opt.key ? 'border-amber-300/60 bg-amber-300/10 text-amber-200' : 'border-zinc-800 text-stone-500 hover:border-amber-400/30'}`}><span className="block text-[11px] font-medium uppercase tracking-wider">{opt.label}</span><span className="mt-1 block text-[9px] text-stone-600">{opt.sub}</span></button>)}</div></div>}</div></section><section className="flow-card"><StepHeading number="02" title="The focal point" /><div className="space-y-4"><GemstoneArrangementSelector value={config.gemstoneArrangement ?? defaultGemstoneArrangement} onChange={(value) => { const restoreStone = (next: Config) => { if (isNoStone(next.stoneType)) return { ...next, stoneType: stoneTypes[1] }; return next; }; if (value === 'center-only') { const next = { ...config, gemstoneArrangement: value, accentStones: { ...accent, enabled: false, accentsOnly: false, count: 0 } }; updateConfig('gemstoneArrangement', value); updateConfig('accentStones', { ...accent, enabled: false, accentsOnly: false, count: 0 }); const restored = restoreStone(next); if (restored.stoneType !== config.stoneType) updateConfig('stoneType', restored.stoneType); } else if (value === 'accents-only') { updateConfig('gemstoneArrangement', value); updateConfig('stoneType', 'None (Solid Metalwork / No Gemstones)'); updateConfig('accentStones', { ...accent, enabled: true, accentsOnly: true, count: Math.max(accent.count, 2), variety: accent.variety === 'Match Center Gemstone' ? 'Royal Ceylon Sapphire' : accent.variety }); } else { updateConfig('gemstoneArrangement', value); updateConfig('accentStones', { ...accent, enabled: true, accentsOnly: false, count: Math.max(accent.count, 2) }); const restored = restoreStone({ ...config, gemstoneArrangement: value }); if (restored.stoneType !== config.stoneType) updateConfig('stoneType', restored.stoneType); } }} />{hasCenter && !noStone && <><LuxuryDropdown label="Gemstone variety" value={config.stoneType} onChange={(value) => updateConfig('stoneType', value)} options={stoneOpts} renderSwatch={(o) => <StoneSwatch label={o.label} />} /><ShapeGrid value={config.shape} stone={config.stoneType} onChange={(value) => updateConfig('shape', value)} options={shapes} /><LuxuryDropdown label="Carat / scale" value={config.carat} onChange={(value) => updateConfig('carat', value)} options={caratOpts} /></>}{hasAccents && <div className="rounded-lg border border-zinc-800 bg-zinc-950/40 p-4 space-y-3">{arrangementMode === 'accents-only' && <p className="text-[10px] leading-4 text-amber-200/70">Ideal for sculptural motifs, creature eyes, crests, and band accents.</p>}<LuxuryDropdown label="Accent variety" value={accent.variety} onChange={(value) => updateAccent({ variety: value })} options={accentVarietyOpts} renderSwatch={(o) => <StoneSwatch label={o.label} tone={o.label === 'Match Center Gemstone' ? config.stoneType : o.label} />} /><ShapeGrid value={accent.cut ?? 'Round Brilliant'} stone={resolveAccentVariety(accent.variety, config.stoneType)} onChange={(value) => updateAccent({ cut: value as AccentStoneCut })} options={accentStoneCutOptions} /><div><span className="eyebrow mb-2 block">Accent size</span><div className="flex gap-2">{accentStoneSizeOptions.map((s) => <button key={s.key} type="button" onClick={() => updateAccent({ size: s.key })} className={`rounded-lg border px-3 py-2 text-[10px] uppercase tracking-wider transition ${accent.size === s.key ? 'border-amber-300/60 bg-amber-300/10 text-amber-200' : 'border-zinc-800 text-stone-500 hover:border-amber-400/30'}`}>{s.label.split(' ')[0]}</button>)}</div></div><div><span className="eyebrow mb-2 block">Quantity</span>{accentIsNone ? <p className="text-[10px] leading-4 text-stone-500">Solid metalwork selected — no accent gemstones. Quantity locked to 0.</p> : <div className="flex items-center gap-3"><button type="button" onClick={() => updateAccent({ count: Math.max(1, accent.count - 1) })} className="rounded-lg border border-zinc-800 p-2 text-stone-400 hover:text-amber-200"><Minus size={14} /></button><span className="mono min-w-[2rem] text-center text-sm text-stone-200">{accent.count}</span><button type="button" onClick={() => updateAccent({ count: Math.min(24, accent.count + 1) })} className="rounded-lg border border-zinc-800 p-2 text-stone-400 hover:text-amber-200"><Plus size={14} /></button></div>}{config.motif.trim().length >= 3 && !accentIsNone && <p className="mt-1.5 text-[10px] leading-4 text-amber-200/70">Custom placement per your notes: {config.motif.trim().slice(0, 120)}{config.motif.trim().length > 120 ? '…' : ''}</p>}</div><LuxuryDropdown label="Placement Target" value={accent.placement} onChange={(value) => updateAccent({ placement: value as AccentStonePlacement })} options={accentPlacementOpts} />{isRingCategory && (config.ringStyle ?? 'delicate') === 'delicate' && (accent.size === 'medium' || accent.size === 'large') && accent.enabled && !accentIsNone && <div className="rounded-lg border border-amber-400/30 bg-amber-300/[.07] px-3 py-2.5 text-[11px] leading-4 text-amber-100"><strong className="font-medium">Atelier Scale Note:</strong> Medium or large accent stones on a delicate band require bezel pods or bypass flares to structurally support the setting without distorting the shank. Your jeweler will reinforce these stations during fabrication.</div>}<div className="rounded-lg border border-amber-400/20 bg-amber-300/[.06] px-3 py-2 text-[11px] text-amber-100">{accentIsNone ? 'Solid metalwork · no accent gemstones' : `${accent.count} × ${accentStoneSizeOptions.find((s) => s.key === accent.size)?.label.split(' ')[0] ?? 'Medium'} ${pluralizeStone(resolveAccentVariety(accent.variety, config.stoneType), accent.count)}`}</div></div>}<div className="rounded-lg border border-amber-400/20 bg-amber-300/[.06] px-4 py-3"><span className="eyebrow block text-amber-200">Estimated budget</span><p className="mt-1.5 text-sm text-stone-100">{formatCad(minimumBaseline)} – {formatCad(indicativeHigh)} CAD</p></div><p className="mt-2 text-[11px] leading-5 text-stone-500">Final price confirmed by your jeweller.</p></div></section><section className="flow-card"><div className="mb-5"><StepHeading number="03" title="Your language" /></div><div className="space-y-4"><label onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); const file = event.dataTransfer.files[0]; if (file) onUpload(file); }} className="flex min-h-32 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-amber-400/20 bg-zinc-950/40 p-4 text-center transition hover:border-amber-300/50"><input type="file" accept="image/jpeg,image/png,image/heic,image/heif" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) onUpload(file); event.target.value = ''; }} />{referenceImage ? <div className="relative w-full"><img src={referenceImage} alt="Reference inspiration" className="h-32 w-full rounded object-cover" /><button type="button" onClick={(event) => { event.preventDefault(); event.stopPropagation(); onRemove(); }} aria-label="Remove reference image" className="absolute right-2 top-2 rounded-full bg-black/70 p-1.5 text-stone-200"><Trash2 size={13} /></button></div> : <><Upload size={19} className="text-amber-300/70" /><span className="eyebrow">Upload Reference Inspiration (Optional)</span><span className="text-[10px] text-stone-600">Drag and drop · JPG, PNG, HEIC · 10MB max</span></>}</label><div className="relative"><span className="eyebrow mb-2 block">Custom notes</span><textarea value={config.motif} onChange={(event) => updateConfig('motif', event.target.value)} placeholder="Describe your bespoke motif, engravings, or thematic elements..." className="min-h-32 w-full resize-none rounded-lg border border-zinc-800 bg-zinc-900/90 p-4 pb-12 text-sm leading-6 text-stone-200 outline-none transition placeholder:text-stone-600 focus:border-amber-400/60" /><button onClick={onPolish} disabled={polishing || config.motif.trim().split(/\s+/).filter(Boolean).length < 3} className="absolute bottom-3 right-3 text-[10px] font-medium uppercase tracking-wider text-amber-200 disabled:opacity-30">{polishing ? 'Refining…' : 'Refine Wording'}</button></div></div>{uploadError && <p className="text-[11px] text-red-300">{uploadError}</p>}{!referenceImage && <div className="flex flex-wrap gap-2">{motifs.map((motif) => <button key={motif} onClick={() => updateConfig('motif', motif)} className="rounded-full border border-zinc-800 px-3 py-2 text-[10px] text-stone-500 hover:border-amber-400/40 hover:text-amber-200">+ {motif}</button>)}</div>}</section></div>{generationError && <p className="mt-4 rounded-lg border border-red-400/30 bg-red-400/[.06] p-3 text-[11px] text-red-200">{generationError}</p>}<button onClick={onCustomize} className="atelier-cta mt-6 flex w-full items-center justify-center gap-3 px-5 py-4 text-xs font-semibold uppercase tracking-[.18em]">CUSTOMIZE PIECE <ArrowRight size={15} /></button></main>;
}

const StepHeading = ({ number, title }: { number: string; title: string }) => <div className="mb-5"><span className="mono text-[9px] uppercase tracking-[.2em] text-amber-300/70">Step {number}</span><h2 className="luxury-serif mt-1 text-3xl text-stone-100">{title}</h2></div>;
function Reveal({ config, estimate, studies, activeStudyIndex, onSelectStudy, onRefine, onEdit, onZoom, onSave, onDispatch }: { config: Config; estimate: Estimate; studies: Concept[]; activeStudyIndex: number; onSelectStudy: (index: number) => void; onRefine: () => void; onEdit: () => void; onZoom: (image: string) => void; onSave: () => void; onDispatch: () => void }) {
  const study = studies[activeStudyIndex];
  const studiesReady = studies.length >= 3;
  const studyLabels = ['A study in light.', 'A study in warmth.', 'A study in quiet.'];
  const studyNumber = Math.min(activeStudyIndex, Math.max(studies.length - 1, 0)) + 1;
  return <main id="concept-result" className="mx-auto w-full max-w-3xl px-4 py-6"><button onClick={onEdit} className="mb-6 flex items-center gap-2 text-[10px] uppercase tracking-[.16em] text-stone-500 hover:text-amber-200"><ArrowLeft size={14} /> Edit Specifications</button><div className="mb-7"><div className="eyebrow mb-3">{studiesReady ? 'Bespoke Concept Suite · Study 3 of 3' : `Bespoke Concept Suite · Study ${studyNumber} of 3`}</div><h1 className="luxury-serif text-5xl leading-none text-stone-100">{studyLabels[activeStudyIndex] ?? studyLabels[0]}</h1></div>{study && <ConceptAngle image={study.image} label="Hero perspective" detail="A 3/4 view of your design · tap to explore the finish and setting" onZoom={onZoom} />}<div className="study-picker">{[0, 1, 2].map((index) => <button key={index} onClick={() => studies[index] && onSelectStudy(index)} disabled={!studies[index]} className={`study-thumb ${activeStudyIndex === index ? 'study-thumb-active' : ''} ${!studies[index] ? 'study-thumb-empty' : ''}`}><span>Study 0{index + 1}</span>{index === 0 && activeStudyIndex === 0 ? 'Active' : index === 2 && !studies[index] ? '+ New' : studies[index] ? 'View' : 'Awaiting'}</button>)}</div><button type="button" onClick={onRefine} disabled={studiesReady} className="mt-4 w-full rounded border border-amber-300/30 px-4 py-3 text-[10px] uppercase tracking-[.14em] text-amber-200 transition hover:border-amber-300/60 disabled:cursor-not-allowed disabled:opacity-40">{studiesReady ? 'Concept Suite Ready' : 'Create Another Concept Study'}</button><DesignDetails config={config} /><EstimateCard estimate={estimate} /><button onClick={onDispatch} className="atelier-cta mt-5 flex w-full items-center justify-center gap-2 px-4 py-4 text-[10px] font-semibold uppercase tracking-[.16em]"><Send size={14} /> Commission This Design</button><button onClick={onSave} className="flex w-full items-center justify-center gap-2 py-3 text-[10px] uppercase tracking-[.16em] text-stone-500 hover:text-amber-200"><Download size={14} /> Save Concept to Device</button></main>;
}

function ConceptAngle({ image, label, detail, onZoom }: { image: string; label: string; detail: string; onZoom: (image: string) => void }) { return <figure className="reveal-frame relative m-0"><button type="button" onClick={() => onZoom(image)} className="block w-full"><img src={image} alt={label} className="h-full min-h-[360px] w-full object-cover" /></button><div className="absolute inset-x-0 bottom-0 pointer-events-none bg-gradient-to-t from-black/85 via-black/45 to-transparent px-4 pb-4 pt-16"><div className="eyebrow text-amber-200">{label}</div><p className="mt-1 text-[11px] leading-5 text-stone-200">{detail}</p></div><button type="button" onClick={() => onZoom(image)} className="absolute right-3 top-3 flex items-center gap-2 rounded border border-white/20 bg-black/55 px-3 py-2 text-[10px] uppercase tracking-[.12em] text-stone-100 backdrop-blur"><ZoomIn size={14} /> Expand</button></figure>; }

const designStyleLabel = (config: Config): string => styleLabel(config);
const designSettingLabel = (config: Config): string => settingLabel(config);

function DesignDetails({ config }: { config: Config }) { const metal = config.metal.label === '14k Yellow Gold' ? '14k Solid Yellow Gold (Rich polished luster)' : `${config.metal.label} (Rich polished luster)`; const centerStone = isNoStone(config.stoneType) ? 'Solid sculptural metalwork' : `${config.carat} ${config.shape} ${config.stoneType}`; return <section className="reveal-card mt-5"><div className="eyebrow">Design Details</div><h2 className="luxury-serif mt-2 text-3xl text-stone-100">Made to feel entirely yours.</h2><dl className="mt-5 divide-y divide-white/10 text-sm"><SpecRow label="Style" value={designStyleLabel(config)} /><SpecRow label="Metal" value={metal} /><SpecRow label="Center stone" value={centerStone} /><SpecRow label="Accents" value={accentDetail(config)} /><SpecRow label="Setting" value={designSettingLabel(config)} /></dl></section>; }

function SpecRow({ label, value }: { label: string; value: string }) { return <div className="grid gap-2 py-3 sm:grid-cols-[140px_1fr]"><dt className="eyebrow text-[9px]">{label}</dt><dd className="m-0 text-stone-200">{value}</dd></div>; }

function EstimateCard({ estimate }: { estimate: Estimate }) {
  const range = indicativeTotals(estimate);
  return <section className="reveal-card mt-5"><div className="eyebrow">Estimated budget</div><strong className="mono mt-2 block text-2xl text-amber-200">{formatCad(range.low)} – {formatCad(range.high)} CAD</strong><p className="mt-3 text-[11px] leading-5 text-stone-500">Final price confirmed by your jeweller.</p><p className="mt-2 text-[11px] leading-5 text-stone-500">Concept renders provide visual and pricing guidelines. Final dimensions and exact specifications are confirmed by your assigned local artisan prior to production.</p></section>;
}

function DispatchModal({ config, estimate, image, referenceImage, draftId, regionOpts, onClose, onCreated }: { config: Config; estimate: Estimate; image: string; referenceImage: string | null; draftId: string; regionOpts: string[]; onClose: () => void; onCreated: (commission: Commission) => void }) {
  const [form, setForm] = useState({ region: regionOpts[0] });
  const [dispatchError, setDispatchError] = useState('');
  const [sending, setSending] = useState(false);
  const regionDropdownOpts: DropdownOption[] = regionOpts.map((r) => ({ value: r, label: r }));
  const handleDispatchClick = () => {
    if (sending) return;
    if (belowProjectFloor(estimate.total)) { setDispatchError('This brief sits under the $450 studio minimum. Adjust the metal, size, or stones, and the budget will update before you send it.'); return; }
    setSending(true);
    setDispatchError('');
    const commissionId = draftId;
    const now = new Date().toISOString();
    const localCommission = { id: crypto.randomUUID(), commission_id: commissionId, client_name: 'Private Client', client_phone: 'Unlisted', client_email: 'Unlisted', preferred_region: form.region, category: config.category, configuration: config, prompt: config.motif, estimate, render_label: `${config.metal.label} · ${config.stoneType}`, generated_image: image, cad_blueprint_image: null, status: 'awaiting_review' as CommissionStatus, reference_image: referenceImage, bench_notes: '', bench_amount: null, jeweler_platform_fee: null, client_platform_fee: null, base_price: null, platform_fee: null, total_quote: null, consultation_windows: [], selected_window: null, deposit_status: 'awaiting_deposit', deposit_amount: 0, production_ledger_amount: 0, jeweler_name: null, jeweler_craftsman: null, jeweler_address: null, jeweler_phone: null, deposit_paid_timestamp: null, created_at: now, updated_at: now } as Commission;
    try { dispatchNewLead({ ...commissionToLead(localCommission), id: commissionId, timestamp: now }); writeLocalCommission(localCommission); } catch (err) { setSending(false); setDispatchError(err instanceof Error ? err.message : 'The brief could not be saved on this device.'); return; }
    onCreated(localCommission);
  };
  return <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 backdrop-blur-sm sm:items-center"><div className="w-full max-w-xl rounded-2xl border border-zinc-800 bg-[#121214] p-5 shadow-2xl sm:p-7"><div className="flex items-start justify-between"><div><div className="eyebrow text-amber-200">Confidential Commission</div><h2 className="luxury-serif mt-2 text-3xl">Select Preferred Atelier Region</h2></div><button type="button" onClick={onClose} className="text-stone-500"><X size={19} /></button></div><p className="mt-3 text-sm leading-6 text-stone-500">Choose the region where a jeweller should take this brief. Sending it saves the lead.</p><p className="mt-4 text-xs leading-5 text-stone-500">You will be asked to check back on this commission once a jeweller in that region accepts. Email and push notices are not connected yet, so the status on your commission page is the notice.</p><div className="mt-5 space-y-4"><LuxuryDropdown label="Region" value={form.region} onChange={(value) => setForm({ region: value })} options={regionDropdownOpts} /></div>{dispatchError && <p className="mt-4 text-xs text-red-300" role="alert">{dispatchError}</p>}<button type="button" onClick={handleDispatchClick} disabled={sending} className="atelier-cta mt-6 flex w-full items-center justify-center gap-2 px-4 py-4 text-[10px] font-semibold uppercase tracking-[.16em] disabled:opacity-50">{sending ? 'Sending…' : 'Transmit Brief to Master Jeweler'} <ArrowRight size={14} /></button></div></div>;
}

function ZoomModal({ image, config, onClose }: { image: string; config: Config; onClose: () => void }) { return <div className="fixed inset-0 z-50 grid place-items-center bg-black/85 p-5" role="dialog" aria-modal="true" onClick={onClose}><div className="relative h-[78vh] w-full max-w-4xl overflow-hidden rounded-xl border border-amber-400/20 bg-[#171718]" onClick={(event) => event.stopPropagation()}><button onClick={onClose} className="absolute right-4 top-4 z-10 rounded-full border border-white/20 bg-black/40 p-2 text-stone-300"><X size={18} /></button><img src={image} alt={`${config.metal.label} ${config.category} concept detail`} className="h-full w-full object-contain p-8" /></div></div>; }

// ============= CLIENT DASHBOARD =============
const weekdayLabels = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const monthLabels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const buildDynamicConsultationWindows = (): { id: string; label: string; date: Date }[] => {
  const now = new Date();
  const targetWeekdays = [2, 4, 6]; // Tue, Thu, Sat
  const slots: { id: string; label: string; date: Date }[] = [];
  const times = ['11:00 AM', '2:00 PM', '1:30 PM'];
  let found = 0;
  const probe = new Date(now);
  probe.setHours(0, 0, 0, 0);
  while (found < 3) {
    probe.setDate(probe.getDate() + 1);
    if (targetWeekdays.includes(probe.getDay())) {
      const dayLabel = weekdayLabels[probe.getDay()];
      const monthLabel = monthLabels[probe.getMonth()];
      slots.push({ id: `window-${found + 1}`, label: `${dayLabel}, ${monthLabel} ${probe.getDate()} · ${times[found]}`, date: new Date(probe) });
      found++;
    }
  }
  return slots;
};

function ClientDashboard({ commission, onPayDeposit, onDeclineQuote, onSelectWindow }: { commission: Commission; onPayDeposit: (windowId: string) => void; onDeclineQuote: () => void; onSelectWindow: (windowId: string) => void }) {
  const [showPayment, setShowPayment] = useState(false);
  const [selectedWindow, setSelectedWindow] = useState('');
  const [copied, setCopied] = useState(false);
  const declined = commission.status === 'declined';
  const inProduction = commission.status === 'in_production' || commission.status === 'deposit_secured';
  const quoteReady = !declined && !inProduction && isQuoteReceived(commission.status);
  const copyLink = async () => { const url = `${window.location.origin}/commission/${commission.id}`; try { await navigator.clipboard.writeText(url); setCopied(true); } catch { window.prompt('Copy this private brief link:', url); } window.setTimeout(() => setCopied(false), 1800); };
  return <main className="mx-auto w-full max-w-xl px-4 py-7"><div className="eyebrow">Commission {commission.commission_id}</div><h1 className="luxury-serif mt-2 text-4xl text-stone-100">{declined ? 'The bench could not take this brief.' : inProduction ? 'Production initiated.' : quoteReady ? 'Bespoke commission agreement' : 'Your brief is in motion.'}</h1><div className="mt-5 flex items-center justify-between rounded-lg border border-amber-400/20 bg-amber-300/[.05] p-4"><div><div className="status-pill">{inProduction ? 'Fitting Confirmed — In Production' : commission.status === 'deposit_secured' ? 'Deposit Secured — In Production' : isQuoteReceived(commission.status) ? 'Quote Ready' : 'Awaiting Bench Review'}</div><p className="mt-3 text-xs leading-5 text-stone-400">{inProduction ? 'Your fitting is booked and production has begun.' : quoteReady ? `A jeweller in ${commission.preferred_region} accepted your brief. Review the price below, then pay the deposit to secure your spot and line up your jeweller.` : `Your brief is saved for ${commission.preferred_region}. Check back on this page once a jeweller in your region accepts. Email and push notices are not connected yet.`}</p></div><button onClick={() => void copyLink()} className="ml-3 shrink-0 text-amber-200" title="Copy tracking link"><Copy size={16} /></button></div>{commission.generated_image && <img src={commission.generated_image} alt="Approved studio render" className="mt-6 w-full rounded-xl border border-zinc-800" />}{declined ? <div className="mt-6 rounded-xl border border-red-400/30 bg-red-400/[.06] p-5 text-sm leading-7 text-stone-300">This atelier is at capacity for the brief. Your concept is still saved under My Pieces, and you can commission it with another region.</div> : inProduction ? <ConfirmedDossier commission={commission} /> : quoteReady ? <Agreement commission={commission} selectedWindow={selectedWindow} setSelectedWindow={(value) => { setSelectedWindow(value); onSelectWindow(value); }} onPay={() => setShowPayment(true)} onDecline={onDeclineQuote} /> : <div className="mt-6 rounded-xl border border-zinc-800 bg-zinc-950/60 p-5"><p className="text-sm leading-7 text-stone-400">Your lead is saved. A jeweller in your region can accept it and send a price. Check back here for that update. {copied ? 'Tracking link copied.' : ''}</p></div>}{showPayment && <PaymentModal commission={commission} onClose={() => setShowPayment(false)} onConfirm={() => { onPayDeposit(selectedWindow); setShowPayment(false); }} />}</main>;
}

function Agreement({ commission, selectedWindow, setSelectedWindow, onPay, onDecline }: { commission: Commission; selectedWindow: string; setSelectedWindow: (value: string) => void; onPay: () => void; onDecline: () => void }) {
  const booking = bookingForQuoteDollars(commission.bench_amount ?? 0);
  const [reapproved, setReapproved] = useState(false);
  const floor = commission.estimate?.total ?? 0;
  const ceiling = commission.estimate?.maxEstimate ?? 0;
  const outside = Boolean(commission.quote_needs_reapproval) || (floor > 0 && ceiling > 0 && ((commission.bench_amount ?? 0) < floor || (commission.bench_amount ?? 0) > ceiling));
  const regionLabel = cityFromRegion(commission.preferred_region || 'Greater Victoria');
  const verified = Boolean(commission.partner_verified_at);
  const dynamicWindows = useMemo(() => buildDynamicConsultationWindows(), []);
  const windows = commission.consultation_windows.length > 0 ? commission.consultation_windows : dynamicWindows.map((w) => ({ id: w.id, label: w.label }));
  return <section className="mt-6 space-y-5"><div className="reveal-card"><div className="eyebrow">Quote ready for review</div><h2 className="luxury-serif mt-2 text-3xl">Your Bespoke Quote is Ready</h2><div className="mt-5 rounded-lg border border-emerald-400/20 bg-emerald-300/[.06] p-4"><div className="flex items-center gap-2"><Check size={14} className="text-emerald-300" /><span className="text-[10px] font-semibold uppercase tracking-[.12em] text-emerald-200">{verified ? "Verified jeweller" : "Your jeweller"} · {regionLabel}</span></div><p className="mt-2 text-sm text-stone-100">{commission.jeweler_name ?? 'Official Bespoke Atelier Partner'}</p><p className="mt-1 text-xs leading-5 text-stone-400">Local independent Vancouver Island goldsmiths. Deposit credited in full toward your total. Select a fitting window to meet at the studio.</p></div><p className="mt-4 text-sm text-stone-400">Your selected materials and finish will be confirmed together during the private studio consultation.</p></div><div className="reveal-card"><div className="eyebrow mb-4">Select your consultation / fitting window</div><div className="space-y-2">{windows.map((window) => <button key={window.id} type="button" onClick={() => setSelectedWindow(window.id)} className={`flex w-full items-center gap-3 rounded-lg border p-4 text-left text-sm transition ${selectedWindow === window.id ? 'border-amber-300 bg-amber-300/[.08] text-amber-100' : 'border-zinc-800 text-stone-300 hover:border-amber-400/40'}`}><span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${selectedWindow === window.id ? 'border-amber-300 bg-amber-300 text-black' : 'border-zinc-600'}`}>{selectedWindow === window.id && <Check size={12} />}</span>{window.label}</button>)}</div><div className="mt-6 space-y-3 rounded-lg border border-amber-400/20 bg-amber-300/[.04] p-4 text-sm">{booking && <><div className="flex justify-between gap-3 text-stone-100"><span>Your total</span><span className="mono shrink-0">{formatCents(booking.clientTotalCents)}</span></div><p className="text-[11px] leading-5 text-stone-500">Quoted by your jeweler, including concierge consultation and booking.</p><div className="flex justify-between gap-3 text-amber-100"><span>Design & reservation deposit today</span><span className="mono shrink-0">{formatCents(booking.depositCents)}</span></div><p className="text-[11px] leading-5 text-stone-400">Credited in full toward your total.</p><div className="flex justify-between gap-3 border-t border-amber-400/20 pt-3 text-stone-200"><span>Due at your studio visit</span><span className="mono shrink-0">{formatCents(booking.counterBalanceDueCents)}</span></div></>}{outside && <label className="flex items-start gap-2 text-[11px] leading-5 text-amber-100"><input type="checkbox" checked={reapproved} onChange={(event) => setReapproved(event.target.checked)} className="mt-1" /><span>This quote is outside the estimated budget. I approve it before the deposit is requested.</span></label>}<p className="text-[11px] leading-5 text-stone-500">Local independent Vancouver Island goldsmiths · Deposit credited in full toward your total. <a className="underline" href="/refund-policy">Refund policy</a> · <a className="underline" href="/terms">Terms</a></p></div><button type="button" onClick={() => { trackOnce('InitiateCheckout', commission.id); onPay(); }} disabled={!selectedWindow || !booking || (outside && !reapproved)} className="atelier-cta mt-5 flex w-full items-center justify-center gap-2 px-4 py-4 text-[11px] font-bold uppercase tracking-[.14em] disabled:cursor-not-allowed disabled:opacity-40">Pay deposit to line up your jeweller <ArrowRight size={14} /></button><button type="button" onClick={onDecline} className="w-full py-3 text-[10px] uppercase tracking-[.14em] text-stone-500 hover:text-red-300">Decline this quote</button><p className="mt-3 text-center text-[10px] leading-4 text-stone-500">The deposit is credited 100% toward the final price.</p></div></section>;
}

function PaymentModal({ commission, onClose, onConfirm }: { commission: Commission; onClose: () => void; onConfirm: () => void }) {
  const booking = bookingForQuoteDollars(commission.bench_amount ?? 0);
  const depositLabel = booking ? formatCents(booking.depositCents) : '';
  return <div className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="deposit-title"><div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-[#121214] p-6 shadow-2xl"><div className="flex items-start justify-between"><div><div className="eyebrow text-amber-200">Secure your spot</div><h2 id="deposit-title" className="luxury-serif mt-2 text-3xl">Pay the deposit</h2></div><button type="button" onClick={onClose} aria-label="Close deposit dialog" className="text-stone-500"><X size={18} /></button></div><div className="mt-4 space-y-2 rounded-lg border border-amber-400/20 bg-amber-300/[.06] p-4 text-sm"><div className="flex items-center justify-between"><span className="text-stone-400">Deposit</span><strong className="mono text-xl text-amber-200">{depositLabel}</strong></div><p className="text-[11px] leading-5 text-stone-500">Design & reservation deposit (credited toward your total). When Stripe is connected this opens Checkout for this exact amount. Until then it is recorded on this device and no card is charged.</p></div><button type="button" onClick={onConfirm} className="atelier-cta mt-6 flex w-full items-center justify-center gap-2 px-4 py-4 text-[10px] font-bold uppercase tracking-[.15em]">Pay {depositLabel} design & reservation deposit</button></div></div>;
}

function ConfirmedDossier({ commission }: { commission: Commission }) {
  const booking = bookingForQuoteDollars(commission.bench_amount ?? 0);
  const balanceDueAtStudio = booking ? booking.counterBalanceDueCents / 100 : 0;
  const selectedWindow = commission.consultation_windows.find((w) => w.id === commission.selected_window);
  const windowLabel = selectedWindow?.label ?? 'Confirmed with atelier';
  const studioName = commission.jeweler_name ?? 'Official Bespoke Atelier Partner';
  const craftsman = commission.jeweler_craftsman ?? 'Michael Chen';
  const address = commission.jeweler_address ?? '720 Johnson St, Victoria, BC';
  const phone = commission.jeweler_phone ?? '250 555 0188';
  return <section className="mt-6 space-y-5"><div className="reveal-card"><div className="eyebrow text-emerald-200">Fitting Reserved · Production Initiated</div><h2 className="luxury-serif mt-2 text-3xl text-stone-100">Your appointment is confirmed.</h2><div className="mt-4 rounded-lg border border-amber-400/30 bg-amber-300/[.06] p-4"><div className="flex items-start gap-3"><CalendarPlus size={18} className="mt-0.5 shrink-0 text-amber-300" /><div><p className="text-sm font-medium text-amber-100">{windowLabel}</p><p className="mt-1 text-[11px] text-stone-400">Private atelier studio visit · wax fitting &amp; alloy sample review</p></div></div><div className="mt-3 flex flex-wrap gap-2"><a className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 px-3 py-2 text-[10px] uppercase tracking-wider text-stone-300 transition hover:border-amber-400/40" href={appointmentIcs(commission)} download="jwlr-fitting.ics"><CalendarPlus size={13} /> Add to calendar</a></div></div></div><div className="reveal-card"><div className="flex items-center gap-2"><Check size={14} className="text-emerald-300" /><span className="text-[10px] font-semibold uppercase tracking-[.12em] text-emerald-200">Verified Master Goldsmith · Greater Victoria</span></div><h3 className="luxury-serif mt-3 text-2xl text-stone-100">{studioName}</h3><p className="mt-1 text-xs text-stone-500">Private Atelier Studio · Downtown / Oak Bay Hub</p><div className="mt-4 space-y-1.5 text-sm text-stone-300"><p>Master Craftsman: {craftsman}</p><p>{address}</p><p>Direct studio line: {phone}</p></div><div className="mt-4 rounded-lg border border-zinc-800 bg-zinc-950/50 p-4 text-xs leading-5 text-stone-400"><strong className="block text-[10px] uppercase tracking-wider text-amber-200">Studio intake directions</strong><p className="mt-2">Bring photo ID and your confirmation reference ({commission.commission_id}). Ring sizing and wax model inspection take approximately 30 minutes. Street parking available on Fort St.</p></div></div><div className="reveal-card"><div className="eyebrow mb-4">Next Steps Timeline</div><ol className="space-y-4">{[ { num: '01', title: 'In-person wax fitting & alloy sample review', detail: `Upcoming appointment · ${windowLabel}`, status: 'current' as const }, { num: '02', title: 'Casting & stone setting', detail: '2–3 weeks after fitting approval', status: 'pending' as const }, { num: '03', title: 'Final counter inspection & balance payment', detail: `${formatCad(balanceDueAtStudio)} CAD collected at the counter after your final approval`, status: 'pending' as const } ].map((step) => <li key={step.num} className="flex gap-4"><div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-xs mono ${step.status === 'current' ? 'border-amber-300 bg-amber-300/15 text-amber-200' : 'border-zinc-700 text-stone-500'}`}>{step.status === 'current' ? <Check size={15} /> : step.num}</div><div><p className="text-sm font-medium text-stone-100">{step.title}</p><p className="mt-0.5 text-[11px] leading-5 text-stone-400">{step.detail}</p></div></li>)}</ol></div><div className="reveal-card"><div className="eyebrow mb-3 text-amber-200">Atelier Commission Pass</div><div className="space-y-3"><div className="flex items-center justify-between rounded-lg border border-emerald-400/20 bg-emerald-300/[.06] px-4 py-3"><span className="text-xs uppercase tracking-wider text-stone-400">Deposit Credited</span><strong className="mono text-lg text-emerald-200"><Money value={booking ? booking.depositCents / 100 : 0} /> CAD</strong></div><div className="flex items-center justify-between rounded-lg border border-amber-400/20 bg-amber-300/[.04] px-4 py-3"><span className="text-xs uppercase tracking-wider text-stone-400">Counter Balance Due</span><strong className="mono text-lg text-amber-200"><Money value={balanceDueAtStudio} /> CAD</strong></div></div><p className="mt-4 text-[10px] leading-5 text-stone-500">Present this pass at the atelier counter. Your booking deposit has been credited toward your ring. Pay the remaining balance directly via the in-store terminal after final inspection.</p><div className="mt-4 flex flex-wrap gap-3"><a className="inline-flex items-center gap-2 border border-zinc-800 px-3 py-2 text-[10px] uppercase tracking-wider text-stone-300" href={`https://maps.google.com/?q=${encodeURIComponent(address)}`} target="_blank" rel="noreferrer"><ExternalLink size={13} /> Open in Maps</a></div></div></section>;
}
function appointmentIcs(commission: Commission): string {
  const label = commission.consultation_windows.find((window) => window.id === commission.selected_window)?.label ?? 'Atelier fitting';
  const address = commission.jeweler_address ?? '720 Johnson St, Victoria, BC';
  const match = label.match(/([A-Za-z]+)\s+(\d{1,2})\s+·\s+(\d{1,2}):(\d{2})\s+(AM|PM)/i);
  const months: Record<string, number> = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
  let start = '';
  let end = '';
  if (match && months[match[1].slice(0, 3).toLowerCase()] != null) {
    let hour = Number(match[3]) % 12;
    if (match[5].toUpperCase() === 'PM') hour += 12;
    const when = new Date(new Date().getFullYear(), months[match[1].slice(0, 3).toLowerCase()], Number(match[2]), hour, Number(match[4]));
    if (when.getTime() < Date.now() - 86400000) when.setFullYear(when.getFullYear() + 1);
    const stamp = (date: Date) => `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}T${String(date.getHours()).padStart(2, '0')}${String(date.getMinutes()).padStart(2, '0')}00`;
    start = `DTSTART:${stamp(when)}`;
    end = `DTEND:${stamp(new Date(when.getTime() + 30 * 60 * 1000))}`;
  }
  const body = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//JWLR//Fitting//EN', 'BEGIN:VEVENT', `UID:${commission.commission_id}@jwlr.local`, `SUMMARY:Atelier fitting ${commission.commission_id}`, start, end, `LOCATION:${address}`, `DESCRIPTION:${label}`, 'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).join('\r\n');
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(body)}`;
}

function ClientConfirmedView({ commission, onBackToPieces }: { commission: Commission; onBackToPieces: () => void }) {
  return <main className="mx-auto w-full max-w-xl px-4 py-7"><button type="button" onClick={onBackToPieces} className="mb-6 flex items-center gap-2 text-[10px] uppercase tracking-[.16em] text-stone-500 hover:text-amber-200"><ArrowLeft size={14} /> Back to My Pieces</button><div className="eyebrow text-emerald-200">Commission {commission.commission_id}</div><h1 className="luxury-serif mt-2 text-4xl text-stone-100">Fitting Reserved · Production Initiated</h1>{commission.generated_image && <img src={commission.generated_image} alt="Approved studio render" className="mt-6 w-full rounded-xl border border-zinc-800" />}<ConfirmedDossier commission={commission} /></main>;
}

// ============= JEWELER PORTAL =============
function JewelerPortal({ leads, onInspect, partnerEmail, onSignOut }: { leads: Lead[]; onInspect: (lead: Lead) => void; partnerEmail: string | null; onSignOut: () => void }) {
  const [activeRegion, setActiveRegion] = useState('All');
  const portalRegions = ['All', ...regions];
  const regionCount = (region: string) => region === 'All' ? leads.length : leads.filter((lead) => lead.region?.toLowerCase().includes(region.toLowerCase())).length;
  const filteredLeads = activeRegion === 'All' ? leads : leads.filter((lead) => lead.region?.toLowerCase().includes(activeRegion.toLowerCase()));
  return <main className="mx-auto w-full max-w-3xl px-4 py-7"><div className="flex items-end justify-between gap-3"><div><div className="eyebrow">Jeweler network / inbound queue</div><h1 className="luxury-serif mt-2 text-4xl">Bench work orders</h1><p className="mt-2 text-xs text-stone-500">{partnerEmail}</p></div><button type="button" onClick={onSignOut} className="shrink-0 text-[10px] uppercase tracking-[.14em] text-stone-500 hover:text-amber-200">Sign out</button></div><div className="sticky top-0 z-30 mt-5 flex flex-wrap gap-2 border-b border-zinc-800/60 bg-[#080809]/90 py-3 backdrop-blur">{portalRegions.map((region) => <button key={region} onClick={() => setActiveRegion(region)} className={`rounded-full border px-3 py-1.5 text-[10px] font-medium uppercase tracking-[.12em] transition ${activeRegion === region ? 'border-amber-300/60 bg-amber-300/10 text-amber-200' : 'border-zinc-800 text-stone-500 hover:border-amber-400/30 hover:text-stone-300'}`}>{region === 'All' ? 'All Vancouver Island' : region} ({regionCount(region)})</button>)}</div><div className="mt-5 space-y-3">{filteredLeads.length === 0 ? <div className="rounded-xl border border-zinc-800 p-6 text-sm text-stone-500">No client commissions have been dispatched in this region yet.</div> : filteredLeads.map((lead) => <div key={lead.id} className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-4 hover:border-amber-400/40"><div className="flex gap-4"><img src={lead.imageUrl ?? '/jewlr-emblem.png'} alt="Commission concept" className="h-20 w-20 shrink-0 rounded-lg border border-zinc-800 object-cover" /><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm text-stone-200">Private Client Brief #{lead.id}</span><span className="inline-flex items-center gap-1 rounded-full border border-amber-400/30 bg-amber-300/[.08] px-2.5 py-1 text-[9px] font-medium uppercase tracking-[.08em] text-amber-200"><MapPin size={10} /> {lead.region}</span>{isQuoteReceived(lead.status) && <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-300/[.08] px-2.5 py-1 text-[9px] font-medium uppercase tracking-[.08em] text-emerald-200">Quote Sent • Awaiting Client Deposit</span>}{lead.status === 'deposit_secured' && <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-300/[.1] px-2.5 py-1 text-[9px] font-medium uppercase tracking-[.08em] text-amber-100">Deposit Secured</span>}{lead.status === 'declined' && <span className="inline-flex items-center gap-1 rounded-full border border-red-400/30 bg-red-300/[.08] px-2.5 py-1 text-[9px] font-medium uppercase tracking-[.08em] text-red-300">Declined</span>}</div><p className="mt-2 text-xs text-stone-400">{lead.specs.category} · {lead.specs.metal} · {lead.specs.stone} · {lead.specs.cut} · {lead.specs.carat}</p><p className="mt-1 text-xs text-stone-500">Target {lead.commission.configuration.budget} · Retail {formatCad(lead.breakdown.totalRetail)} CAD</p><button type="button" onClick={() => onInspect(lead)} className="mt-3 inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[.14em] text-amber-200">Inspect & Quote <ArrowRight size={13} /></button></div></div></div>)}</div></main>;
}

// ============= JEWELER WORK ORDER =============
function JewelerWorkOrder({ commission, onAccept, onDecline, onQuestion, onBack, isAdmin = false }: { commission: Commission; onAccept: (benchAmount: number, notes: string, windows: string[]) => void; onDecline: () => void; onQuestion: (notes: string) => void; onBack: () => void; isAdmin?: boolean }) {
  const clientRange = commission.estimate ? indicativeTotals(commission.estimate) : null;
  const floor = commission.estimate?.total ?? 0;
  const ceiling = commission.estimate?.maxEstimate ?? Math.round(floor * 1.28);
  const [amount, setAmount] = useState(String(commission.bench_amount ?? Math.round(floor || 0)));
  const [notes, setNotes] = useState(commission.bench_notes);
  const [windows, setWindows] = useState(() => buildDynamicConsultationWindows().map((slot) => slot.label));
  const benchAmount = Math.round(Number(amount) || 0);
  const outside = floor > 0 && benchAmount > 0 && (benchAmount < floor || benchAmount > ceiling);
  const booking = bookingForQuoteDollars(benchAmount);
  const partnerPercent = FEE_CONFIG.jwlr.partnerBps / 100;
  const tier = autoLockedTier(floor);
  const budgetLow = clientRange?.low ?? 0;
  const budgetHigh = clientRange?.high ?? 0;
  const tierLabel = `${tier.name} · Estimated budget ${formatCad(budgetLow)} – ${formatCad(budgetHigh)} CAD`;
  const city = cityFromRegion(commission.preferred_region);
  const paid = commission.deposit_status === 'secured' || commission.status === 'in_production' || commission.status === 'deposit_secured';
  const [shownName, setShownName] = useState(isAdmin || paid ? commission.client_name : 'Private client');
  useEffect(() => {
    if (!isAdmin && !paid) { setShownName('Private client'); return; }
    void fetchPartnerContact(commission.id).then((contact) => { if (contact?.name) setShownName(contact.name); });
  }, [commission.id, isAdmin, paid]);
  const arrangement = commission.configuration.gemstoneArrangement ?? 'center-and-accents';
  const isAccentsOnly = arrangement === 'accents-only';
  const accentLine = accentDetail(commission.configuration);
  const gemstoneSpecs = isAccentsOnly
    ? `No center stone. Accents: ${accentLine}`
    : `${commission.configuration.carat} ${commission.configuration.shape} ${commission.configuration.stoneType}. Accents: ${accentLine}`;
  return <main className="mx-auto w-full max-w-xl px-4 py-7"><button type="button" onClick={onBack} className="mb-6 flex items-center gap-2 text-[10px] uppercase tracking-wider text-stone-500"><ArrowLeft size={14} /> Back to queue</button><div className="eyebrow">Work order {commission.commission_id}</div><h1 className="luxury-serif mt-2 text-4xl">{commission.category} commission</h1><div className="mt-3 flex items-center gap-2"><span className="inline-flex items-center gap-1 rounded-full border border-amber-400/30 bg-amber-300/[.08] px-2.5 py-1 text-[9px] font-medium uppercase tracking-[.08em] text-amber-200"><MapPin size={10} /> {city}</span><span className="text-[10px] uppercase tracking-[.1em] text-stone-600">Private Client Brief #{commission.commission_id}</span></div><div className="mt-5 space-y-4">{commission.generated_image && <img src={commission.generated_image} alt="Concept render" className="w-full rounded-xl border border-zinc-800" />}{commission.reference_image && <img src={commission.reference_image} alt="Client reference" className="max-h-64 w-full rounded-xl border border-zinc-800 object-cover" />}<section className="flow-card"><div className="grid grid-cols-2 gap-4 text-sm"><p><span className="eyebrow block">Client</span><span className="mt-2 block text-stone-200">{shownName}</span></p><p><span className="eyebrow block">Region</span><span className="mt-2 block text-stone-200">{city}</span></p><p><span className="eyebrow block">Target tier</span><span className="mt-2 block text-stone-200">{tierLabel}</span></p><p><span className="eyebrow block">Metal / size</span><span className="mt-2 block text-stone-200">{commission.configuration.metal.label} · {commission.configuration.size}</span></p></div><div className="mt-4 rounded-lg border border-amber-400/20 bg-amber-300/[.06] px-4 py-3 text-sm"><span className="eyebrow block text-amber-200">Target tier</span><span className="mt-1 block text-lg text-amber-100">{tier.name}</span><span className="mt-1 block text-xs text-stone-400">Estimated budget {formatCad(budgetLow)} – {formatCad(budgetHigh)} CAD</span></div><p className="mt-5 border-l border-amber-400/40 pl-3 text-sm leading-6 text-stone-400">{commission.prompt || 'No additional client notes.'}</p></section><section className="flow-card"><div className="eyebrow">Technical intake</div><h2 className="luxury-serif mt-2 text-3xl text-stone-100">Artisan Specification Brief</h2><dl className="mt-5 divide-y divide-white/10 text-sm"><SpecRow label={commission.category === 'Pendant / Medallion' ? 'Pendant dimensions' : commission.category === 'Ring' ? 'Target finger size' : 'Size'} value={commission.category === 'Pendant / Medallion' ? `${commission.configuration.size.replace(/^.*?·\s*/, '')} (bench reference)` : `${commission.configuration.size} (bench reference)`} /><SpecRow label="Casting target" value={`~${commission.estimate?.weight.toFixed(1) ?? '6.0'}g ${commission.configuration.metal.label}`} /><SpecRow label="Gemstone specs" value={gemstoneSpecs} /><SpecRow label="Architecture / setting" value={`${designSettingLabel(commission.configuration)}${commission.category === 'Pendant / Medallion' ? ', with an integrated bail' : commission.category === 'Ring' ? ' with an ergonomic ring shank' : ''}`} /><SpecRow label="Surface finish" value="High-polish interior, directional satin exterior" /></dl></section><section className="flow-card"><div className="eyebrow">Your quote</div><div className="mt-4 rounded-lg border border-amber-400/20 bg-amber-300/[.06] px-4 py-3 text-sm"><span className="eyebrow block text-amber-200">Target tier</span><span className="mt-1 block text-lg text-amber-100">{tierLabel}</span><span className="mt-2 block text-xs text-stone-400">A whole-dollar quote outside this range is allowed. The client re-approves it before a deposit is requested.</span></div><label className="mt-4 block"><span className="eyebrow mb-2 block">Submit Final Atelier Quote [ $___ CAD ]</span><span className="text-[10px] text-stone-500 block mb-2">Whole dollars.</span><input type="number" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder={String(Math.round(floor || 0))} step={1} className="w-full rounded-lg border border-zinc-800 bg-zinc-900/90 px-3.5 py-3 text-sm text-stone-200 outline-none focus:border-amber-400/60" /></label>{outside && <p className="mt-2 text-[11px] text-amber-100">This quote is outside the estimated budget. The client will be asked to approve it before paying the deposit.</p>}{booking && <div className="mt-4 space-y-2 rounded-lg border border-zinc-800 bg-zinc-950/50 p-4 text-xs"><div className="flex justify-between text-stone-400"><span>Your quote</span><span className="mono">{formatCents(booking.partnerQuoteCents)}</span></div><div className="flex justify-between text-stone-400"><span>{FEE_CONFIG.jwlr.partnerFeeMode === 'deducted_from_counter_balance' ? "Our fee was already collected online with the client's deposit." : `JWLR lead fee (${partnerPercent}%):`}</span><span className="mono">{FEE_CONFIG.jwlr.partnerFeeMode === 'deducted_from_counter_balance' ? '' : `-${formatCents(booking.partnerFeeCents)}`}</span></div><p className="text-[10px] leading-4 text-stone-500">{FEE_CONFIG.jwlr.partnerFeeMode === 'deducted_from_counter_balance' ? '' : 'Invoiced after the contract is signed.'}</p><div className="flex justify-between text-stone-300"><span>You collect from the client at the counter</span><span className="mono">{formatCents(booking.counterBalanceDueCents)}</span></div><div className="flex justify-between border-t border-white/10 pt-2 font-medium text-amber-100"><span>Your net after the lead fee</span><span className="mono">{formatCents(booking.partnerNetCents)}</span></div></div>}<label className="mt-5 block"><span className="eyebrow mb-2 block">Jeweler notes (optional)</span><textarea value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Describe finishing and fabrication details..." className="min-h-28 w-full rounded-lg border border-zinc-800 bg-zinc-900/90 p-3 text-sm text-stone-200 outline-none focus:border-amber-400/60" /></label><div className="mt-5 space-y-3"><span className="eyebrow block">Consultation / fitting windows</span>{windows.map((window, index) => <input key={index} value={window} onChange={(event) => setWindows(windows.map((current, currentIndex) => currentIndex === index ? event.target.value : current))} className="w-full rounded-lg border border-zinc-800 bg-zinc-900/90 px-3.5 py-3 text-sm text-stone-200 outline-none focus:border-amber-400/60" />)}</div><div className="w-full pt-4 pb-12"><div className="mt-6 grid gap-3 sm:grid-cols-2"><button type="button" onClick={onDecline} style={{ touchAction: 'manipulation', WebkitTapHighlightColor: 'transparent' }} className="border border-zinc-700 px-4 py-4 text-[10px] font-semibold uppercase tracking-wider text-stone-400">Not available</button><button type="button" onClick={() => onQuestion(notes)} className="border border-zinc-700 px-4 py-4 text-[10px] font-semibold uppercase tracking-wider text-stone-300">Question</button><button type="button" onClick={() => onAccept(benchAmount, notes, windows)} disabled={benchAmount <= 0 || !booking} style={{ touchAction: 'manipulation', WebkitTapHighlightColor: 'transparent' }} className="atelier-cta px-4 py-4 text-[10px] font-semibold uppercase tracking-wider disabled:cursor-not-allowed disabled:opacity-40">Accept and quote</button></div></div></section></div></main>;
}

// ============= JEWELER OUTBOUND (post-accept confirmation) =============
function JewelerOutbound({ commission, onBackToQueue, onPreviewClient }: { commission: Commission; onBackToQueue: () => void; onPreviewClient: () => void }) {
  const booking = bookingForQuoteDollars(commission.bench_amount ?? 0);
  const partnerPercent = FEE_CONFIG.jwlr.partnerBps / 100;
  return <main className="mx-auto w-full max-w-xl px-4 py-7"><div className="eyebrow">Quote transmitted</div><h1 className="luxury-serif mt-2 text-4xl text-stone-100">Bench quote sent to client.</h1><div className="mt-5 rounded-xl border border-emerald-400/30 bg-emerald-300/[.06] p-5"><div className="status-pill text-emerald-200">Quote Ready • Awaiting Client Deposit</div><div className="mt-4 space-y-3 text-sm"><div className="flex justify-between text-stone-400"><span>Your quote</span><span className="mono">{booking ? formatCents(booking.partnerQuoteCents) : ''}</span></div><div className="flex justify-between text-stone-400"><span>JWLR lead fee ({partnerPercent}%)</span><span className="mono">{booking ? `-${formatCents(booking.partnerFeeCents)}` : ''}</span></div><div className="flex justify-between border-t border-amber-400/20 pt-3 font-medium text-amber-100"><span>Your net after the lead fee</span><span className="mono">{booking ? formatCents(booking.partnerNetCents) : ''}</span></div></div>{commission.consultation_windows.length > 0 && <div className="mt-4 border-t border-white/10 pt-4"><div className="eyebrow mb-2">Selected fitting windows</div><div className="space-y-1.5 text-xs text-stone-400">{commission.consultation_windows.map((w) => <p key={w.id}>{w.label}</p>)}</div></div>}<p className="mt-4 text-xs leading-5 text-stone-500">The client will see their price on their commission page and can pay a deposit to secure the spot. That deposit is credited in full toward the final price.</p></div><div className="mt-6 space-y-3"><button type="button" onClick={onPreviewClient} className="atelier-cta w-full px-4 py-4 text-[10px] font-semibold uppercase tracking-[.14em]">Preview Client Deposit Screen <ArrowRight size={14} /></button><button type="button" onClick={onBackToQueue} className="w-full border border-zinc-700 px-4 py-4 text-[10px] font-semibold uppercase tracking-[.14em] text-stone-300">Back to Inbound Queue</button></div></main>;
}

// ============= CLIENT PIECES GALLERY =============
function ClientPiecesGallery({ liveCommission, onViewBrief, onStartNew }: { liveCommission: Commission | null; onViewBrief: (commission: Commission) => void; onStartNew: () => void }) {
  const piecesById = new Map<string, Commission>();
  for (const piece of readLocalCommissions()) piecesById.set(piece.commission_id, piece);
  if (liveCommission) piecesById.set(liveCommission.commission_id, liveCommission);
  const pieces = Array.from(piecesById.values()).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  if (pieces.length === 0) return <main className="mx-auto w-full max-w-xl px-4 py-12"><div className="text-center"><div className="eyebrow mb-4">Your collection</div><h1 className="luxury-serif text-5xl text-stone-100">My Pieces</h1><p className="mx-auto mt-4 max-w-sm text-sm leading-6 text-stone-500">No bespoke pieces created yet. Start your first custom design and it will appear here.</p><button type="button" onClick={onStartNew} className="atelier-cta mt-8 inline-flex items-center gap-2 px-6 py-4 text-[10px] font-semibold uppercase tracking-[.16em]">Start a Custom Design <ArrowRight size={14} /></button></div></main>;
  return <main className="mx-auto w-full max-w-3xl px-4 py-7"><div className="eyebrow">Your collection</div><h1 className="luxury-serif mt-2 text-4xl text-stone-100">My Pieces</h1><div className="mt-6 grid gap-4 sm:grid-cols-2">{pieces.map((piece) => {
    const quoteReady = isQuoteReceived(piece.status);
    const isSnakeRing = piece.configuration.motif.toLowerCase().includes('serpent') || piece.configuration.motif.toLowerCase().includes('snake');
    const pieceTitle = isSnakeRing ? `${piece.configuration.metal.label} Coiled Serpent Ring` : `${piece.configuration.metal.label} ${piece.category}`;
    const accentSummary = accentDetail(piece.configuration); const accentLabel = accentSummary === 'None' || accentSummary === 'None selected' ? '' : ` · ${accentSummary}`;
    const stoneDetails = isNoStone(piece.configuration.stoneType) ? `Solid metalwork${accentLabel}` : `${piece.configuration.stoneType} · ${piece.configuration.carat} ${piece.configuration.shape}${accentLabel}`;
    const inProduction = piece.status === 'in_production';
    const statusColor = inProduction || piece.status === 'deposit_secured' ? 'border-sky-400/30 bg-sky-300/[.08] text-sky-200' : quoteReady ? 'border-amber-300/60 bg-amber-300/[.1] text-amber-100' : 'border-amber-400/30 bg-amber-300/[.08] text-amber-200';
    const statusLabel = inProduction ? 'FITTING CONFIRMED · IN PRODUCTION' : piece.status === 'deposit_secured' ? 'In Production (Deposit Paid)' : quoteReady ? 'QUOTE READY FOR REVIEW' : 'IN ATELIER REVIEW';
    const statusIcon = inProduction || piece.status === 'deposit_secured' ? '⚒' : '✦';
    const selectedWindow = piece.consultation_windows.find((w) => w.id === piece.selected_window);
    const subtitle = inProduction ? `Appointment: ${selectedWindow?.label ?? 'Confirmed with atelier'} · Studio Address Unlocked` : '';
    return <div key={piece.commission_id} className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-4 hover:border-amber-400/40 transition"><div className="flex gap-4"><img src={piece.generated_image ?? '/jewlr-emblem.png'} alt={piece.render_label} className="h-20 w-20 shrink-0 rounded-lg border border-zinc-800 object-cover" /><div className="min-w-0 flex-1"><p className="text-sm text-stone-200">{pieceTitle}</p><p className="mt-1 text-xs text-stone-500">{stoneDetails}</p><span className={`mt-3 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[9px] font-medium uppercase tracking-[.08em] ${statusColor}`}>{statusIcon} {statusLabel}</span>{inProduction && subtitle && <span className="mt-2 block text-[10px] uppercase tracking-[.1em] text-sky-200/80">{subtitle}</span>}{!inProduction && quoteReady && <span className="mt-2 block text-[10px] uppercase tracking-[.1em] text-amber-200">Your price is ready · review it and secure your spot</span>}<button type="button" onClick={() => onViewBrief(piece)} className="mt-3 inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[.14em] text-amber-200">{inProduction ? 'View Production Dashboard' : quoteReady ? 'Review Quote & Reserve Fitting' : 'View Brief & Details'} <ArrowRight size={13} /></button></div></div></div>;
  })}</div></main>;
}

function MissingBrief({ id, onStudio, onPieces }: { id: string; onStudio: () => void; onPieces: () => void }) {
  return <main className="mx-auto w-full max-w-xl px-4 py-16 text-center"><div className="eyebrow">Brief not on this device</div><h1 className="luxury-serif mt-3 text-4xl text-stone-100">We could not open {id || 'that link'}.</h1><p className="mx-auto mt-4 max-w-md text-sm leading-6 text-stone-400">Commissions saved in this browser can be opened from My Pieces. A link from another device appears after Supabase is configured and the brief has synced.</p><div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center"><button type="button" onClick={onPieces} className="atelier-cta px-5 py-3 text-[10px] font-semibold uppercase tracking-[.16em]">My Pieces</button><button type="button" onClick={onStudio} className="border border-zinc-700 px-5 py-3 text-[10px] uppercase tracking-[.16em] text-stone-300">Back to the studio</button></div></main>;
}

export default App;
