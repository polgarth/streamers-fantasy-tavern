import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Lock, Paintbrush, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { myPlanQuery } from "@/lib/account.functions";
import { myCustomCssQuery, saveMyCustomCss } from "@/lib/profile-css.functions";
import {
  allowedImageHosts,
  customCssMaxLength,
  profileCssExample,
  profileCssHooks,
  sanitizeProfileCss,
} from "@/lib/profile-css";
import { errorMessage } from "@/lib/format";

/** My profile → Profile look: custom CSS for the public profile (3-month plan). */
export function ProfileLook() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const { data: plan } = useQuery(myPlanQuery());
  const allowed = plan?.features.includes("profile_customization") ?? false;
  const { data: saved } = useQuery({ ...myCustomCssQuery(), enabled: allowed });
  const [css, setCss] = useState("");
  const [busy, setBusy] = useState(false);
  const [kept, setKept] = useState<number | null>(null);
  useEffect(() => setCss(saved ?? ""), [saved]);
  if (!profile || !plan) return null;

  async function save(next: string) {
    setBusy(true);
    try {
      await saveMyCustomCss({ data: { css: next } });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["my-custom-css"] }),
        queryClient.invalidateQueries({ queryKey: ["public-profile", profile!.username] }),
      ]);
      const rules = sanitizeProfileCss(next).split("\n").filter(Boolean).length;
      setKept(next.trim() ? rules : null);
      toast.success(next.trim() ? "Profile look saved" : "Profile look cleared");
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel p-6 sm:p-8">
      <p className="eyebrow">Make it yours</p>
      <h2 className="display-title mt-3 flex items-center gap-2 text-3xl">
        <Paintbrush className="size-6 text-primary" />
        Profile look
      </h2>
      <p className="mt-3 text-sm leading-6 text-muted-foreground">
        Style your public profile with your own CSS: colours, backgrounds, fonts, borders,
        animations. It only changes your profile page, never the rest of the Tavern.
      </p>
      {!allowed ? (
        <p className="mt-5 flex items-start gap-2 rounded-md border bg-background/40 p-4 text-sm text-muted-foreground">
          <Lock className="mt-0.5 size-4 shrink-0 text-primary" />
          Custom profile styles come with the 3-month and yearly plans.
        </p>
      ) : (
        <>
          <textarea
            aria-label="Custom CSS"
            spellCheck={false}
            className="form-field mt-5 h-72 font-mono text-xs leading-5"
            maxLength={customCssMaxLength}
            value={css}
            onChange={(event) => {
              setCss(event.target.value);
              setKept(null);
            }}
            placeholder={profileCssExample}
          />
          <div className="mt-1.5 flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
            <span>
              {css.length.toLocaleString()} / {customCssMaxLength.toLocaleString()} characters
            </span>
            {kept !== null && (
              <span>
                {kept} {kept === 1 ? "rule" : "rules"} applied; anything not allowed was skipped.
              </span>
            )}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              type="button"
              disabled={busy || css === (saved ?? "")}
              onClick={() => void save(css)}
            >
              {busy ? "Saving…" : "Save"}
            </Button>
            {!css.trim() && (
              <Button type="button" variant="outline" onClick={() => setCss(profileCssExample)}>
                <Wand2 />
                Start from an example
              </Button>
            )}
            {(saved ?? "") !== "" && (
              <Button
                type="button"
                variant="ghost"
                disabled={busy}
                onClick={() => {
                  if (window.confirm("Remove your custom profile look?")) {
                    setCss("");
                    void save("");
                  }
                }}
              >
                Clear
              </Button>
            )}
            <Button asChild variant="outline">
              <Link to="/members/$username" params={{ username: profile.username }}>
                See my profile <ExternalLink />
              </Link>
            </Button>
          </div>
          <details className="mt-6 rounded-md border bg-background/40 p-4 text-sm">
            <summary className="cursor-pointer font-semibold">
              What you can style, and the rules
            </summary>
            <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
              {profileCssHooks.map((hook) => (
                <li key={hook.selector} className="min-w-0 text-xs text-muted-foreground">
                  <code className="text-primary">{hook.selector}</code> {hook.what}
                </li>
              ))}
            </ul>
            <ul className="mt-4 list-disc space-y-1 pl-5 text-xs leading-5 text-muted-foreground">
              <li>
                <code>#profile-custom</code> is your whole profile; set colour variables there, like{" "}
                <code>--primary</code>.
              </li>
              <li>
                Everything stays inside your profile area; fixed or sticky positioning is skipped.
              </li>
              <li>The Follow and Message buttons always stay visible and can&apos;t be styled.</li>
              <li>Images only over https from: {allowedImageHosts.join(", ")}.</li>
              <li>
                @import and web fonts from other sites are skipped. @media and @keyframes work.
              </li>
              <li>Your look shows while your plan is active and comes back when you renew.</li>
            </ul>
          </details>
        </>
      )}
    </section>
  );
}
