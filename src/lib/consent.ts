// Cookie / local storage consent. The site only stores what it needs to work
// (sign-in session, consent choice itself) unless the visitor allows the live
// visitor count, which keeps an anonymous id in localStorage.

export const consentStorageKey = "crystal-tavern:consent";
export const visitorStorageKey = "crystal-tavern:visitor";
const consentVersion = 1;
const changeEvent = "crystal-tavern:consent-change";
const openEvent = "crystal-tavern:open-cookie-settings";

export type Consent = { version: number; analytics: boolean; decidedAt: string };

export function parseConsent(value: string | null): Consent | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as Partial<Consent>;
    if (
      parsed.version !== consentVersion ||
      typeof parsed.analytics !== "boolean" ||
      typeof parsed.decidedAt !== "string"
    )
      return null;
    return { version: parsed.version, analytics: parsed.analytics, decidedAt: parsed.decidedAt };
  } catch {
    return null;
  }
}

export function readConsent(): Consent | null {
  try {
    return parseConsent(localStorage.getItem(consentStorageKey));
  } catch {
    return null;
  }
}

export function saveConsent(analytics: boolean): Consent {
  const consent: Consent = {
    version: consentVersion,
    analytics,
    decidedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(consentStorageKey, JSON.stringify(consent));
    if (!analytics) localStorage.removeItem(visitorStorageKey);
  } catch {
    // Storage blocked: the choice still applies for this page view.
  }
  window.dispatchEvent(new CustomEvent<Consent>(changeEvent, { detail: consent }));
  return consent;
}

export function onConsentChange(listener: (consent: Consent) => void) {
  const handler = (event: Event) => listener((event as CustomEvent<Consent>).detail);
  window.addEventListener(changeEvent, handler);
  return () => window.removeEventListener(changeEvent, handler);
}

export function openCookieSettings() {
  window.dispatchEvent(new Event(openEvent));
}

export function onOpenCookieSettings(listener: () => void) {
  window.addEventListener(openEvent, listener);
  return () => window.removeEventListener(openEvent, listener);
}
