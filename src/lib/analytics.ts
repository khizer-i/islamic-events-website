/**
 * Google Analytics events for the actions that matter: submissions,
 * calendar adds, shares and sign-ups. Page views are tracked already by the
 * gtag snippet in app/layout.tsx; Vercel Analytics only records custom
 * events on Pro, so these go to GA alone.
 *
 * Never throws and does nothing if GA is blocked (ad blockers, refused
 * cookies), so tracking can never break a form or a link.
 */

type Params = Record<string, string | number | boolean | undefined>;

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
  }
}

export function track(name: string, params: Params = {}): void {
  try {
    window.gtag?.("event", name, params);
  } catch {
    // Analytics must never get in the way.
  }
}
