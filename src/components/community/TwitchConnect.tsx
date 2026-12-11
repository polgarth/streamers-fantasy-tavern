import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, Link2, Unlink } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/components/auth-provider";
import { disconnectTwitch, myTwitchQuery, startTwitchConnect } from "@/lib/twitch.functions";
import { errorMessage, formatDate } from "@/lib/format";

/** Inside "Where you stream": connect a Twitch account to verify the channel and go live automatically. */
export function TwitchConnect() {
  const queryClient = useQueryClient();
  const { refresh } = useAuth();
  const { data, isLoading } = useQuery(myTwitchQuery());
  const [busy, setBusy] = useState(false);

  async function connect() {
    setBusy(true);
    try {
      const { url } = await startTwitchConnect();
      window.location.assign(url);
    } catch (error) {
      toast.error(errorMessage(error));
      setBusy(false);
    }
  }

  async function disconnect() {
    setBusy(true);
    try {
      await disconnectTwitch();
      await queryClient.invalidateQueries({ queryKey: ["my-twitch"] });
      await refresh();
      toast.success("Twitch disconnected");
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  const connection = data?.connection;
  return (
    <div className="rounded-md border bg-background/40 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex items-center gap-2 text-sm font-semibold">
          <Link2 className="size-4 text-primary" />
          Twitch
        </span>
        {isLoading || !data ? (
          <span className="text-xs text-muted-foreground">Loading…</span>
        ) : connection ? (
          <>
            <span className="flex min-w-0 items-center gap-1.5 text-sm">
              <BadgeCheck className="size-4 shrink-0 text-crystal" />
              <span className="min-w-0 truncate">{connection.display_name}</span>
              <span className="text-xs text-muted-foreground">
                · connected {formatDate(connection.connected_at)}
              </span>
            </span>
            <Button
              variant="ghost"
              size="sm"
              className="ml-auto"
              disabled={busy}
              onClick={() => void disconnect()}
            >
              <Unlink />
              Disconnect
            </Button>
          </>
        ) : (
          <Button
            size="sm"
            className="ml-auto bg-[#9146ff] text-white hover:bg-[#7c3aed]"
            disabled={busy || !data.available}
            onClick={() => void connect()}
          >
            <Link2 />
            Connect Twitch
          </Button>
        )}
      </div>
      <p className="mt-2 text-xs leading-5 text-muted-foreground">
        {connection
          ? "Your Twitch link is verified. When you start streaming on Twitch you go live here by yourself, your followers are notified, and live cards show your title, game and viewers."
          : data && !data.available
            ? "Connecting Twitch isn't available yet."
            : "Sign in with Twitch to verify your channel and go live here automatically whenever you stream on Twitch. We only read your public Twitch name."}
      </p>
    </div>
  );
}
