import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  BellOff,
  Check,
  ImageUp,
  Plus,
  Save,
  Search,
  Tag,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth-provider";
import { Avatar } from "@/components/community/Avatar";
import { TagBadge } from "@/components/community/TagBadge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  followTag,
  myTagFollowersQuery,
  myTagsQuery,
  removeMyTagLogo,
  saveMyTag,
  setShownTag,
  setTagNotify,
  unfollowTag,
  uploadMyTagLogo,
} from "@/lib/tags.functions";
import {
  myPushStatusQuery,
  removePushSubscription,
  savePushSubscription,
} from "@/lib/push.functions";
import {
  currentPushSubscription,
  pushSupport,
  subscribeThisDevice,
  unsubscribeThisDevice,
  type PushSupport,
} from "@/lib/push-client";
import { errorMessage, formatDate } from "@/lib/format";
import { tagLogoRules } from "@/lib/image-check";
import { tagLogoUrl, type TagBadge as TagBadgeData } from "@/lib/tags";
import { prepareTagLogo } from "@/lib/logo-prepare";
import { cn } from "@/lib/utils";

function useTagActions() {
  const queryClient = useQueryClient();
  const { refresh } = useAuth();
  const [busy, setBusy] = useState(false);
  async function run(action: () => Promise<unknown>, success?: string, refreshProfile = false) {
    setBusy(true);
    try {
      await action();
      await queryClient.invalidateQueries({ queryKey: ["my-tags"] });
      if (refreshProfile) {
        await refresh();
        await queryClient.invalidateQueries();
      }
      if (success) toast.success(success);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  return { busy, run };
}

/**
 * Turns notifications on for the device in use, so "Notify me" works in one
 * click. Must run straight from the click (browsers ask for permission only then).
 * Returns what to tell the member.
 */
async function enableThisDevice(): Promise<{ ok: boolean; text: string }> {
  const support = pushSupport();
  if (support === "ios-home-screen")
    return {
      ok: false,
      text: "Saved. On iPhone and iPad, notifications arrive only in the home-screen app: tap Share, then Add to Home Screen, open the Tavern from there and press Notify me again.",
    };
  if (support === "unsupported")
    return { ok: false, text: "Saved, but this browser can't receive notifications." };
  if (support === "denied")
    return {
      ok: false,
      text: "Saved, but notifications are blocked for this site. Allow them in your browser's site settings.",
    };
  try {
    let subscription;
    try {
      subscription = await subscribeThisDevice();
    } catch {
      // The browser's push service sometimes fails once and works on a second try.
      subscription = await subscribeThisDevice();
    }
    await savePushSubscription({ data: subscription });
    return { ok: true, text: "Live notifications on for this device." };
  } catch (error) {
    return {
      ok: false,
      text: `Saved, but this device isn't registered (${errorMessage(error)}). On Android, turn off battery saving for your browser, then press the bell twice. More tips on the Help page: "I turned notifications on but nothing arrives".`,
    };
  }
}

/** Follow a streamer and switch live notifications on or off. Used on profiles and the Streamers page. */
export function FollowStreamerButton({
  streamer,
  compact = false,
}: {
  streamer: { id: string; display_name: string };
  compact?: boolean;
}) {
  const { user, loading } = useAuth();
  const { data } = useQuery({ ...myTagsQuery(), enabled: Boolean(user) });
  const { busy, run } = useTagActions();
  const queryClient = useQueryClient();
  const name = streamer.display_name;
  if (loading) return null;
  if (!user)
    return (
      <Button asChild size="sm">
        <Link
          to="/auth"
          search={{
            mode: "signin",
            redirect: typeof window === "undefined" ? undefined : window.location.pathname,
          }}
        >
          <Plus />
          Follow
        </Link>
      </Button>
    );
  if (user.id === streamer.id || !data) return null;
  const follow = data.follows.find((item) => item.tagId === streamer.id);
  if (!follow)
    return (
      <Button
        size="sm"
        disabled={busy}
        title={`${name} will see your name in their list of followers`}
        onClick={() =>
          void run(
            () => followTag({ data: { tagId: streamer.id } }),
            `You follow ${name}. They can see you in their followers.`,
          )
        }
      >
        <Plus />
        Follow
      </Button>
    );
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="outline"
        size="sm"
        disabled={busy}
        aria-label={`Unfollow ${name}`}
        onClick={() =>
          void run(
            () => unfollowTag({ data: { tagId: streamer.id } }),
            `You no longer follow ${name}`,
            data.shownTagId === streamer.id,
          )
        }
        className="border-crystal/50 text-crystal"
      >
        <Check />
        Following
      </Button>
      <Button
        variant="outline"
        size="sm"
        disabled={busy}
        aria-pressed={follow.notify}
        aria-label={
          follow.notify
            ? `Live notifications for ${name} are on`
            : `Notify me when ${name} goes live`
        }
        onClick={() =>
          void run(
            async () => {
              if (follow.notify) {
                await setTagNotify({ data: { tagId: streamer.id, notify: false } });
                return;
              }
              // Device first: the permission prompt needs the click to be fresh.
              const device = await enableThisDevice();
              await setTagNotify({ data: { tagId: streamer.id, notify: true } });
              await queryClient.invalidateQueries({ queryKey: ["my-push"] });
              if (device.ok) toast.success(`You'll be notified when ${name} goes live.`);
              else toast.warning(device.text, { duration: 10000 });
            },
            follow.notify ? "Live notifications off" : undefined,
          )
        }
      >
        {follow.notify ? (
          <>
            <Bell />
            {compact ? null : "Notifying"}
          </>
        ) : (
          <>
            <BellOff />
            {compact ? null : "Notify me"}
          </>
        )}
      </Button>
    </div>
  );
}

/** On My profile: the streamers this member follows, which tag they show, and per-streamer notifications. */
export function FollowedTags() {
  const { data, isLoading } = useQuery(myTagsQuery());
  const { busy, run } = useTagActions();
  return (
    <div>
      <p className="text-sm leading-6 text-muted-foreground">
        Streamers you follow. If a streamer has a fan badge, you can show it next to your name.
        Choose whose live streams you want to hear about. A streamer can see your name and profile
        in their list of followers.
      </p>
      <div className="mt-5">
        <DeviceNotifications />
      </div>
      {isLoading || !data ? (
        <p className="mt-6 text-sm text-muted-foreground">Loading…</p>
      ) : !data.follows.length ? (
        <p className="mt-6 rounded-md border border-dashed p-4 text-sm text-muted-foreground">
          You don't follow anyone yet. Find streamers on the{" "}
          <Link to="/streamers" className="font-semibold text-primary hover:underline">
            Streamers
          </Link>{" "}
          page.
        </p>
      ) : (
        <div
          className="mt-6 grid grid-cols-1 gap-2"
          role="radiogroup"
          aria-label="Fan badge shown next to your name"
        >
          <label className="flex items-center gap-3 rounded-md border px-4 py-3 text-sm">
            <input
              type="radio"
              name="shown-tag"
              className="accent-primary"
              checked={!data.shownTagId}
              disabled={busy}
              onChange={() =>
                void run(() => setShownTag({ data: { tagId: null } }), "No fan badge shown", true)
              }
            />
            <span className="text-muted-foreground">Don't show a fan badge</span>
          </label>
          {data.follows.map((follow) => {
            const name = follow.streamer?.display_name ?? follow.tag?.name ?? "Streamer";
            return (
              <div
                key={follow.tagId}
                className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 rounded-md border px-4 py-3"
              >
                {/* Phones: tag and streamer on the first line, notifications and unfollow below. */}
                <label className="flex min-w-0 basis-full items-center gap-3 text-sm sm:basis-0 sm:flex-1">
                  {follow.tag ? (
                    <input
                      type="radio"
                      name="shown-tag"
                      className="accent-primary"
                      checked={data.shownTagId === follow.tagId}
                      disabled={busy}
                      onChange={() =>
                        void run(
                          () => setShownTag({ data: { tagId: follow.tagId } }),
                          `${follow.tag?.name} is shown next to your name`,
                          true,
                        )
                      }
                    />
                  ) : (
                    <span
                      className="w-[13px] shrink-0"
                      title="This streamer has no fan badge to show"
                    />
                  )}
                  {follow.tag && (
                    <TagBadge
                      tag={{ name: follow.tag.name, active_logo: follow.tag.logo }}
                      className="shrink-0"
                    />
                  )}
                  {follow.streamer ? (
                    <Link
                      to="/members/$username"
                      params={{ username: follow.streamer.username }}
                      className={cn(
                        "min-w-0 truncate hover:text-primary",
                        follow.tag ? "text-xs text-muted-foreground" : "font-semibold",
                      )}
                    >
                      {follow.streamer.display_name}
                    </Link>
                  ) : (
                    <span>{name}</span>
                  )}
                </label>
                <label className="ml-7 flex flex-1 items-center gap-2 text-xs text-muted-foreground sm:ml-0 sm:flex-none">
                  <Bell className="size-3.5 shrink-0" />
                  Live notifications
                  <Switch
                    checked={follow.notify}
                    disabled={busy}
                    onCheckedChange={(notify) =>
                      void run(() => setTagNotify({ data: { tagId: follow.tagId, notify } }))
                    }
                    aria-label={`Live notifications for ${name}`}
                  />
                </label>
                <Button
                  variant="ghost"
                  size="icon"
                  className="shrink-0"
                  disabled={busy}
                  aria-label={`Unfollow ${name}`}
                  onClick={() =>
                    void run(
                      () => unfollowTag({ data: { tagId: follow.tagId } }),
                      `You no longer follow ${name}`,
                      data.shownTagId === follow.tagId,
                    )
                  }
                >
                  <X />
                </Button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Streamer panel: everyone who follows you, newest first, each linking to their profile. */
/** Turns live notifications on or off for the device the member is using now. */
export function DeviceNotifications() {
  const queryClient = useQueryClient();
  const { data: status } = useQuery(myPushStatusQuery());
  const [support, setSupport] = useState<PushSupport | null>(null);
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setSupport(pushSupport());
    void currentPushSubscription()
      .then((subscription) => setEndpoint(subscription?.endpoint ?? null))
      .catch(() => setEndpoint(null));
  }, []);
  const enabled = Boolean(endpoint && status?.endpoints.includes(endpoint));
  const otherDevices = (status?.endpoints.length ?? 0) - (enabled ? 1 : 0);

  async function toggle() {
    setBusy(true);
    try {
      if (enabled) {
        const removed = await unsubscribeThisDevice();
        await removePushSubscription({ data: { endpoint: removed ?? endpoint } });
        setEndpoint(null);
        toast.success("Notifications are off on this device");
      } else {
        const subscription = await subscribeThisDevice();
        await savePushSubscription({ data: subscription });
        setEndpoint(subscription.endpoint);
        toast.success("Notifications are on for this device");
      }
      await queryClient.invalidateQueries({ queryKey: ["my-push"] });
    } catch (error) {
      toast.error(errorMessage(error));
      setSupport(pushSupport());
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-lg border bg-background/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-semibold">
          {enabled ? (
            <Bell className="size-4 text-crystal" />
          ) : (
            <BellOff className="size-4 text-muted-foreground" />
          )}
          Notifications on this device
        </div>
        {support === "available" && (
          <Button
            size="sm"
            variant={enabled ? "outline" : "default"}
            disabled={busy || !status}
            onClick={() => void toggle()}
          >
            {enabled ? "Turn off" : "Turn on"}
          </Button>
        )}
      </div>
      <p className="mt-2 text-xs leading-5 text-muted-foreground">
        {support === null ? (
          "Checking this browser…"
        ) : support === "unsupported" ? (
          "This browser can't receive notifications. Try Chrome, Edge, Firefox or Safari."
        ) : support === "denied" ? (
          "Notifications are blocked for this site. Allow them in your browser's site settings, then reload this page."
        ) : support === "ios-home-screen" ? (
          <>
            On iPhone and iPad, notifications work from the home-screen app (iOS 16.4 or later): tap{" "}
            <strong>Share</strong>, then <strong>Add to Home Screen</strong>, open The Crystal
            Tavern from your home screen, sign in and turn notifications on there.
          </>
        ) : enabled ? (
          "You'll get a notification when a streamer you've switched on below goes live. You can turn this off at any time."
        ) : (
          "Your browser will ask for permission. We only send notifications for the streamers you switch on below."
        )}
        {otherDevices > 0 &&
          ` Also on ${otherDevices} other ${otherDevices === 1 ? "device" : "devices"}.`}
      </p>
    </div>
  );
}

/** Streamer panel: what pressing Go live sends, and how many notifications are left today. */
export function LivePushStatus() {
  const { data } = useQuery(myPushStatusQuery());
  if (!data) return <p className="text-sm text-muted-foreground">Checking notifications…</p>;
  if (!data.maySend)
    return (
      <p className="text-sm leading-6 text-muted-foreground">
        Live notifications are sent by streamers. Ask an administrator for the streamer role.
      </p>
    );
  const left = Math.max(data.dailyLimit - data.sentLast24h, 0);
  return (
    <div className="grid grid-cols-1 gap-4 text-sm leading-6">
      <p className="text-muted-foreground">
        When you press <span className="text-foreground">Go live</span>, followers who switched
        notifications on for you get "<span className="text-foreground">… is streaming</span>",
        which opens the channel you picked. Switching channels while you're already live doesn't
        send another one.
      </p>
      <dl className="grid grid-cols-2 gap-2">
        <div className="rounded-md border bg-background/40 p-3">
          <dt className="text-xs text-muted-foreground">Devices notified now</dt>
          <dd className="mt-1 font-display text-2xl tabular-nums">{data.reachableDevices}</dd>
        </div>
        <div className="rounded-md border border-primary/40 bg-primary/5 p-3">
          <dt className="text-xs text-muted-foreground">Left in the last 24 h</dt>
          <dd className="mt-1 font-display text-2xl tabular-nums">
            {left}
            <span className="text-sm text-muted-foreground"> of {data.dailyLimit}</span>
          </dd>
        </div>
      </dl>
      {data.reachableDevices === 0 && (
        <p className="text-xs text-muted-foreground">
          Nobody would be notified yet. Followers turn notifications on with "Notify me" on your
          profile and allow them on their device in My profile. A Go live with nobody to notify
          doesn't count towards the limit.
        </p>
      )}
    </div>
  );
}

export function TagFollowers() {
  const { data, isLoading, isError, error } = useQuery(myTagFollowersQuery());
  const [search, setSearch] = useState("");
  const shown = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle || !data) return data ?? [];
    return data.filter(
      (person) =>
        person.display_name.toLowerCase().includes(needle) ||
        person.username.toLowerCase().includes(needle),
    );
  }, [data, search]);
  const wearing = data?.filter((person) => person.shows_tag).length ?? 0;

  return (
    <section className="panel p-6 sm:p-8">
      <div className="flex items-center gap-2">
        <Users className="size-4 text-primary" />
        <p className="eyebrow">Your community</p>
      </div>
      <h2 className="display-title mt-3 text-2xl">
        Followers
        {data ? (
          <span className="ml-2 tabular-nums text-muted-foreground">{data.length}</span>
        ) : null}
      </h2>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
        Everyone who follows you, newest first. Select a name to open their profile.
        {data?.length
          ? ` ${wearing} of them ${wearing === 1 ? "wears" : "wear"} your fan badge next to their name.`
          : ""}
      </p>
      {isLoading ? (
        <p className="mt-6 text-sm text-muted-foreground">Loading followers…</p>
      ) : isError ? (
        <p className="mt-6 text-sm text-destructive">{errorMessage(error)}</p>
      ) : !data?.length ? (
        <p className="mt-6 rounded-md border border-dashed p-4 text-sm text-muted-foreground">
          No one follows you yet. Viewers find the Follow button on your profile and on the
          Streamers page.
        </p>
      ) : (
        <>
          {data.length > 8 && (
            <label className="relative mt-6 block max-w-sm">
              <span className="sr-only">Search followers</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="search"
                className="form-field mt-0 pl-9"
                placeholder="Search by name"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>
          )}
          {!shown.length ? (
            <p className="mt-6 text-sm text-muted-foreground">No followers match "{search}".</p>
          ) : (
            <ul className="mt-6 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {shown.map((person) => (
                <li key={person.username}>
                  <Link
                    to="/members/$username"
                    params={{ username: person.username }}
                    className="flex items-center gap-3 rounded-md border px-4 py-3 transition-colors hover:border-primary/60 hover:bg-primary/5"
                  >
                    <Avatar author={person} className="size-9" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">
                        {person.display_name}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        @{person.username} · since {formatDate(person.followed_at)}
                      </span>
                    </span>
                    {person.shows_tag && (
                      <Tag
                        className="size-4 shrink-0 text-crystal"
                        aria-label="Wears your fan badge"
                      />
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

/** Streamer panel: create or rename your tag and set its logo (Premium). */
export function TagEditor() {
  const { data } = useQuery(myTagsQuery());
  const { busy, run } = useTagActions();
  const [name, setName] = useState("");
  const own = data?.own ?? null;
  useEffect(() => {
    setName(own?.name ?? "");
  }, [own?.name]);
  if (!data) return <p className="text-sm text-muted-foreground">Loading your fan badge…</p>;
  const logo = tagLogoUrl(own?.activeLogo);

  async function upload(file: File) {
    const progress = toast.loading("Uploading logo…");
    try {
      const base64 = await prepareTagLogo(file);
      await run(() => uploadMyTagLogo({ data: { base64 } }), "Logo updated", true);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      toast.dismiss(progress);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6">
      <form
        className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_auto] sm:items-end"
        onSubmit={(event) => {
          event.preventDefault();
          void run(
            () => saveMyTag({ data: { name } }),
            own ? "Fan badge renamed" : "Fan badge created",
            true,
          );
        }}
      >
        <label className="form-label">
          Badge name
          <input
            className="form-field"
            minLength={2}
            maxLength={20}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. Crystal Guard"
            required
          />
          <span className="mt-1 block text-xs font-normal text-muted-foreground">
            2–20 characters. Viewers wear it next to their name.
          </span>
        </label>
        <Button disabled={busy || name.trim() === own?.name}>
          <Save />
          {own ? "Rename badge" : "Create badge"}
        </Button>
      </form>

      {own && (
        <div className="grid grid-cols-1 gap-4 rounded-lg border p-4 sm:grid-cols-[auto_1fr] sm:items-center">
          <div className="flex size-16 items-center justify-center overflow-hidden rounded-full border bg-background/40">
            {logo ? (
              <img src={logo} alt={`${own.name} logo`} className="size-full object-cover" />
            ) : (
              <Tag className="size-6 text-muted-foreground" />
            )}
          </div>
          <div>
            <p className="text-sm font-semibold">Logo</p>
            <p className="mt-1 text-xs text-muted-foreground">
              A PNG, JPG or WebP picture, at least {tagLogoRules.minSide}×{tagLogoRules.minSide}{" "}
              pixels. Bigger pictures are scaled down to {tagLogoRules.maxSide}×
              {tagLogoRules.maxSide} for you. Square images look best.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {/* A real label around the input opens the picker natively on every browser, phones included. */}
              <label
                className={cn(
                  buttonVariants({ variant: "outline", size: "sm" }),
                  "cursor-pointer focus-within:ring-2 focus-within:ring-ring",
                  busy && "pointer-events-none opacity-50",
                )}
              >
                <ImageUp />
                {own.logoPath ? "Replace logo" : "Upload logo"}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  disabled={busy}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (file) void upload(file);
                  }}
                />
              </label>
              {own.logoPath && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={() => void run(() => removeMyTagLogo(), "Logo removed", true)}
                >
                  <Trash2 />
                  Remove
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {own && (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
          <span className="text-muted-foreground">
            Preview{" "}
            <TagBadge tag={{ name: own.name, active_logo: own.activeLogo }} className="ml-2" />
          </span>
          <span>
            <span className="font-semibold tabular-nums">{own.followers}</span>{" "}
            <span className="text-muted-foreground">
              {own.followers === 1 ? "follower" : "followers"}
            </span>
          </span>
          <span>
            <span className="font-semibold tabular-nums">{own.notifyOn}</span>{" "}
            <span className="text-muted-foreground">want live notifications</span>
          </span>
        </div>
      )}
    </div>
  );
}
