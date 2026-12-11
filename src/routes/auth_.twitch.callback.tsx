import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { toast } from "sonner";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { completeTwitchConnect } from "@/lib/twitch.functions";
import { errorMessage } from "@/lib/format";
import { privateSeo } from "@/lib/seo";

// Twitch sends the streamer back here after "Connect Twitch".
export const Route = createFileRoute("/auth_/twitch/callback")({
  validateSearch: z.object({
    code: z.string().max(200).optional().catch(undefined),
    state: z.string().max(100).optional().catch(undefined),
    error: z.string().max(100).optional().catch(undefined),
  }),
  head: () => privateSeo("Connecting Twitch", "Finishing the connection to your Twitch account."),
  component: TwitchCallback,
});

function TwitchCallback() {
  const { code, state, error } = Route.useSearch();
  const { user, loading, refresh } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [problem, setProblem] = useState<string | null>(
    error
      ? "Twitch connection was cancelled."
      : !code || !state
        ? "This link is incomplete."
        : null,
  );
  const started = useRef(false);

  useEffect(() => {
    if (problem || loading || started.current || !code || !state) return;
    if (!user) {
      setProblem("Sign in to the Tavern first, then press Connect Twitch again.");
      return;
    }
    started.current = true;
    void completeTwitchConnect({ data: { code, state } })
      .then(async (result) => {
        await queryClient.invalidateQueries({ queryKey: ["my-twitch"] });
        await refresh();
        toast.success(`Twitch connected: ${result.displayName}`);
        await navigate({ to: "/streamer", search: { tab: "profile" }, replace: true });
      })
      .catch((caught: unknown) => setProblem(errorMessage(caught)));
  }, [code, state, problem, loading, user, navigate, queryClient, refresh]);

  return (
    <div className="section-shell max-w-xl py-20">
      <section className="panel p-6 text-center sm:p-8">
        <h1 className="display-title text-2xl">
          {problem ? "Twitch wasn't connected" : "Connecting Twitch…"}
        </h1>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          {problem ?? "Just a moment while we check your Twitch account."}
        </p>
        {problem && (
          <Button asChild className="mt-6">
            <Link to="/streamer" search={{ tab: "profile" }}>
              Back to the Streamer panel
            </Link>
          </Button>
        )}
      </section>
    </div>
  );
}
