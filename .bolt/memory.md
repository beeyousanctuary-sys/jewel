# Project memory

## Product intent & audience

- **JEWELR**: luxury custom jewelry web application.
- Core features: client studio configurator, Google Gemini API integration, deterministic pricing engine, jeweler portal.
- Payments via Stripe are planned (deposits, credit packs, webhooks) but not yet wired.

## Brand personality & voice

- Luxury, bespoke, refined; not cookie-cutter.
- Production-quality presentation expected for all designs.

## Visual design & UX direction

- Aesthetic: high-end, bespoke jewelry; polished and distinctive.
- Stack defaults: JSX + Tailwind CSS classes, React hooks, lucide-react icons.
- Avoid extra UI/icon/theme packages unless explicitly requested.

## Decisions, constraints & rationale

- Stripe client-side publishable key alone is insufficient; secure server-side Stripe connection via `bolt.new/setup/stripe` is required before building live payments.
- No code changes made until Stripe backend setup is complete.
- Never store or expose secrets (e.g., Stripe keys) in the app or memory.
- Path alias `@/` maps to `src/`; prefer it over deep relative imports.

## Open questions & assumptions

- Stripe server-side setup status: pending user action.
- Details of the "blueprint implementation" (payment flows, credit packs, deposit logic) to be confirmed once Stripe is connected.