import { useMemo, useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Award, Frame, Gift, Lock, Pencil, Plus, Sparkles, Trash2, Undo2, X } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth-provider";
import { Avatar } from "@/components/community/Avatar";
import { LegendBadge } from "@/components/community/LegendBadge";
import { Button } from "@/components/ui/button";
import { adminQuery } from "@/lib/moderation.functions";
import { myTagFollowersQuery } from "@/lib/tags.functions";
import {
  adminFramesQuery,
  adminGiveFrame,
  adminWearFrame,
  myTitlesQuery,
  setMyFrameEffect,
  setMyFrameEffectColour,
  setShowLegend,
  showTitle,
  adminTakeBackFrame,
  assignFrame,
  deleteFrame,
  giveFrame,
  myFrameGivingQuery,
  myFramesQuery,
  saveFrame,
  takeBackFrame,
  unassignFrame,
  wearFrame,
} from "@/lib/frames.functions";
import { prepareFlagPicture, prepareFramePicture } from "@/lib/frame-prepare";
import { useMarkSeen } from "@/hooks/use-mark-seen";
import { TitleFlag } from "@/components/community/TitleFlag";
import { errorMessage, formatDate } from "@/lib/format";
import {
  effectNames,
  flagHeight,
  frameEffects,
  isLegendary,
  legendaryEffects,
  rareEffects,
  shownEffect,
  type AdminFrame,
  type FrameEffect,
  type FramePicture,
  type MyFrame,
} from "@/lib/frames";

// Quick colour picks for each effect (admin frame form and members' Frame effect box).
const glitchNeons = [
  ["Pink", "#ff3fb4"],
  ["Blue", "#38c8ff"],
] as const;
const lightningColours = [
  ["Electric blue", "#5cc8ff"],
  ["Violet", "#b07cff"],
  ["Gold", "#ffd84a"],
] as const;
const auroraColours = [
  ["Aurora green", "#3dffb0"],
  ["Ice blue", "#5ad1ff"],
  ["Violet", "#b07cff"],
] as const;
const smokeColours = [
  ["Grey", "#9aa3ad"],
  ["Dark", "#4a4f57"],
  ["Violet", "#9b7cc9"],
] as const;
const sparkleColours = [
  ["Gold", "#ffd84a"],
  ["White", "#ffffff"],
  ["Pink", "#ff3fb4"],
] as const;
const runeColours = [
  ["Arcane blue", "#6fb8ff"],
  ["Gold", "#ffcf5a"],
  ["Blood red", "#ff4a5e"],
] as const;
const crystalColours = [
  ["Crystal violet", "#b98cff"],
  ["Ice", "#8fe6ff"],
  ["Emerald", "#3ddc97"],
] as const;
const colourPicksFor: Record<FrameEffect, readonly (readonly [string, string])[]> = {
  sparkles: sparkleColours,
  glitch: glitchNeons,
  lightning: lightningColours,
  aurora: auroraColours,
  smoke: smokeColours,
  runes: runeColours,
  crystals: crystalColours,
};
const effectHelp: Record<FrameEffect, string> = {
  sparkles: "Small stars twinkle around the frame in this colour.",
  glitch:
    "Every few seconds, green bands tear the avatar for a moment, edged with a thin neon line in this colour.",
  lightning:
    "Small bolts in this colour crawl around the frame, following its shape, at random moments and for random lengths.",
  aurora:
    "A neon glow in this colour shines from behind the whole frame and shimmers unevenly, like the northern lights.",
  smoke:
    "Wisps of smoke in this colour rise off the sides and top of the frame, drifting up and away from the picture.",
  runes:
    "Legendary. A magic circle of runes in this colour turns slowly behind the frame; now and then single runes flare up.",
  crystals:
    "Legendary. Four small crystals in this colour orbit the avatar, passing in front of it and behind it.",
};
const colourLabel: Record<FrameEffect, string> = {
  sparkles: "Sparkle colour",
  glitch: "Neon edge colour",
  lightning: "Lightning colour",
  aurora: "Glow colour",
  smoke: "Smoke colour",
  runes: "Rune colour",
  crystals: "Crystal colour",
};
import type { Author } from "@/lib/community-types";
import { termLabels, type PremiumTerm } from "@/lib/premium";
import { cn } from "@/lib/utils";
import { MemberName } from "@/components/community/MemberName";

/** An avatar shown wearing a frame, for previews. */
function FramedPreview({
  person,
  picture,
  kind,
  effects,
  effect = null,
  colour = null,
  legendary = true,
  className,
}: {
  person: Author;
  picture: FramePicture;
  kind: "own" | "gift";
  effects: boolean;
  effect?: string | null;
  colour?: string | null;
  legendary?: boolean;
  className?: string;
}) {
  const frame = {
    kind,
    effects,
    effect_choice: effect,
    effect_color: colour,
    legendary,
    frame: picture,
  };
  const author = person
    ? { ...person, frame }
    : { display_name: "Viewer", username: "viewer", avatar_url: null, frame };
  return <Avatar author={author} sparkle className={cn("size-16 text-base", className)} />;
}

function useBusy() {
  const [busy, setBusy] = useState(false);
  async function run<T>(action: () => Promise<T>, success?: string) {
    setBusy(true);
    try {
      const result = await action();
      if (success) toast.success(success);
      return result;
    } catch (error) {
      toast.error(errorMessage(error));
      return undefined;
    } finally {
      setBusy(false);
    }
  }
  return { busy, run };
}

// Profile → Cosmetics ---------------------------------------------------------

/** The frames the signed-in member has; they choose which one to wear and its effect. */
export function MyFrames() {
  const { profile, role, refresh } = useAuth();
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery(myFramesQuery());
  const { busy, run } = useBusy();
  useMarkSeen("frames", Boolean(data?.frames.some((frame) => !frame.seen)));

  async function wear(grantId: string | null) {
    const done = await run(
      () => wearFrame({ data: { grantId } }),
      grantId ? "Frame on" : "Frame off",
    );
    if (done)
      await Promise.all([queryClient.invalidateQueries({ queryKey: ["my-frames"] }), refresh()]);
  }

  if (isLoading || !data)
    return <p className="text-sm text-muted-foreground">Loading your frames…</p>;
  const admin = role === "admin";
  if (!data.frames.length)
    return (
      <p className="rounded-md border border-dashed p-4 text-sm leading-6 text-muted-foreground">
        {admin
          ? "You don't have any frames yet. Put one on in the Wardrobe tab."
          : "You don't have any frames yet. Streamers give their avatar frame to their most loyal viewers, so follow the streamers you watch."}
      </p>
    );
  return (
    <div className="grid grid-cols-1 gap-8">
      <div
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
        role="radiogroup"
        aria-label="Frame you wear"
      >
        <FrameChoice
          checked={!data.wornId}
          disabled={busy}
          onSelect={() => void wear(null)}
          label="No frame"
          detail="Your picture on its own"
        >
          <Avatar
            author={profile ? { ...profile, frame: null } : null}
            className="size-16 text-base"
          />
        </FrameChoice>
        {data.frames.map((frame) => (
          <FrameChoice
            key={frame.grantId}
            fresh={!frame.seen}
            checked={data.wornId === frame.grantId}
            disabled={busy}
            onSelect={() => void wear(frame.grantId)}
            label={frameLabel(frame)}
            detail={`${frame.effects ? `${effectNames[shownEffect(frame.effectChoice, frame.picture.effect, frame.legendary)]} · ` : ""}since ${formatDate(frame.receivedAt)}`}
          >
            <FramedPreview
              person={profile}
              picture={frame.picture}
              kind={frame.kind}
              effects={frame.effects}
              effect={frame.effectChoice}
              colour={frame.effectColor}
              legendary={frame.legendary}
            />
          </FrameChoice>
        ))}
      </div>
      <EffectPicker frames={data.frames} wornId={data.wornId} admin={admin} />
    </div>
  );
}

function frameLabel(frame: MyFrame) {
  if (frame.kind === "own")
    return frame.from ? `Full version from ${frame.from.display_name}` : "Your streamer frame";
  return `From ${frame.from?.display_name ?? "a streamer"}`;
}

/**
 * Choose the effect and its colour on any of your frames: the frame's own, a
 * rare effect, or a legendary one (yearly plan). Shown whenever you have
 * frames, worn or not; it opens on the frame you wear. Only frames that come
 * with effects can be changed (administrators: any frame); the database
 * checks it too.
 */
export function EffectPicker({
  frames,
  wornId,
  admin,
}: {
  frames: MyFrame[];
  wornId: string | null;
  admin: boolean;
}) {
  const { profile, refresh } = useAuth();
  const queryClient = useQueryClient();
  const { busy, run } = useBusy();
  const [pickedId, setPickedId] = useState<string | null>(null);
  // A colour from the colour picker, shown in the preview until it's saved.
  const [draft, setDraft] = useState<string | null>(null);
  const frame =
    frames.find((item) => item.grantId === pickedId) ??
    frames.find((item) => item.grantId === wornId) ??
    frames[0];
  if (!frame) return null;
  const unlocked = frame.effects || admin;
  const worn = frame.grantId === wornId;
  const own = shownEffect(null, frame.picture.effect, frame.legendary);
  // A legendary choice only counts while legendary effects are open; otherwise the frame shows its own effect.
  const legendaryChoice =
    frame.legendary && isLegendary(frame.effectChoice) ? frame.effectChoice : null;
  async function choose(effect: FrameEffect | null) {
    if (!frame) return;
    const done = await run(
      () => setMyFrameEffect({ data: { grantId: frame.grantId, effect } }),
      "Effect changed",
    );
    if (done)
      await Promise.all([queryClient.invalidateQueries({ queryKey: ["my-frames"] }), refresh()]);
  }
  async function chooseColour(colour: string | null) {
    if (!frame) return;
    const done = await run(
      () => setMyFrameEffectColour({ data: { grantId: frame.grantId, colour } }),
      "Colour changed",
    );
    if (done) {
      setDraft(null);
      await Promise.all([queryClient.invalidateQueries({ queryKey: ["my-frames"] }), refresh()]);
    }
  }
  const shown = shownEffect(frame.effectChoice, frame.picture.effect, frame.legendary);
  const ownColour = frame.picture.spark_color;
  const savedColour = frame.effectColor;
  const previewColour = draft ?? savedColour;
  return (
    <section className="rounded-lg border p-5">
      <h3 className="flex items-center gap-2 font-display text-lg font-semibold">
        <Sparkles className="size-4 text-primary" />
        Frame effect
      </h3>
      {frames.length > 1 && (
        <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="Frame to change">
          {frames.map((item) => {
            const checked = item.grantId === frame.grantId;
            return (
              <label
                key={item.grantId}
                title={frameLabel(item)}
                className={cn(
                  "flex cursor-pointer items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-xs font-semibold transition-colors hover:border-primary/60",
                  checked && "border-primary bg-primary/10 text-primary",
                )}
              >
                <input
                  type="radio"
                  name="effect-frame"
                  className="sr-only"
                  checked={checked}
                  onChange={() => {
                    setPickedId(item.grantId);
                    setDraft(null);
                  }}
                />
                <span className="grid size-9 shrink-0 place-items-center">
                  <FramedPreview
                    person={profile}
                    picture={item.picture}
                    kind={item.kind}
                    effects={false}
                    className="size-7 text-[0.6rem]"
                  />
                </span>
                {frameLabel(item)}
                {item.grantId === wornId && (
                  <span className="font-normal text-muted-foreground">· wearing</span>
                )}
              </label>
            );
          })}
        </div>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-5">
        <span className="grid size-24 shrink-0 place-items-center">
          <FramedPreview
            person={profile}
            picture={frame.picture}
            kind={frame.kind}
            effects={unlocked}
            effect={frame.effectChoice}
            colour={previewColour}
            legendary={frame.legendary}
            className="size-20 text-lg"
          />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground">
            {unlocked
              ? worn
                ? "Choose what happens around the frame you wear. Everyone sees it on your profile, posts and replies."
                : "This frame keeps the effect you choose; others see it once you put the frame on."
              : "This frame doesn't come with effects. Streamers get them for their own frame with the 3-month or yearly plan, and for the frames they give."}
          </p>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="grid grid-cols-1 gap-1 text-xs font-semibold">
              <span className="flex items-center gap-1.5">
                <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[0.65rem] uppercase tracking-wide text-sky-300">
                  Rare
                </span>
                3-month plan, yours for good
              </span>
              <select
                className="form-field mt-0 h-10"
                aria-label="Rare effect"
                disabled={!unlocked || busy}
                value={
                  legendaryChoice
                    ? ""
                    : isLegendary(frame.effectChoice)
                      ? "own"
                      : (frame.effectChoice ?? "own")
                }
                onChange={(event) => {
                  const value = event.target.value;
                  if (value) void choose(value === "own" ? null : (value as FrameEffect));
                }}
              >
                {legendaryChoice && <option value="">—</option>}
                <option value="own">Frame's own ({effectNames[own]})</option>
                {rareEffects.map((value) => (
                  <option key={value} value={value}>
                    {effectNames[value]}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid grid-cols-1 gap-1 text-xs font-semibold">
              <span className="flex items-center gap-1.5">
                <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[0.65rem] uppercase tracking-wide text-amber-300">
                  Legendary
                </span>
                {frame.legendary ? (
                  "Yearly plan"
                ) : (
                  <span className="inline-flex items-center gap-1 font-normal text-muted-foreground">
                    <Lock className="size-3" />
                    Yearly plan
                  </span>
                )}
              </span>
              <select
                className="form-field mt-0 h-10"
                aria-label="Legendary effect"
                disabled={!unlocked || !frame.legendary || busy}
                value={legendaryChoice ?? ""}
                onChange={(event) => {
                  const value = event.target.value;
                  if (value) void choose(value as FrameEffect);
                }}
              >
                <option value="">
                  {frame.legendary ? "Choose a legendary effect…" : "Locked"}
                </option>
                {legendaryEffects.map((value) => (
                  <option key={value} value={value}>
                    {effectNames[value]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {unlocked && !frame.legendary && (
            <p className="mt-2 text-xs text-muted-foreground">
              Legendary effects show while you, or the streamer who gave you this frame, have the
              yearly plan.
            </p>
          )}
          <p className="mt-4 text-xs font-semibold">Colour</p>
          <div
            className={cn(
              "mt-2 flex flex-wrap items-center gap-2",
              !unlocked && "pointer-events-none opacity-50",
            )}
            role="radiogroup"
            aria-label="Effect colour"
          >
            {[
              { value: null, label: "Frame's own", swatch: ownColour },
              ...colourPicksFor[shown].map(([label, value]) => ({ value, label, swatch: value })),
            ].map((option) => {
              const checked = !draft && savedColour === option.value;
              return (
                <label
                  key={option.value ?? "own"}
                  className={cn(
                    "flex cursor-pointer items-center gap-1.5 rounded-full border py-1 pl-1.5 pr-3 text-xs font-semibold transition-colors hover:border-primary/60",
                    checked && "border-primary bg-primary/10 text-primary",
                  )}
                >
                  <input
                    type="radio"
                    name="effect-colour"
                    className="sr-only"
                    checked={checked}
                    disabled={!unlocked || busy}
                    onChange={() => void chooseColour(option.value)}
                  />
                  <span
                    className="size-4 rounded-full border border-white/20"
                    style={{ background: option.swatch }}
                    aria-hidden="true"
                  />
                  {option.label}
                </label>
              );
            })}
            <label
              className={cn(
                "flex cursor-pointer items-center gap-1.5 rounded-full border py-1 pl-1.5 pr-3 text-xs font-semibold transition-colors hover:border-primary/60",
                (draft ||
                  (savedColour &&
                    !colourPicksFor[shown].some(([, value]) => value === savedColour))) &&
                  "border-primary bg-primary/10 text-primary",
              )}
            >
              <input
                type="color"
                className="size-4 cursor-pointer rounded-full border-0 bg-transparent p-0"
                value={previewColour ?? ownColour}
                disabled={!unlocked || busy}
                onChange={(event) => setDraft(event.target.value.toLowerCase())}
              />
              Your own…
            </label>
            {draft && draft !== savedColour && (
              <Button
                type="button"
                size="sm"
                disabled={busy}
                onClick={() => void chooseColour(draft)}
              >
                Use this colour
              </Button>
            )}
            {draft && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => setDraft(null)}
              >
                Cancel
              </Button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

/** Show or hide the gold Legend badge next to your name (yearly plan; administrators: any time, in the Wardrobe). */
export function LegendSetting() {
  const { profile, refresh } = useAuth();
  const { busy, run } = useBusy();
  const shown = Boolean(profile?.legend);
  return (
    <section className="flex flex-wrap items-center gap-4 rounded-lg border p-5">
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex items-center gap-2 font-display text-lg font-semibold">
          Legend badge <LegendBadge on />
        </span>
        <span className="text-xs text-muted-foreground">
          Gold badge next to your name on posts, comments, the forum and your profile, while the
          yearly plan lasts.
        </span>
      </span>
      <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
        <input
          type="checkbox"
          className="size-4 accent-primary"
          checked={shown}
          disabled={busy || !profile}
          onChange={(event) => {
            const show = event.target.checked;
            void run(
              () => setShowLegend({ data: { show } }),
              show ? "Legend badge shown" : "Legend badge hidden",
            ).then((done) => (done ? refresh() : undefined));
          }}
        />
        Show it
      </label>
    </section>
  );
}

/**
 * Owner's wardrobe (administrators): everything on the Tavern, to wear with no
 * limits. Every frame (full version, with its flag and effects), any effect and
 * any title. New kinds of cosmetics belong here too.
 */
export function Wardrobe() {
  const { profile, refresh } = useAuth();
  const queryClient = useQueryClient();
  const { data: frames, isLoading } = useQuery(adminFramesQuery());
  const { data: mine } = useQuery(myFramesQuery());
  const { data: titles } = useQuery(myTitlesQuery());
  const { busy, run } = useBusy();
  const refreshAll = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["my-frames"] }),
      queryClient.invalidateQueries({ queryKey: ["admin-frames"] }),
      queryClient.invalidateQueries({ queryKey: ["my-titles"] }),
      refresh(),
    ]);
  const wearingFrame = (frames ?? []).find((frame) =>
    frame.holders.some((holder) => holder.username === profile?.username && holder.worn),
  );

  return (
    <div className="grid grid-cols-1 gap-8">
      <p className="text-sm leading-6 text-muted-foreground">
        As the owner you can wear everything on the Tavern, with no plan, fan badge or title needed.
        New cosmetics will show up here too.
      </p>

      <section>
        <h3 className="flex items-center gap-2 font-display text-lg font-semibold">
          <Frame className="size-4 text-primary" />
          Frames
        </h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Every frame, full version, with its flag and effects.
        </p>
        {isLoading ? (
          <p className="mt-4 text-sm text-muted-foreground">Loading frames…</p>
        ) : (
          <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(frames ?? []).map((frame) => {
              const wearing = frame.id === wearingFrame?.id;
              return (
                <li
                  key={frame.id}
                  className={cn(
                    "flex items-center gap-5 rounded-lg border px-5 py-5",
                    wearing && "border-primary bg-primary/5",
                  )}
                >
                  <span className="grid size-20 shrink-0 place-items-center">
                    <FramedPreview person={profile} picture={frame} kind="own" effects />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">{frame.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {effectNames[shownEffect(null, frame.effect)]}
                    </span>
                    {wearing ? (
                      <span className="mt-2 inline-block text-xs font-semibold text-primary">
                        Wearing
                      </span>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        className="mt-2"
                        disabled={busy}
                        onClick={() =>
                          void run(
                            () => adminWearFrame({ data: { frameId: frame.id } }),
                            `${frame.name} on`,
                          ).then((done) => (done ? refreshAll() : undefined))
                        }
                      >
                        Put on
                      </Button>
                    )}
                  </span>
                </li>
              );
            })}
            <li className="flex items-center rounded-lg border border-dashed px-5 py-5">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={busy || !mine?.wornId}
                onClick={() =>
                  void run(() => wearFrame({ data: { grantId: null } }), "Frame off").then(
                    (done) => (done ? refreshAll() : undefined),
                  )
                }
              >
                <X />
                Take the frame off
              </Button>
            </li>
          </ul>
        )}
      </section>

      {mine?.frames.length ? (
        <EffectPicker frames={mine.frames} wornId={mine.wornId} admin />
      ) : null}

      <LegendSetting />

      <section>
        <h3 className="flex items-center gap-2 font-display text-lg font-semibold">
          <Award className="size-4 text-primary" />
          Title
        </h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Any title, earned or not, on the flag under your avatar.
        </p>
        <select
          className="form-field max-w-sm"
          aria-label="Title you show"
          value={titles?.shownId ?? ""}
          disabled={busy || !titles}
          onChange={(event) =>
            void run(
              () => showTitle({ data: { titleId: event.target.value || null } }),
              event.target.value ? "Title shown" : "No title shown",
            ).then((done) => (done ? refreshAll() : undefined))
          }
        >
          <option value="">No title</option>
          {(titles?.titles ?? []).map((title) => (
            <option key={title.id} value={title.id}>
              {title.name} ({title.kind === "forum" ? "forum" : "blog"} · {title.threshold})
            </option>
          ))}
        </select>
      </section>
    </div>
  );
}

function FrameChoice({
  checked,
  disabled,
  onSelect,
  label,
  detail,
  children,
  fresh = false,
}: {
  checked: boolean;
  disabled: boolean;
  onSelect: () => void;
  label: string;
  detail: string;
  children: React.ReactNode;
  fresh?: boolean;
}) {
  return (
    <label
      className={cn(
        "relative flex cursor-pointer items-center gap-5 rounded-lg border px-5 py-5 transition-colors hover:border-primary/60",
        checked && "border-primary bg-primary/5",
      )}
    >
      {fresh && (
        <span className="absolute right-3 top-3 inline-flex items-center gap-1.5 text-xs font-semibold text-red-400">
          <span className="new-dot" />
          New
        </span>
      )}
      <input
        type="radio"
        name="worn-frame"
        className="sr-only"
        checked={checked}
        disabled={disabled}
        onChange={onSelect}
      />
      <span className="grid size-20 shrink-0 place-items-center">{children}</span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{label}</span>
        <span className="mt-0.5 block text-xs text-muted-foreground">{detail}</span>
        {checked && (
          <span className="mt-1.5 inline-block text-xs font-semibold text-primary">Wearing</span>
        )}
      </span>
    </label>
  );
}

// Streamer panel ---------------------------------------------------------------

/** Give your frame to followers of your tag, within 10% of followers (at least 1); yearly plan 20% (at least 3). */
export function FrameGiving({ onSeePlans }: { onSeePlans: () => void }) {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery(myFrameGivingQuery());
  const { data: followers } = useQuery(myTagFollowersQuery());
  const { busy, run } = useBusy();
  const [frameId, setFrameId] = useState("");
  const [search, setSearch] = useState("");
  const chosenFrame = frameId || data?.frames[0]?.id || "";
  // Followers who already wear the chosen frame, so the list can mark them.
  const wearing = useMemo(
    () =>
      new Set(
        data?.gifts.filter((gift) => gift.frameId === chosenFrame).map((gift) => gift.username),
      ),
    [data, chosenFrame],
  );
  const shown = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return [...(followers ?? [])]
      .filter(
        (person) =>
          !needle ||
          person.display_name.toLowerCase().includes(needle) ||
          person.username.toLowerCase().includes(needle),
      )
      .sort(
        (a, b) =>
          Number(wearing.has(a.username)) - Number(wearing.has(b.username)) ||
          a.display_name.localeCompare(b.display_name),
      );
  }, [followers, search, wearing]);

  const refreshAll = () => queryClient.invalidateQueries({ queryKey: ["my-frames"] });
  async function give(username: string, name: string) {
    if (!chosenFrame) return;
    const done = await run(
      () => giveFrame({ data: { frameId: chosenFrame, username } }),
      `Frame given to ${name}`,
    );
    if (done) await refreshAll();
  }

  if (isLoading || !data)
    return (
      <section className="panel p-6 sm:p-8">
        <p className="text-sm text-muted-foreground">Loading your frames…</p>
      </section>
    );
  const full = !data.unlimited && data.given >= data.limit;
  const pictureOf = (id: string) => data.frames.find((frame) => frame.id === id)?.picture;

  return (
    <div className="grid grid-cols-1 gap-8">
      <section className="panel p-6 sm:p-8">
        <div className="flex items-center gap-2">
          <Frame className="size-4 text-primary" />
          <p className="eyebrow">Avatar frames</p>
        </div>
        <h2 className="display-title mt-3 text-2xl">Reward your most loyal viewers</h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
          Frames are free. You wear the full version of your frame; viewers you give it to wear a
          simpler version around their avatar everywhere on the Tavern and keep it for good.
        </p>
        {!data.frames.length ? (
          <p className="mt-6 rounded-md border border-dashed p-4 text-sm leading-6 text-muted-foreground">
            You don't have a frame yet. Frames are designed by the Tavern's administrators for each
            streamer. Ask them for yours.
          </p>
        ) : (
          <div className="mt-6 flex flex-wrap gap-8">
            {data.frames.map((frame) => (
              <div key={frame.id} className="flex items-center gap-12">
                <figure className="grid justify-items-center gap-2">
                  <span className="grid size-24 place-items-center">
                    <FramedPreview
                      person={profile}
                      picture={frame.picture}
                      kind="own"
                      effects={data.sparkles}
                      className="size-20"
                    />
                  </span>
                  <figcaption className="text-xs text-muted-foreground">You</figcaption>
                </figure>
                <figure className="grid justify-items-center gap-2">
                  <span className="grid size-24 place-items-center">
                    <FramedPreview
                      person={null}
                      picture={frame.picture}
                      kind="gift"
                      effects={data.sparkles}
                      className="size-20"
                    />
                  </span>
                  <figcaption className="text-xs text-muted-foreground">Your viewers</figcaption>
                </figure>
              </div>
            ))}
          </div>
        )}
      </section>

      {data.frames.length > 0 && (
        <section className="panel p-6 sm:p-8">
          <div className="flex items-center gap-2">
            <Gift className="size-4 text-primary" />
            <p className="eyebrow">Give a frame</p>
          </div>
          <h2 className="display-title mt-3 text-2xl">Choose who wears your frame</h2>

          {data.unlimited ? (
            <p className="mt-4 rounded-md border p-4 text-sm leading-6 text-muted-foreground">
              <span className="font-semibold text-foreground">No limit.</span> As an administrator
              you can give your frame to any of your followers. In the admin panel you can also give
              any frame to members who don't follow you.
            </p>
          ) : (
            <>
              <dl className="mt-5 grid grid-cols-3 gap-2 sm:max-w-lg sm:gap-3">
                {[
                  { label: "You can give", value: data.limit, hint: "at a time" },
                  { label: "Given", value: data.given, hint: "wearing it now" },
                  {
                    label: "Left",
                    value: Math.max(0, data.limit - data.given),
                    hint: "to give",
                    accent: true,
                  },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className={cn(
                      "rounded-lg border px-3 py-3 text-center",
                      stat.accent && "border-primary/50 bg-primary/10",
                    )}
                  >
                    <dt className="text-[0.7rem] font-semibold uppercase tracking-wider text-muted-foreground">
                      {stat.label}
                    </dt>
                    <dd
                      className={cn(
                        "mt-1 font-display text-3xl font-semibold tabular-nums",
                        stat.accent && "text-primary",
                      )}
                    >
                      {stat.value}
                    </dd>
                    <dd className="text-[0.7rem] text-muted-foreground">{stat.hint}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-4 text-sm leading-6 text-muted-foreground">
                {data.moreGifts
                  ? "With your yearly plan you can give 20% of your followers, rounded down, but always at least 3"
                  : "You can give 10% of your followers, rounded down, but always at least 1"}
                . You have {data.followers} {data.followers === 1 ? "follower" : "followers"}.
                Taking a frame back frees a place. If you lose followers, nobody loses their frame;
                you just can't give new ones until you're below the limit again.
                {!data.moreGifts && (
                  <>
                    {" "}
                    The yearly plan doubles it: 20% of followers, at least 3.{" "}
                    <button
                      type="button"
                      className="font-semibold text-primary hover:underline"
                      onClick={onSeePlans}
                    >
                      See plans
                    </button>
                  </>
                )}
              </p>
            </>
          )}
          <p className="mt-4 flex items-start gap-2 text-sm text-muted-foreground">
            <Sparkles className="mt-0.5 size-4 shrink-0 text-primary" />
            <span>
              {data.sparkles ? (
                "Your plan turns on your frame's effect (sparkles, glitch, lightning, aurora or smoke) for your frame and the frames you give. They keep it for good, even if your plan ends."
              ) : (
                <>
                  Your frame's effect (sparkles, glitch, lightning, aurora or smoke) on your frame
                  and the frames you give comes with the 3-month and yearly plans, including frames
                  you've already given.{" "}
                  <button
                    type="button"
                    className="font-semibold text-primary hover:underline"
                    onClick={onSeePlans}
                  >
                    See plans
                  </button>
                </>
              )}
            </span>
          </p>

          {data.frames.length > 1 && (
            <div className="mt-6 flex flex-wrap gap-2" role="radiogroup" aria-label="Frame to give">
              {data.frames.map((frame, index) => {
                const checked = frame.id === chosenFrame;
                return (
                  <label
                    key={frame.id}
                    className={cn(
                      "flex cursor-pointer items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-xs font-semibold transition-colors hover:border-primary/60",
                      checked && "border-primary bg-primary/10 text-primary",
                    )}
                  >
                    <input
                      type="radio"
                      name="gift-frame"
                      className="sr-only"
                      checked={checked}
                      onChange={() => setFrameId(frame.id)}
                    />
                    <span className="grid size-9 shrink-0 place-items-center">
                      <FramedPreview
                        person={null}
                        picture={frame.picture}
                        kind="gift"
                        effects={false}
                        className="size-7 text-[0.6rem]"
                      />
                    </span>
                    Frame {index + 1}
                  </label>
                );
              })}
            </div>
          )}

          <div className="mt-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-display text-lg font-semibold">Your followers</h3>
                <p className="text-xs text-muted-foreground">
                  Only members who follow you can receive your frame.
                </p>
              </div>
              {(followers?.length ?? 0) > 6 && (
                <input
                  type="search"
                  className="form-field mt-0 h-9 w-full sm:w-56"
                  placeholder="Search followers"
                  aria-label="Search followers"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              )}
            </div>
            {!followers ? (
              <p className="mt-4 text-sm text-muted-foreground">Loading followers…</p>
            ) : !followers.length ? (
              <p className="mt-4 rounded-md border border-dashed p-4 text-sm leading-6 text-muted-foreground">
                Nobody follows you yet. Share your profile with your viewers: once they follow you,
                they appear here.
              </p>
            ) : !shown.length ? (
              <p className="mt-4 text-sm text-muted-foreground">Nobody matches “{search}”.</p>
            ) : (
              <ul className="mt-4 grid max-h-[28rem] grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                {shown.map((person) => {
                  const has = wearing.has(person.username);
                  return (
                    <li
                      key={person.username}
                      className="flex min-w-0 items-center gap-3 rounded-md border px-3 py-2.5"
                    >
                      <Avatar author={person} className="size-9 shrink-0 text-xs" />
                      <span className="min-w-0 flex-1">
                        <MemberName
                          username={person.username}
                          className="block truncate text-sm font-semibold"
                        >
                          {person.display_name}
                        </MemberName>
                        <span className="block truncate text-xs text-muted-foreground">
                          @{person.username}
                        </span>
                      </span>
                      {has ? (
                        <span className="shrink-0 text-xs font-semibold text-primary">Wearing</span>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          className="shrink-0"
                          disabled={busy || full}
                          onClick={() => void give(person.username, person.display_name)}
                        >
                          <Gift />
                          Give
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            {full && (
              <p className="mt-3 text-xs text-muted-foreground">
                You've given all {data.limit} of your frames. Take one back below to give it to
                someone else.
              </p>
            )}
          </div>
        </section>
      )}

      {data.gifts.length > 0 && (
        <section className="panel p-6 sm:p-8">
          <h2 className="display-title text-2xl">
            Wearing your frame{" "}
            <span className="ml-1 tabular-nums text-muted-foreground">{data.gifts.length}</span>
          </h2>
          <ul className="mt-6 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {data.gifts.map((gift) => {
              const picture = pictureOf(gift.frameId);
              const person = {
                display_name: gift.display_name,
                username: gift.username,
                avatar_url: gift.avatar_url,
              };
              return (
                <li
                  key={gift.grantId}
                  className="flex items-center gap-4 rounded-md border px-4 py-3"
                >
                  <span className="grid size-14 shrink-0 place-items-center">
                    {picture ? (
                      <FramedPreview
                        person={person}
                        picture={picture}
                        kind="gift"
                        effects={false}
                        className="size-10"
                      />
                    ) : (
                      <Avatar author={person} />
                    )}
                  </span>
                  <Link
                    to="/members/$username"
                    params={{ username: gift.username }}
                    className="min-w-0 flex-1 hover:text-primary"
                  >
                    <span className="block truncate text-sm font-semibold">
                      {gift.display_name}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      @{gift.username} · since {formatDate(gift.given_at)}
                    </span>
                  </Link>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      void run(
                        () => takeBackFrame({ data: { grantId: gift.grantId } }),
                        `Frame taken back from ${gift.display_name}`,
                      ).then((done) => done && refreshAll())
                    }
                  >
                    <Undo2 />
                    Take back
                  </Button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

// Admin panel ----------------------------------------------------------------

type Picked = { base64: string; hole: number; preview: string } | null;
type PictureField = "full" | "simple" | "flag";

/** Under a picture field: preparing, the reason a file was refused, or that a new one is ready. */
function PictureStatus({
  status,
  picked,
}: {
  status: { loading?: boolean; error?: string };
  picked: boolean;
}) {
  if (status.loading)
    return (
      <span className="text-xs text-muted-foreground" role="status">
        Preparing the picture…
      </span>
    );
  if (status.error)
    return (
      <span className="text-xs font-medium text-destructive" role="alert">
        {status.error}
      </span>
    );
  return picked ? (
    <span className="text-xs text-primary" role="status">
      New picture ready. Save to use it.
    </span>
  ) : null;
}

/** Administrators add frames, upload both versions and assign them to streamers. */
export function AdminFrames() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery(adminFramesQuery());
  const { data: realm } = useQuery(adminQuery());
  const members = useMemo<Member[]>(() => {
    const roles = new Map<string, string[]>();
    for (const row of realm?.roles ?? [])
      roles.set(row.user_id, [...(roles.get(row.user_id) ?? []), row.role]);
    return (realm?.profiles ?? []).map((profile) => ({
      username: profile.username,
      display_name: profile.display_name,
      streams: (roles.get(profile.id) ?? []).some(
        (role) => role === "streamer" || role === "creator" || role === "admin",
      ),
    }));
  }, [realm]);
  const { busy, run } = useBusy();
  const [editing, setEditing] = useState<AdminFrame | "new" | null>(null);
  const refreshAll = () => queryClient.invalidateQueries({ queryKey: ["admin-frames"] });

  return (
    <section className="panel mt-8 p-6 sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Frame className="size-4 text-primary" />
            <p className="eyebrow">Cosmetics</p>
          </div>
          <h2 className="display-title mt-3 text-2xl">Avatar frames</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
            Assign a frame to a streamer: they wear the full version and give the simple version for
            free to up to 10% of their followers (at least 1; 20%, at least 3, with the yearly
            plan). The 3-month or yearly plan adds sparkles. You can give any frame to anyone,
            without a limit. Names are only shown here.
          </p>
        </div>
        {!editing && (
          <Button onClick={() => setEditing("new")}>
            <Plus />
            New frame
          </Button>
        )}
      </div>
      {editing && (
        <FrameForm
          key={editing === "new" ? "new" : editing.id}
          frame={editing === "new" ? null : editing}
          onDone={async (saved) => {
            setEditing(null);
            if (saved) await refreshAll();
          }}
        />
      )}
      {isLoading || !data ? (
        <p className="mt-6 text-sm text-muted-foreground">Loading frames…</p>
      ) : !data.length ? (
        <p className="mt-6 text-sm text-muted-foreground">No frames yet.</p>
      ) : (
        <ul className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {data.map((frame) => (
            <li key={frame.id} className="rounded-lg border p-5">
              <div className="flex flex-wrap items-center gap-5">
                <span className="grid size-20 place-items-center">
                  <FramedPreview
                    person={null}
                    picture={frame}
                    kind="own"
                    effects
                    className="size-14"
                  />
                </span>
                <span className="grid size-20 place-items-center">
                  <FramedPreview
                    person={null}
                    picture={frame}
                    kind="gift"
                    effects
                    className="size-14"
                  />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 font-semibold">
                    <span
                      className="size-3 shrink-0 rounded-full"
                      style={{ background: frame.spark_color }}
                    />
                    {frame.name}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {frame.simple_path === frame.full_path ? "No simple version yet · " : ""}
                    {frame.holders.length}{" "}
                    {frame.holders.length === 1 ? "member has" : "members have"} it · worn by{" "}
                    {frame.holders.filter((holder) => holder.worn).length}
                  </p>
                  {frame.flag_path ? (
                    <TitleFlag title="Crystal Keeper" frame={frame} className="mt-2" />
                  ) : (
                    <p className="mt-1 text-xs text-muted-foreground">
                      No title flag yet (plain ribbon)
                    </p>
                  )}
                </div>
                <div className="flex gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Edit ${frame.name}`}
                    onClick={() => setEditing(frame)}
                  >
                    <Pencil />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Delete ${frame.name}`}
                    disabled={busy}
                    onClick={() => {
                      if (window.confirm(`Delete "${frame.name}"? Everyone who has it loses it.`))
                        void run(
                          () => deleteFrame({ data: { id: frame.id } }),
                          "Frame deleted",
                        ).then((done) => done && refreshAll());
                    }}
                  >
                    <Trash2 />
                  </Button>
                </div>
              </div>
              <FrameOwners frame={frame} members={members} onChange={refreshAll} />
              <FrameHolders frame={frame} members={members} onChange={refreshAll} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function FrameOwners({
  frame,
  members,
  onChange,
}: {
  frame: AdminFrame;
  members: Member[];
  onChange: () => Promise<void>;
}) {
  const { busy, run } = useBusy();
  const [username, setUsername] = useState("");
  return (
    <div className="mt-4 border-t pt-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Streamers
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {!frame.owners.length && (
          <span className="text-sm text-muted-foreground">Not assigned yet</span>
        )}
        {frame.owners.map((owner) => (
          <span
            key={owner.streamerId}
            className="inline-flex items-center gap-1 rounded-full border py-0.5 pl-3 pr-1 text-sm"
          >
            <MemberName username={owner.username}>{owner.display_name}</MemberName>
            <button
              type="button"
              className="rounded-full p-1 text-muted-foreground hover:text-destructive"
              aria-label={`Unassign ${owner.display_name}`}
              disabled={busy}
              onClick={() =>
                void run(
                  () =>
                    unassignFrame({ data: { frameId: frame.id, streamerId: owner.streamerId } }),
                  "Unassigned. Frames they gave stay with their viewers.",
                ).then((done) => done && onChange())
              }
            >
              <X className="size-3.5" />
            </button>
          </span>
        ))}
      </div>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (username.trim())
            void run(
              () => assignFrame({ data: { frameId: frame.id, username } }),
              "Frame assigned",
            ).then((done) => {
              if (done) {
                setUsername("");
                void onChange();
              }
            });
        }}
      >
        <MemberPicker
          members={members.filter(
            (member) =>
              member.streams && !frame.owners.some((owner) => owner.username === member.username),
          )}
          value={username}
          onChange={setUsername}
          placeholder="Choose a streamer"
          label={`Assign ${frame.name} to a streamer`}
        />
        <Button type="submit" size="sm" variant="outline" disabled={busy || !username.trim()}>
          Assign
        </Button>
      </form>
    </div>
  );
}

/** Administrators: everyone who has the frame, and giving it to anyone without a limit. */
const tierChoices: { tier: PremiumTerm; label: string }[] = [
  { tier: 1, label: "Monthly tier · no effects" },
  { tier: 3, label: "3-month tier · rare effects" },
  { tier: 12, label: "Yearly tier · all effects" },
];

function FrameHolders({
  frame,
  members,
  onChange,
}: {
  frame: AdminFrame;
  members: Member[];
  onChange: () => Promise<void>;
}) {
  const { busy, run } = useBusy();
  const [username, setUsername] = useState("");
  const [version, setVersion] = useState<"simple" | "full">("simple");
  const [tier, setTier] = useState<PremiumTerm>(1);
  function give(event: FormEvent) {
    event.preventDefault();
    if (!username.trim()) return;
    void run(
      () => adminGiveFrame({ data: { frameId: frame.id, username, version, tier } }),
      "Frame given",
    ).then((done) => {
      if (done) {
        setUsername("");
        void onChange();
      }
    });
  }
  return (
    <div className="mt-4 border-t pt-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Members with this frame
      </p>
      {!frame.holders.length ? (
        <p className="mt-2 text-sm text-muted-foreground">Nobody yet</p>
      ) : (
        <ul className="mt-2 flex max-h-40 flex-wrap gap-2 overflow-y-auto">
          {frame.holders.map((holder) => (
            <li
              key={holder.grantId}
              className="inline-flex items-center gap-1 rounded-full border py-0.5 pl-3 pr-1 text-sm"
              title={holder.from ? `From @${holder.from}` : undefined}
            >
              <MemberName username={holder.username}>{holder.display_name}</MemberName>
              <span className="text-xs text-muted-foreground">
                {holder.kind === "own" ? "full" : "simple"}
                {holder.tier ? ` · ${termLabels[holder.tier]}` : holder.effects ? " · effect" : ""}
                {holder.worn ? " · worn" : ""}
              </span>
              <button
                type="button"
                className="rounded-full p-1 text-muted-foreground hover:text-destructive"
                aria-label={`Take the frame back from ${holder.display_name}`}
                disabled={busy}
                onClick={() => {
                  if (window.confirm(`Take this frame back from ${holder.display_name}?`))
                    void run(
                      () => adminTakeBackFrame({ data: { grantId: holder.grantId } }),
                      "Frame taken back",
                    ).then((done) => done && onChange());
                }}
              >
                <X className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form className="mt-3 flex flex-wrap items-center gap-2" onSubmit={give}>
        <MemberPicker
          members={members.filter(
            (member) => !frame.holders.some((holder) => holder.username === member.username),
          )}
          value={username}
          onChange={setUsername}
          placeholder="Choose a member"
          label={`Give ${frame.name} to a member`}
        />
        <select
          className="form-field mt-0 h-9 w-auto py-0"
          value={version}
          onChange={(event) => setVersion(event.target.value === "full" ? "full" : "simple")}
          aria-label="Version"
        >
          <option value="simple">Simple version</option>
          <option value="full">Full version</option>
        </select>
        <select
          className="form-field mt-0 h-9 w-auto py-0"
          value={tier}
          onChange={(event) => setTier(Number(event.target.value) as PremiumTerm)}
          aria-label="Plan tier"
        >
          {tierChoices.map((choice) => (
            <option key={choice.tier} value={choice.tier}>
              {choice.label}
            </option>
          ))}
        </select>
        <Button type="submit" size="sm" variant="outline" disabled={busy || !username.trim()}>
          <Gift />
          Give
        </Button>
      </form>
      <p className="mt-2 text-xs text-muted-foreground">
        No limit, and they don't need to follow anyone. Doesn't count towards any streamer's limit.
        The tier decides the effects, whatever the member's own plan: Monthly none, 3 months rare
        effects, Yearly also legendary ones.
      </p>
    </div>
  );
}

export type Member = { username: string; display_name: string; streams: boolean };

/** A list to pick a member from, with a search box once the list gets long. */
export function MemberPicker({
  members,
  value,
  onChange,
  placeholder,
  label,
}: {
  members: Member[];
  value: string;
  onChange: (username: string) => void;
  placeholder: string;
  label: string;
}) {
  const [search, setSearch] = useState("");
  const shown = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const sorted = [...members].sort((a, b) => a.display_name.localeCompare(b.display_name));
    return needle
      ? sorted.filter(
          (member) =>
            member.display_name.toLowerCase().includes(needle) ||
            member.username.toLowerCase().includes(needle) ||
            member.username === value,
        )
      : sorted;
  }, [members, search, value]);
  return (
    <div className="flex min-w-48 flex-1 flex-wrap gap-2">
      {members.length > 12 && (
        <input
          type="search"
          className="form-field mt-0 h-9 w-32 py-0"
          placeholder="Search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          aria-label={`Search: ${label}`}
        />
      )}
      <select
        className="form-field mt-0 h-9 min-w-40 flex-1 py-0"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-label={label}
        disabled={!members.length}
      >
        <option value="">{members.length ? placeholder : "Nobody to choose"}</option>
        {shown.map((member) => (
          <option key={member.username} value={member.username}>
            {member.display_name} (@{member.username})
          </option>
        ))}
      </select>
    </div>
  );
}

function FrameForm({
  frame,
  onDone,
}: {
  frame: AdminFrame | null;
  onDone: (saved: boolean) => Promise<void>;
}) {
  const { busy, run } = useBusy();
  const [name, setName] = useState(frame?.name ?? "");
  const [color, setColor] = useState(frame?.spark_color ?? "#f0c36a");
  const [effect, setEffect] = useState<FrameEffect>(
    frameEffects.find((name) => name === frame?.effect) ?? "sparkles",
  );
  const colourPicks = colourPicksFor[effect];
  const [full, setFull] = useState<Picked>(null);
  const [simple, setSimple] = useState<Picked>(null);
  const [flag, setFlag] = useState<{ base64: string; preview: string } | null>(null);
  const [removeFlag, setRemoveFlag] = useState(false);

  // Per picture field: being prepared, or why the chosen file can't be used.
  // Errors stay next to the field until another file is chosen.
  const [status, setStatus] = useState<Record<PictureField, { loading?: boolean; error?: string }>>(
    { full: {}, simple: {}, flag: {} },
  );
  const preparing = Object.values(status).some((field) => field.loading);

  async function choose<T>(
    field: PictureField,
    input: HTMLInputElement,
    prepare: (file: File) => Promise<T>,
    done: (value: T) => void,
  ) {
    const file = input.files?.[0];
    // Clear the input so choosing the same file again (after fixing it) works.
    input.value = "";
    if (!file) return;
    setStatus((current) => ({ ...current, [field]: { loading: true } }));
    try {
      done(await prepare(file));
      setStatus((current) => ({ ...current, [field]: {} }));
    } catch (error) {
      const message = `${file.name}: ${errorMessage(error)}`;
      setStatus((current) => ({ ...current, [field]: { error: message } }));
      toast.error(message);
    }
  }
  const [saveError, setSaveError] = useState<string | null>(null);
  async function save(event: FormEvent) {
    event.preventDefault();
    setSaveError(null);
    const done = await run(
      () =>
        saveFrame({
          data: {
            ...(frame ? { id: frame.id } : {}),
            name,
            sparkColor: color,
            effect,
            ...(full ? { full: { base64: full.base64, hole: full.hole } } : {}),
            ...(simple ? { simple: { base64: simple.base64, hole: simple.hole } } : {}),
            ...(flag ? { flag: { base64: flag.base64 } } : removeFlag ? { removeFlag: true } : {}),
          },
        }).catch((error: unknown) => {
          setSaveError(errorMessage(error));
          throw error;
        }),
      frame ? "Frame saved" : "Frame added",
    );
    if (done) await onDone(true);
  }
  const previewPicture = (picked: Picked, fallback: string | undefined): FramePicture | null => {
    const path = picked?.preview ?? fallback;
    return path
      ? {
          full_path: path,
          simple_path: path,
          spark_color: color,
          hole: picked?.hole ?? frame?.hole ?? 0.35,
          effect,
        }
      : null;
  };
  const fullPreview = previewPicture(full, frame?.full_path);
  const simplePreview = previewPicture(simple, frame?.simple_path);

  return (
    <form
      onSubmit={(event) => void save(event)}
      className="mt-6 grid grid-cols-1 gap-5 rounded-lg border bg-background/40 p-5"
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_auto_auto]">
        <label className="grid grid-cols-1 gap-1 text-sm">
          Name (only for administrators)
          <input
            className="form-field mt-0"
            value={name}
            maxLength={40}
            required
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label className="grid grid-cols-1 gap-1 text-sm">
          Effect
          <select
            className="form-field mt-0 h-10"
            value={effect}
            onChange={(event) => setEffect(event.target.value as FrameEffect)}
          >
            <optgroup label="Rare">
              {rareEffects.map((value) => (
                <option key={value} value={value}>
                  {effectNames[value]}
                </option>
              ))}
            </optgroup>
            <optgroup label="Legendary (yearly plan)">
              {legendaryEffects.map((value) => (
                <option key={value} value={value}>
                  {effectNames[value]}
                </option>
              ))}
            </optgroup>
          </select>
        </label>
        <div className="grid grid-cols-1 gap-1 text-sm">
          <label htmlFor="frame-color">{colourLabel[effect]}</label>
          <div className="flex items-center gap-2">
            <input
              id="frame-color"
              type="color"
              className="h-10 w-20 cursor-pointer rounded-md border bg-transparent p-1"
              value={color}
              onChange={(event) => setColor(event.target.value)}
            />
            {colourPicks.map(([label, value]) => (
              <button
                key={value}
                type="button"
                title={label}
                aria-label={`${label} colour`}
                className={cn(
                  "size-7 rounded-full border-2",
                  color === value ? "border-foreground" : "border-transparent",
                )}
                style={{ background: value, boxShadow: `0 0 8px ${value}` }}
                onClick={() => setColor(value)}
              />
            ))}
          </div>
        </div>
      </div>
      <p className="-mt-2 text-xs text-muted-foreground">
        {effectHelp[effect]} The colour is also used for the plain title ribbon. Members see the
        effect when the frame comes with effects (full version with a 3-month or yearly plan, or
        given by you with the effect).
      </p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {(
          [
            ["full", "Full version (streamer)", full, setFull, fullPreview],
            ["simple", "Simple version (viewers)", simple, setSimple, simplePreview],
          ] as const
        ).map(([field, label, picked, set, preview]) => (
          <div key={field} className="flex items-center gap-4 rounded-md border p-4">
            <span className="grid size-20 shrink-0 place-items-center">
              {preview ? (
                <FramedPreview
                  person={null}
                  picture={preview}
                  kind="own"
                  effects
                  className="size-14"
                />
              ) : (
                <Frame className="size-8 text-muted-foreground" />
              )}
            </span>
            <label className="grid grid-cols-1 min-w-0 gap-1 text-sm">
              {label}
              <input
                type="file"
                accept="image/png,image/webp"
                className="text-xs file:mr-3 file:rounded-md file:border file:bg-secondary file:px-3 file:py-1.5 file:text-foreground"
                onChange={(event) =>
                  void choose(field, event.currentTarget, prepareFramePicture, set)
                }
              />
              <PictureStatus status={status[field]} picked={Boolean(picked)} />
              <span className="text-xs text-muted-foreground">
                PNG or WebP, at least 256 px, with a transparent middle. Not quite square is fine:
                it's centred on a square.
                {field === "simple" ? " Until you add it, viewers wear the full version." : ""}
              </span>
            </label>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-4 rounded-md border p-4">
        <span className="grid min-w-44 place-items-center">
          <TitleFlag
            title="Crystal Keeper"
            size="lg"
            frame={{
              full_path: "",
              simple_path: "",
              spark_color: color,
              hole: 0.35,
              flag_path: flag?.preview ?? (removeFlag ? null : (frame?.flag_path ?? null)),
            }}
          />
        </span>
        <label className="grid grid-cols-1 min-w-0 flex-1 gap-1 text-sm">
          Title flag (optional)
          <input
            type="file"
            accept="image/png,image/webp"
            className="text-xs file:mr-3 file:rounded-md file:border file:bg-secondary file:px-3 file:py-1.5 file:text-foreground"
            onChange={(event) =>
              void choose("flag", event.currentTarget, prepareFlagPicture, (value) => {
                setFlag(value);
                setRemoveFlag(false);
              })
            }
          />
          <PictureStatus status={status.flag} picked={Boolean(flag)} />
          <span className="text-xs text-muted-foreground">
            PNG or WebP, at least {flagHeight} px high and 2.5–8 times as wide (e.g. 800×
            {flagHeight}; larger pictures are scaled down). The left and right {flagHeight}×
            {flagHeight} ends stay as drawn, the middle stretches to fit the title. Without a flag,
            titles use a plain ribbon in the sparkle colour.
          </span>
        </label>
        {(flag || (frame?.flag_path && !removeFlag)) && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setFlag(null);
              setRemoveFlag(Boolean(frame?.flag_path));
            }}
          >
            <X className="size-4" />
            Remove flag
          </Button>
        )}
      </div>
      {saveError && (
        <p
          className="rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          role="alert"
        >
          Couldn't save: {saveError}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy || preparing || !name.trim() || (!frame && !full)}>
          {busy ? "Saving…" : frame ? "Save frame" : "Add frame"}
        </Button>
        {!frame && !full && (
          <span className="self-center text-xs text-muted-foreground">
            Choose the full version picture to add the frame.
          </span>
        )}
        <Button type="button" variant="ghost" onClick={() => void onDone(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
