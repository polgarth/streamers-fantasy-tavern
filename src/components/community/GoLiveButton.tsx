import { useState } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Radio, Square } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { setMyLiveStatus } from "@/lib/account.functions";
import type { StreamLink } from "@/lib/community-types";
import { errorMessage } from "@/lib/format";
import { can } from "@/lib/permissions";
import { platformLabels } from "@/lib/streaming";
import { cn } from "@/lib/utils";

// Phones hand https links for TikTok, Twitch, YouTube etc. to the installed app
// when the page itself navigates, so we leave The Crystal Tavern there; on desktop the
// channel opens in a new tab.
const prefersSameTab = () => window.matchMedia("(pointer: coarse)").matches;

/** Refreshes everything that shows who is live after the status changes. */
function useLiveRefresh() {
  const { refresh } = useAuth();
  const queryClient = useQueryClient();
  const router = useRouter();
  return async () => {
    await refresh();
    await queryClient.invalidateQueries({ queryKey: ["live"] });
    await queryClient.invalidateQueries({ queryKey: ["community-home"] });
    await queryClient.invalidateQueries({ queryKey: ["streamers"] });
    await queryClient.invalidateQueries({ queryKey: ["public-profile"] });
    await router.invalidate();
  };
}

/** Ends the stream; resolves true when it worked. */
function useEndLive() {
  const afterChange = useLiveRefresh();
  const [busy, setBusy] = useState(false);
  async function endLive() {
    setBusy(true);
    try {
      await setMyLiveStatus({ data: { linkId: null } });
      await afterChange();
      toast.success("Your stream is marked as ended");
      return true;
    } catch (error) {
      toast.error(errorMessage(error));
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { endLive, ending: busy };
}

/** One-click "End stream", shown in the header while you're live. */
export function EndStreamButton({ className }: { className?: string }) {
  const { profile } = useAuth();
  const { endLive, ending } = useEndLive();
  if (!profile?.is_live) return null;
  return (
    <Button
      size="sm"
      variant="destructive"
      disabled={ending}
      onClick={() => void endLive()}
      className={cn("font-editorial", className)}
      aria-label="End stream"
    >
      <Square className="fill-current" />
      <span className="hidden min-[400px]:inline">{ending ? "Ending…" : "End stream"}</span>
    </Button>
  );
}

export function GoLiveButton({
  className,
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  const { profile, role } = useAuth();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const afterChange = useLiveRefresh();
  const { endLive: end, ending } = useEndLive();
  if (!profile) return null;
  const links = profile.stream_links ?? [];
  const canStream = can(role, "stream_live");

  async function goLive(link: StreamLink) {
    const sameTab = prefersSameTab();
    if (!sameTab) window.open(link.url, "_blank", "noopener,noreferrer");
    setBusy(true);
    try {
      await setMyLiveStatus({ data: { linkId: link.id } });
      await afterChange();
      setOpen(false);
      toast.success(`You're live on ${platformLabels[link.platform]}`);
      if (sameTab) window.location.href = link.url;
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function endLive() {
    if (await end()) setOpen(false);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          size={compact ? "sm" : "default"}
          variant={profile.is_live ? "destructive" : "default"}
          className={cn("font-editorial", className)}
          aria-label={profile.is_live ? "Manage your live stream" : "Go live"}
        >
          <Radio className={profile.is_live ? "animate-pulse" : undefined} />
          {profile.is_live ? "Live" : "Go live"}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-editorial text-2xl">
            {profile.is_live ? "You're live" : "Go live"}
          </DialogTitle>
          <DialogDescription>
            {profile.is_live
              ? "You're listed on the Live page. End the stream when you finish, or switch to another channel."
              : !canStream
                ? "Going live is for streamers. Ask an administrator to upgrade your account."
                : !links.length
                  ? "Add your streaming channels to your profile first."
                  : "Pick where you're streaming. We'll list you on the Live page and open the channel for you."}
          </DialogDescription>
        </DialogHeader>
        {profile.is_live && (
          <Button
            type="button"
            variant="destructive"
            size="lg"
            disabled={busy || ending}
            onClick={() => void endLive()}
            className="w-full font-editorial"
          >
            <Square className="fill-current" />
            {ending ? "Ending…" : "End stream"}
          </Button>
        )}
        {canStream && links.length > 0 && (
          <div className="grid grid-cols-1 gap-2">
            {links.map((link) => {
              const current = profile.is_live && profile.stream_url === link.url;
              return (
                <Button
                  key={link.id}
                  type="button"
                  variant={current ? "secondary" : "outline"}
                  disabled={busy || ending}
                  onClick={() => void goLive(link)}
                  className="h-auto justify-between gap-3 py-3 text-left"
                >
                  <span className="min-w-0">
                    <span className="block font-semibold">
                      {platformLabels[link.platform]}
                      {current && " · live now"}
                    </span>
                    <span className="block truncate text-xs font-normal text-muted-foreground">
                      {link.url}
                    </span>
                  </span>
                  <ExternalLink className="shrink-0" />
                </Button>
              );
            })}
          </div>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          {(!canStream || !links.length) && (
            <Button asChild variant="outline" onClick={() => setOpen(false)}>
              <Link to="/profile">Open my profile</Link>
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
