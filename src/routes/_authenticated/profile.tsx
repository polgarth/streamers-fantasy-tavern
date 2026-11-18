import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ExternalLink, Radio, Save } from "lucide-react";
import { toast } from "sonner";
import { seo } from "@/lib/seo";
import { useAuth } from "@/components/auth-provider";
import { Avatar } from "@/components/community/Avatar";
import { RoleBadge } from "@/components/community/RoleBadge";
import { Button } from "@/components/ui/button";
import { updateMyProfile } from "@/lib/community.functions";
import { errorMessage } from "@/lib/format";
import { can } from "@/lib/permissions";

export const Route = createFileRoute("/_authenticated/profile")({
  head: () => seo("My Profile", "Manage your Streemo identity, bio, stream link and live status."),
  component: ProfilePage,
});

function ProfilePage() {
  const { profile, role, refresh } = useAuth();
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [streamUrl, setStreamUrl] = useState("");
  const [isLive, setIsLive] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!profile) return;
    setUsername(profile.username); setDisplayName(profile.display_name); setBio(profile.bio); setAvatarUrl(profile.avatar_url ?? ""); setStreamUrl(profile.stream_url ?? ""); setIsLive(profile.is_live);
  }, [profile]);
  if (!profile) return <div className="section-shell py-20 text-center text-muted-foreground">Loading your profile…</div>;
  async function submit() {
    setBusy(true);
    try {
      await updateMyProfile({ data: { username, displayName, bio, avatarUrl, streamUrl, isLive } });
      await refresh(); toast.success("Profile updated");
    } catch (error) { toast.error(errorMessage(error)); } finally { setBusy(false); }
  }
  return <div className="section-shell py-12 sm:py-16"><div className="grid gap-8 lg:grid-cols-[19rem_1fr]">
    <aside className="panel h-fit p-6 text-center"><Avatar author={profile} className="mx-auto size-24 text-2xl" /><h1 className="display-title mt-5 text-2xl">{profile.display_name}</h1><p className="mt-1 text-sm text-muted-foreground">@{profile.username}</p>{role && <RoleBadge role={role} className="mt-4" />}<p className="mt-5 text-sm leading-6 text-muted-foreground">{profile.bio || "Your legend is waiting to be written."}</p><Button asChild variant="outline" size="sm" className="mt-5"><Link to="/members/$username" params={{ username: profile.username }}>View public profile <ExternalLink /></Link></Button></aside>
    <section className="panel p-6 sm:p-8"><p className="eyebrow">Your adventurer's journal</p><h2 className="display-title mt-3 text-3xl">Profile settings</h2><form className="mt-8" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
      <div className="grid gap-5 sm:grid-cols-2"><label className="form-label">Display name<input className="form-field" minLength={2} maxLength={50} value={displayName} onChange={(event) => setDisplayName(event.target.value)} required /></label><label className="form-label">Username<input className="form-field" pattern="[a-zA-Z0-9_]{3,30}" value={username} onChange={(event) => setUsername(event.target.value)} required /></label></div>
      <label className="form-label mt-5 block">About you<textarea className="form-field min-h-28" maxLength={500} value={bio} onChange={(event) => setBio(event.target.value)} placeholder="Your favorite realms, games and adventures…" /><span className="mt-1 block text-right text-xs text-muted-foreground">{bio.length}/500</span></label>
      <label className="form-label mt-4 block">Avatar image URL<input type="url" className="form-field" value={avatarUrl} onChange={(event) => setAvatarUrl(event.target.value)} placeholder="https://…" /></label>
      <label className="form-label mt-4 block">Stream URL<input type="url" className="form-field" value={streamUrl} onChange={(event) => setStreamUrl(event.target.value)} placeholder="https://twitch.tv/yourchannel" required={isLive} />{isLive && <span className="mt-1 block text-xs text-muted-foreground">Required so viewers can open your live stream.</span>}</label>
      {can(role, "stream_live") && <label className="mt-5 flex cursor-pointer items-center gap-3 rounded-lg border bg-background/40 p-4"><input type="checkbox" className="size-4 accent-[var(--primary)]" checked={isLive} onChange={(event) => setIsLive(event.target.checked)} /><Radio className="size-4 text-primary" /><span><span className="block text-sm font-bold">I'm live now</span><span className="text-xs text-muted-foreground">Feature your stream on the Streemo home page.</span></span></label>}
      <Button className="mt-7" disabled={busy}><Save />{busy ? "Saving…" : "Save profile"}</Button>
    </form></section>
  </div></div>;
}
