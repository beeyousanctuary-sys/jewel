export const REFUND_TEXT = 'Your deposit is refunded in full if no jeweler can take your brief, if your jeweler cancels, or if you cancel at least 48 hours before your consultation. Otherwise it is non-refundable but credited in full toward your total if you rebook with the same jeweler within 90 days.';

const Page = ({ title, children }: { title: string; children: string }) => (
  <main className="mx-auto w-full max-w-xl px-4 py-10">
    <div className="eyebrow">JWLR</div>
    <h1 className="luxury-serif mt-2 text-4xl text-stone-100">{title}</h1>
    <p className="mt-6 text-sm leading-7 text-stone-300">{children}</p>
    <p className="mt-6 text-[11px] leading-5 text-stone-500">This wording is a draft for the owner to approve. It should be reviewed by a British Columbia lawyer before it is treated as the studio's policy.</p>
  </main>
);

export function RefundPolicy() {
  return <Page title="Refund policy">{REFUND_TEXT}</Page>;
}

export function PrivacyPolicy() {
  return <Page title="Privacy">JWLR stores the design brief you submit, the city you choose, and the contact details you give when you save a concept or send the brief. A jeweller sees the design, the budget range, and the city. Your name, phone, and email stay hidden from that jeweller until a deposit is paid. Payments are handled by Stripe. We do not ask for a card number on this page.</Page>;
}

export function TermsOfService() {
  return <Page title="Terms">A concept render is a visual and pricing guideline. Final dimensions and the making price are confirmed by the local jeweller who accepts the brief. The design and reservation deposit is credited in full toward your total. The jeweller is invoiced for the lead referral after the contract is signed.</Page>;
}

export function StudioFooter({ onOpen }: { onOpen: (path: '/refund-policy' | '/privacy' | '/terms') => void }) {
  return (
    <footer className="mx-auto flex w-full max-w-xl flex-wrap justify-center gap-x-4 gap-y-2 px-4 py-8 text-[10px] uppercase tracking-[.14em] text-stone-500">
      <button type="button" onClick={() => onOpen('/refund-policy')} className="hover:text-amber-200">Refund policy</button>
      <button type="button" onClick={() => onOpen('/privacy')} className="hover:text-amber-200">Privacy</button>
      <button type="button" onClick={() => onOpen('/terms')} className="hover:text-amber-200">Terms</button>
    </footer>
  );
}
