import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Gem } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { privateSeo } from "@/lib/seo";
import { saveUnknownBan } from "@/lib/ban-notice";

export const Route = createFileRoute("/auth_/callback")({
  head: () =>
    privateSeo("Completing Sign In", "Completing your secure sign in to The Crystal Tavern."),
  component: AuthCallback,
});

function AuthCallback() {
  const navigate = useNavigate();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    void supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) {
        // A banned account coming back from Google: show the "banned" page.
        const answer = new URLSearchParams(
          `${window.location.search.slice(1)}&${window.location.hash.slice(1)}`,
        );
        if (/banned/i.test(answer.get("error_description") ?? "")) {
          saveUnknownBan();
          await navigate({ to: "/", replace: true });
          return;
        }
        setFailed(true);
        return;
      }
      const stored = sessionStorage.getItem("crystal-tavern:post-auth") ?? "/profile";
      sessionStorage.removeItem("crystal-tavern:post-auth");
      const destination = stored.startsWith("/") && !stored.startsWith("//") ? stored : "/profile";
      await navigate({ to: destination, replace: true });
    });
  }, [navigate]);
  return (
    <div className="section-shell flex min-h-[65vh] items-center justify-center">
      <div className="text-center">
        <Gem className="mx-auto size-8 animate-pulse text-primary" />
        <h1 className="display-title mt-5 text-2xl">
          {failed ? "We couldn't complete sign in" : "Opening the gates…"}
        </h1>
        {failed && (
          <Link to="/auth" className="mt-4 inline-block text-sm font-bold text-primary">
            Return to sign in
          </Link>
        )}
      </div>
    </div>
  );
}
