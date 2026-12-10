import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Cookie } from "lucide-react";
import { useConsent } from "@/hooks/use-consent";
import { onOpenCookieSettings, saveConsent } from "@/lib/consent";
import { Button } from "@/components/ui/button";

export function CookieBanner() {
  const { ready, consent } = useConsent();
  const [settingsOpen, setSettingsOpen] = useState(false);
  useEffect(() => onOpenCookieSettings(() => setSettingsOpen(true)), []);

  if (!ready || (consent && !settingsOpen)) return null;

  function choose(analytics: boolean) {
    saveConsent(analytics);
    setSettingsOpen(false);
  }

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-labelledby="cookie-title"
      className="fixed inset-x-0 bottom-0 z-[60] p-3 sm:p-4"
    >
      <div className="mx-auto max-w-3xl rounded-xl border border-primary/30 bg-card p-5 shadow-2xl shadow-black/60 sm:p-6">
        <div className="flex items-start gap-3">
          <Cookie className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
          <div className="min-w-0">
            <h2 id="cookie-title" className="font-editorial text-lg font-bold">
              Your privacy, your choice
            </h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              We only store what the site needs to work, like keeping you signed in. If you allow
              it, we also count visitors live with an anonymous ID kept in your browser, so
              streamers can see how many people are around. No ads and no tracking across other
              sites.{" "}
              <Link
                to="/privacy"
                hash="cookies"
                className="font-semibold text-primary underline-offset-4 hover:underline"
              >
                Read the privacy policy
              </Link>
            </p>
            {consent && (
              <p className="mt-2 text-xs text-muted-foreground">
                Current choice: {consent.analytics ? "visitor count allowed" : "necessary only"}.
              </p>
            )}
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <Button variant="outline" onClick={() => choose(false)}>
                Necessary only
              </Button>
              <Button onClick={() => choose(true)}>Allow visitor count</Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
