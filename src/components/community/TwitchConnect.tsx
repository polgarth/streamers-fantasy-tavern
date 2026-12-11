import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, Link2, Unlink } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/components/auth-provider";
import { disconnectTwitch, myTwitchQuery, startTwitchConnect } from "@/lib/twitch.functions";
import { errorMessage, formatDate } from "@/lib/format";

/** Streamer panel: connect a Twitch account to verify the channel and go live automatically. */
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
    <section className="panel p-6 sm:p-8">
      <div className="flex items-center gap-2">
        <Link2 className="size-4 text-primary" />
        <p className="eyebrow">Connected accounts</p>
      </div>
      <h2 className="display-title mt-3 text-2xl">Twitch</h2>
      {isLoading || !data ? (
        <p className="mt-3 text-sm text-muted-foreground">Loading…</p>
      ) : connection ? (
        <div className="mt-4 grid grid-cols-1 gap-4">
          <p className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
            <BadgeCheck className="size-4 shrink-0 text-crystal" />
            <span className="min-w-0 truncate font-semibold">{connection.display_name}</span>
            <span className="text-muted-foreground">
              connected {formatDate(connection.connected_at)}
            </span>
          </p>
          <ul className="grid grid-cols-1 gap-1 text-sm leading-6 text-muted-foreground">
            <li>Your Twitch link shows a verified mark on your profile.</li>
            <li>
              When you start streaming on Twitch, you go live on the Tavern by yourself and your
              followers get their notification. When you stop, you go offline.
            </li>
            <li>Live cards show your stream's title, game and viewer count.</li>
          </ul>
          <div>
            <Button variant="outline" size="sm" disabled={busy} onClick={() => void disconnect()}>
              <Unlink />
              Disconnect Twitch
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-3 grid grid-cols-1 gap-4">
          <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
            Sign in with Twitch to prove the channel is yours. Then you go live on the Tavern by
            yourself whenever you start streaming on Twitch, your followers are notified, and live
            cards show your title, game and viewers. We only read your public Twitch name; we can't
            post or change anything on your channel.
          </p>
          <div>
            <Button
              disabled={busy || !data.available}
              onClick={() => void connect()}
              className="bg-[#9146ff] text-white hover:bg-[#7c3aed]"
            >
              <Link2 />
              Connect Twitch
            </Button>
            {!data.available && (
              <p className="mt-2 text-xs text-muted-foreground">
                Connecting Twitch isn't available yet.
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
