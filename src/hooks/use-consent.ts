import { useEffect, useState } from "react";
import { onConsentChange, readConsent, type Consent } from "@/lib/consent";

/** The visitor's cookie choice. `ready` is false during SSR and the first client render. */
export function useConsent() {
  const [state, setState] = useState<{ ready: boolean; consent: Consent | null }>({
    ready: false,
    consent: null,
  });
  useEffect(() => {
    setState({ ready: true, consent: readConsent() });
    return onConsentChange((consent) => setState({ ready: true, consent }));
  }, []);
  return state;
}
