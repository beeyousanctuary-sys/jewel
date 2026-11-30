/** Server-side render rules. The edge function uses the same numbers. Clearing browser storage does not reset a row keyed by device or IP. */

export const FREE_RENDERS = 3;
export const CREDIT_PACK_RENDERS = 15;
export const MAX_REDESIGNS_PER_SESSION = 3;
export const CREDIT_PACK_PRICE_ID = 'price_1Uf1ZhPNrIXhipvF4aV7itR0';
export const CREDIT_PACK_CENTS = 1000;

export type RenderAccount = {
  freeUsed: number;
  creditsRemaining: number;
  sessionId: string;
  redesignsUsed: number;
};

export type RenderDecision =
  | { ok: true; account: RenderAccount; source: 'free' | 'credit' }
  | { ok: false; reason: 'credits_required' | 'redesign_limit' };

export const decideRender = (account: RenderAccount, isRedesign: boolean): RenderDecision => {
  if (isRedesign && account.redesignsUsed >= MAX_REDESIGNS_PER_SESSION) return { ok: false, reason: 'redesign_limit' };
  const next: RenderAccount = {
    ...account,
    redesignsUsed: isRedesign ? account.redesignsUsed + 1 : account.redesignsUsed,
  };
  if (account.freeUsed < FREE_RENDERS) {
    next.freeUsed = account.freeUsed + 1;
    return { ok: true, account: next, source: 'free' };
  }
  if (account.creditsRemaining > 0) {
    next.creditsRemaining = account.creditsRemaining - 1;
    return { ok: true, account: next, source: 'credit' };
  }
  return { ok: false, reason: 'credits_required' };
};

export const addCreditPack = (account: RenderAccount): RenderAccount => ({
  ...account,
  creditsRemaining: account.creditsRemaining + CREDIT_PACK_RENDERS,
});
