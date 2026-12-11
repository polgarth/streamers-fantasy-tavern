import { useEffect, useState } from "react";
import { BadgeCheck, Plus, Radio, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { saveMyStreamLinks, updateMyProfile } from "@/lib/account.functions";
import { errorMessage } from "@/lib/format";
import { can } from "@/lib/permissions";
import { detectPlatform, platformLabels, isVerifiedLink } from "@/lib/streaming";
import { TwitchConnect } from "@/components/community/TwitchConnect";
import { maxStreamLinks } from "@/lib/validation";

/** Display name, username, "about you" and avatar. Used on /profile and in the streamer panel. */
export function ProfileSettings() {
  const { profile, refresh } = useAuth();
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!profile) return;
    setUsername(profile.username);
    setDisplayName(profile.display_name);
    setBio(profile.bio);
    setAvatarUrl(profile.avatar_url ?? "");
  }, [profile]);
  if (!profile) return null;
  async function submit() {
    setBusy(true);
    try {
      await updateMyProfile({ data: { username, displayName, bio, avatarUrl } });
      await refresh();
      toast.success("Profile updated");
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel p-6 sm:p-8">
      <p className="eyebrow">Your adventurer's journal</p>
      <h2 className="display-title mt-3 text-3xl">Profile settings</h2>
      <form
        className="mt-8"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <div className="grid gap-5 sm:grid-cols-2">
          <label className="form-label">
            Display name
            <input
              className="form-field"
              minLength={2}
              maxLength={50}
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              required
            />
          </label>
          <label className="form-label">
            Username
            <input
              className="form-field"
              pattern="[a-zA-Z0-9_]{3,30}"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              required
            />
          </label>
        </div>
        <label className="form-label mt-5 block">
          About you
          <textarea
            className="form-field min-h-28"
            maxLength={500}
            value={bio}
            onChange={(event) => setBio(event.target.value)}
            placeholder="Your favorite realms, games and adventures…"
          />
          <span className="mt-1 block text-right text-xs text-muted-foreground">
            {bio.length}/500
          </span>
        </label>
        <label className="form-label mt-4 block">
          Avatar image URL
          <input
            type="url"
            className="form-field"
            value={avatarUrl}
            onChange={(event) => setAvatarUrl(event.target.value)}
            placeholder="https://…"
          />
        </label>
        <Button className="mt-7" disabled={busy}>
          <Save />
          {busy ? "Saving…" : "Save profile"}
        </Button>
      </form>
    </section>
  );
}

/** Streaming channel links; Go live picks one of them. */
export function StreamChannels() {
  const { profile, role, refresh } = useAuth();
  const [urls, setUrls] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const savedLinks = profile?.stream_links;
  useEffect(() => {
    setUrls((savedLinks ?? []).map((link) => link.url));
  }, [savedLinks]);
  if (!profile) return null;

  async function save() {
    setBusy(true);
    try {
      await saveMyStreamLinks({ data: { urls: urls.map((url) => url.trim()).filter(Boolean) } });
      await refresh();
      toast.success("Streaming channels saved");
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel p-6 sm:p-8">
      <div className="flex items-center gap-2">
        <Radio className="size-4 text-primary" />
        <p className="eyebrow">Streaming channels</p>
      </div>
      <h2 className="display-title mt-3 text-2xl">Where you stream</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Add links to your channels on Twitch, YouTube, TikTok, Kick or anywhere else.
        {can(role, "stream_live")
          ? " Go live picks one of them and opens it for you."
          : " They're shown on your public profile."}
      </p>
      {can(role, "stream_live") && (
        <div className="mt-6">
          <p className="mb-2 text-xs font-bold uppercase tracking-wider text-foreground">
            Connect your accounts
          </p>
          <TwitchConnect />
        </div>
      )}
      <form
        className="mt-6 grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        {can(role, "stream_live") && (
          <p className="text-xs font-bold uppercase tracking-wider text-foreground">
            Your channel links
          </p>
        )}
        {urls.map((url, index) => (
          <div key={index} className="flex items-end gap-2">
            <label className="form-label min-w-0 flex-1">
              <span className="flex items-center gap-1.5">
                {url.trim() ? platformLabels[detectPlatform(url)] : `Channel ${index + 1}`}
                {isVerifiedLink(url, profile.twitch) && (
                  <span className="flex items-center gap-1 normal-case tracking-normal text-crystal">
                    <BadgeCheck className="size-3.5" />
                    verified
                  </span>
                )}
              </span>
              <input
                type="url"
                className="form-field"
                value={url}
                onChange={(event) =>
                  setUrls((current) =>
                    current.map((item, itemIndex) =>
                      itemIndex === index ? event.target.value : item,
                    ),
                  )
                }
                placeholder="https://www.tiktok.com/@yourchannel"
                required
              />
            </label>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="mb-0.5 shrink-0"
              aria-label="Remove channel"
              onClick={() =>
                setUrls((current) => current.filter((_, itemIndex) => itemIndex !== index))
              }
            >
              <Trash2 />
            </Button>
          </div>
        ))}
        {!urls.length && (
          <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
            No channels yet.
          </p>
        )}
        <div className="mt-2 flex flex-wrap gap-3">
          <Button
            type="button"
            variant="outline"
            disabled={urls.length >= maxStreamLinks}
            onClick={() => setUrls((current) => [...current, ""])}
          >
            <Plus />
            Add channel
          </Button>
          <Button disabled={busy}>
            <Save />
            {busy ? "Saving…" : "Save channels"}
          </Button>
        </div>
      </form>
    </section>
  );
}
