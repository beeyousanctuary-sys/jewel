const fired = new Set<string>();

const pixelId = (): string => import.meta.env.VITE_META_PIXEL_ID ?? '';

const ensurePixel = (id: string): void => {
  if (typeof window === 'undefined' || window.fbq) return;
  const script = document.createElement('script');
  script.async = true;
  script.src = 'https://connect.facebook.net/en_US/fbevents.js';
  document.head.appendChild(script);
  const fbq = (...args: unknown[]) => {
    const queue = (fbq as unknown as { queue?: unknown[] });
    queue.queue = queue.queue ?? [];
    queue.queue.push(args);
  };
  window.fbq = fbq;
  window.fbq('init', id);
  window.fbq('track', 'PageView');
};

/** Fires each event once per page load for this brief. No pixel is loaded until an id is set. */
export const trackOnce = (event: 'Lead' | 'InitiateCheckout' | 'Purchase', briefId: string): void => {
  const id = pixelId();
  if (!id) return;
  const key = `${event}:${briefId}`;
  if (fired.has(key)) return;
  fired.add(key);
  ensurePixel(id);
  window.fbq?.('track', event);
};

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
  }
}
