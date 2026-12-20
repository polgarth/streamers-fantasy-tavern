import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarClock,
  CalendarPlus,
  Globe2,
  Palette,
  Plus,
  Radio,
  Save,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth-provider";
import { Avatar } from "@/components/community/Avatar";
import { Button } from "@/components/ui/button";
import { ScheduleCalendar } from "@/components/community/ScheduleCalendar";
import {
  addMyStream,
  deleteMyStreamEvent,
  saveMyScheduleLook,
  saveMyTimezone,
  saveMyWeeklyPlan,
  skipMyStreamSlot,
  streamScheduleQuery,
  type UpcomingStreamer,
} from "@/lib/schedule.functions";
import { errorMessage } from "@/lib/format";
import {
  browserTimeZone,
  describeTimes,
  occurrences,
  scheduleAccents,
  scheduleLookOf,
  offsetLabel,
  offsetMinutes,
  timeZoneList,
  weekdayNames,
  zonedParts,
  zonedToUtc,
  type Occurrence,
  type ScheduleAccent,
  type ScheduleLook,
  type StreamSchedule,
  type StreamSlot,
} from "@/lib/schedule";
import { cn } from "@/lib/utils";

/** The visitor's time zone. Null during server rendering and the first paint, so the page hydrates cleanly. */
function useViewerTimeZone() {
  const [zone, setZone] = useState<string | null>(null);
  useEffect(() => {
    setZone(browserTimeZone());
  }, []);
  return zone;
}

/** The current time, refreshed every minute; null until the page runs in the browser. */
function useNow() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

function TimeRange({
  start,
  end,
  streamerZone,
  viewerZone,
  withDate,
  className,
}: {
  start: Date;
  end: Date;
  streamerZone: string;
  viewerZone: string | null;
  withDate: boolean;
  className?: string;
}) {
  const { main, local } = describeTimes(start, end, streamerZone, viewerZone, withDate);
  return (
    <span className={cn("tabular-nums", className)}>
      <span className="font-semibold text-foreground">{main}</span>
      {local && (
        <>
          {" "}
          <span className="inline-block text-muted-foreground">({local} your time)</span>
        </>
      )}
    </span>
  );
}

function zoneNote(zone: string, viewerZone: string | null, at: Date) {
  const own = `Times are in ${zone.replaceAll("_", " ")} time (${offsetLabel(offsetMinutes(at, zone))})`;
  if (!viewerZone || offsetMinutes(at, viewerZone) === offsetMinutes(at, zone)) return `${own}.`;
  return `${own}. Your local time (${viewerZone.replaceAll("_", " ")}) is in brackets.`;
}

function hasPlan(schedule: StreamSchedule) {
  return (
    Boolean(schedule.timezone) &&
    (schedule.slots.length > 0 || schedule.events.some((event) => event.kind === "extra"))
  );
}

/** Public profile: the stream calendar. Renders nothing when the streamer has no plan. */
export function ScheduleView({ schedule, look }: { schedule: StreamSchedule; look: ScheduleLook }) {
  const viewerZone = useViewerTimeZone();
  const now = useNow();
  if (!schedule.timezone || !hasPlan(schedule)) return null;
  return <ScheduleCalendar schedule={schedule} look={look} now={now} viewerZone={viewerZone} />;
}

/** /live: the coming week across all streamers, soonest first. */
export function UpcomingStreams({ entries }: { entries: UpcomingStreamer[] }) {
  const viewerZone = useViewerTimeZone();
  const now = useNow();
  const items = useMemo(() => {
    if (!now) return [];
    return entries
      .flatMap((entry) =>
        occurrences(entry.schedule, now, 7)
          .filter((item) => !item.skipped)
          .map((item) => ({ ...item, entry })),
      )
      .sort((a, b) => a.start.getTime() - b.start.getTime())
      .slice(0, 24);
  }, [entries, now]);
  if (!entries.length) return null;

  return (
    <section className="mt-14">
      <div className="flex items-center gap-2">
        <CalendarClock className="size-4 text-primary" />
        <p className="eyebrow">Upcoming streams</p>
      </div>
      <h2 className="display-title mt-3 text-3xl">This week in the realm</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Each time is in the streamer's own time zone
        {viewerZone ? (
          <>, with your local time ({viewerZone.replaceAll("_", " ")}) in brackets</>
        ) : null}
        .
      </p>
      {!now ? (
        <p className="mt-6 text-sm text-muted-foreground">Loading the schedule…</p>
      ) : !items.length ? (
        <p className="panel mt-6 p-6 text-sm text-muted-foreground">
          No streams planned for the next seven days yet.
        </p>
      ) : (
        <ul className="mt-6 grid grid-cols-1 gap-2">
          {items.map((item) => {
            const live = item.start <= now && item.end > now;
            return (
              <li
                key={`${item.entry.streamer.id}:${item.key}`}
                className="flex flex-wrap items-center gap-3 rounded-md border bg-card/40 px-4 py-3"
              >
                <Avatar author={item.entry.streamer} className="size-9" />
                <div className="min-w-0 flex-1">
                  <Link
                    to="/members/$username"
                    params={{ username: item.entry.streamer.username }}
                    className="block truncate text-sm font-semibold hover:text-primary"
                  >
                    {item.entry.streamer.display_name}
                  </Link>
                  <TimeRange
                    start={item.start}
                    end={item.end}
                    streamerZone={item.entry.schedule.timezone!}
                    viewerZone={viewerZone}
                    withDate
                    className="block text-xs"
                  />
                  {item.title && (
                    <span className="block truncate text-xs text-muted-foreground">
                      {item.title}
                    </span>
                  )}
                </div>
                {live && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-destructive/15 px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-wider text-destructive">
                    <Radio className="size-3" />
                    {item.entry.streamer.is_live ? "Live" : "Planned now"}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

type DraftSlot = {
  key: string;
  id?: string;
  weekday: number;
  starts: string;
  ends: string;
  title: string;
};
const toDraft = (slot: StreamSlot): DraftSlot => ({
  key: slot.id,
  id: slot.id,
  weekday: slot.weekday,
  starts: slot.starts,
  ends: slot.ends,
  title: slot.title,
});

/** Streamer panel: time zone, weekly plan, one-off streams and skipping a date. */
export function ScheduleEditor() {
  const { profile, refresh } = useAuth();
  const queryClient = useQueryClient();
  const { data: schedule } = useQuery({
    ...streamScheduleQuery(profile?.id ?? ""),
    enabled: Boolean(profile),
  });
  const viewerZone = useViewerTimeZone();
  const now = useNow();
  const [busy, setBusy] = useState(false);
  const savedLook = profile ? scheduleLookOf(profile) : scheduleLookOf({});
  const [look, setLook] = useState<ScheduleLook>(savedLook);
  const savedLookKey = `${savedLook.accent}/${savedLook.tone}`;
  useEffect(() => {
    const [accent, tone] = savedLookKey.split("/");
    setLook(scheduleLookOf({ schedule_accent: accent, schedule_tone: tone }));
  }, [savedLookKey]);
  const [zoneChoice, setZoneChoice] = useState("");
  const [slots, setSlots] = useState<DraftSlot[]>([]);
  const [oneOff, setOneOff] = useState({ date: "", starts: "18:00", ends: "20:00", title: "" });
  const zones = useMemo(() => timeZoneList(), []);
  const savedZone = schedule?.timezone ?? null;

  // Start from the saved time zone; the device's zone only if none is saved yet.
  // Waits for the schedule, or the device's zone would win while it loads.
  useEffect(() => {
    if (schedule && viewerZone && !zoneChoice) setZoneChoice(savedZone ?? viewerZone);
  }, [schedule, viewerZone, savedZone, zoneChoice]);
  // Reset the weekly plan form only when the saved plan changes, so skipping a
  // date or adding a one-off stream keeps unsaved edits.
  const savedSlots = schedule ? JSON.stringify(schedule.slots) : null;
  useEffect(() => {
    if (savedSlots) setSlots((JSON.parse(savedSlots) as StreamSlot[]).map(toDraft));
  }, [savedSlots]);
  useEffect(() => {
    if (!savedZone || oneOff.date || !now) return;
    const today = zonedParts(now, savedZone);
    setOneOff((current) => ({
      ...current,
      date: `${today.year}-${String(today.month).padStart(2, "0")}-${String(today.day).padStart(2, "0")}`,
    }));
  }, [savedZone, now, oneOff.date]);

  if (!profile || !schedule)
    return <p className="text-sm text-muted-foreground">Loading your schedule…</p>;

  async function run(action: () => Promise<unknown>, success?: string) {
    setBusy(true);
    try {
      await action();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["stream-schedule"] }),
        queryClient.invalidateQueries({ queryKey: ["upcoming-streams"] }),
        queryClient.invalidateQueries({ queryKey: ["public-profile"] }),
      ]);
      if (success) toast.success(success);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  function addStream() {
    if (!savedZone) return;
    const [year, month, day] = oneOff.date.split("-").map(Number);
    const [sh, sm] = oneOff.starts.split(":").map(Number);
    const [eh, em] = oneOff.ends.split(":").map(Number);
    if (
      !year ||
      !month ||
      !day ||
      sh === undefined ||
      sm === undefined ||
      eh === undefined ||
      em === undefined
    ) {
      toast.error("Pick a date and times");
      return;
    }
    const overnight = eh * 60 + em <= sh * 60 + sm;
    const start = zonedToUtc(year, month, day, sh, sm, savedZone);
    const end = zonedToUtc(year, month, day + (overnight ? 1 : 0), eh, em, savedZone);
    void run(
      () =>
        addMyStream({
          data: { startsAt: start.toISOString(), endsAt: end.toISOString(), title: oneOff.title },
        }),
      "Stream added to your calendar",
    ).then(() => setOneOff((current) => ({ ...current, title: "" })));
  }

  const dirty =
    JSON.stringify(slots.map(({ key: _key, ...slot }) => slot)) !==
    JSON.stringify(schedule.slots.map(toDraft).map(({ key: _key, ...slot }) => slot));

  return (
    <div className="grid grid-cols-1 gap-8">
      <section className="panel p-6 sm:p-8">
        <div className="flex items-center gap-2">
          <Globe2 className="size-4 text-primary" />
          <p className="eyebrow">Your time zone</p>
        </div>
        <h2 className="display-title mt-3 text-2xl">Plan in your own time</h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
          Enter your streams in your local time. Viewers see your time with its UTC offset and, in
          brackets, the same stream in their own time zone. Daylight saving time is handled for you.
        </p>
        <form
          className="mt-6 flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            void run(async () => {
              await saveMyTimezone({ data: { timezone: zoneChoice } });
              await refresh();
            }, "Time zone saved");
          }}
        >
          <label className="form-label min-w-0 flex-1 sm:max-w-sm">
            Time zone
            <select
              className="form-field"
              value={zoneChoice}
              onChange={(event) => setZoneChoice(event.target.value)}
              required
            >
              {!zoneChoice && <option value="">Detecting…</option>}
              {(zones.includes(zoneChoice) || !zoneChoice ? zones : [zoneChoice, ...zones]).map(
                (zone) => (
                  <option key={zone} value={zone}>
                    {zone.replaceAll("_", " ")}
                    {now ? ` (${offsetLabel(offsetMinutes(now, zone))})` : ""}
                  </option>
                ),
              )}
            </select>
          </label>
          <Button disabled={busy || !zoneChoice || zoneChoice === savedZone}>
            <Save />
            {savedZone ? "Change time zone" : "Save time zone"}
          </Button>
        </form>
        {viewerZone && zoneChoice && viewerZone !== zoneChoice && (
          <p className="mt-3 text-xs text-muted-foreground">
            This device is set to {viewerZone.replaceAll("_", " ")}.{" "}
            <button
              type="button"
              className="font-semibold text-primary hover:underline"
              onClick={() => setZoneChoice(viewerZone)}
            >
              Use it
            </button>
          </p>
        )}
        {!savedZone && (
          <p className="mt-3 text-xs font-semibold text-primary">
            Save your time zone first. Then you can add streams.
          </p>
        )}
        {savedZone && slots.length > 0 && zoneChoice !== savedZone && (
          <p className="mt-3 text-xs text-muted-foreground">
            Changing the time zone keeps the same clock times (18:00 stays 18:00) in the new zone.
          </p>
        )}
      </section>

      <section
        className={cn("panel p-6 sm:p-8", !savedZone && "pointer-events-none opacity-50")}
        aria-disabled={!savedZone}
      >
        <div className="flex items-center gap-2">
          <CalendarClock className="size-4 text-primary" />
          <p className="eyebrow">Weekly plan</p>
        </div>
        <h2 className="display-title mt-3 text-2xl">Every week</h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
          Your regular streams. If a stream ends after midnight, just enter the end time (e.g. 22:00
          to 02:00).
        </p>
        <form
          className="mt-6 grid grid-cols-1 gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            void run(
              () =>
                saveMyWeeklyPlan({
                  data: {
                    slots: slots.map(({ id, weekday, starts, ends, title }) => ({
                      id,
                      weekday,
                      starts,
                      ends,
                      title,
                    })),
                  },
                }),
              "Weekly plan saved",
            );
          }}
        >
          {slots.map((slot, index) => {
            const update = (patch: Partial<DraftSlot>) =>
              setSlots((current) =>
                current.map((item, itemIndex) =>
                  itemIndex === index ? { ...item, ...patch } : item,
                ),
              );
            return (
              <div
                key={slot.key}
                className="grid grid-cols-1 gap-3 rounded-md border p-3 sm:grid-cols-[9rem_7rem_7rem_1fr_auto] sm:items-end"
              >
                <label className="form-label">
                  Day
                  <select
                    className="form-field"
                    value={slot.weekday}
                    onChange={(event) => update({ weekday: Number(event.target.value) })}
                  >
                    {weekdayNames.map((name, dayIndex) => (
                      <option key={name} value={dayIndex + 1}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="form-label">
                  From
                  <input
                    type="time"
                    className="form-field"
                    value={slot.starts}
                    onChange={(event) => update({ starts: event.target.value })}
                    required
                  />
                </label>
                <label className="form-label">
                  To
                  <input
                    type="time"
                    className="form-field"
                    value={slot.ends}
                    onChange={(event) => update({ ends: event.target.value })}
                    required
                  />
                </label>
                <label className="form-label">
                  What (optional)
                  <input
                    className="form-field"
                    maxLength={60}
                    value={slot.title}
                    onChange={(event) => update({ title: event.target.value })}
                    placeholder="e.g. FFXIV raids"
                  />
                </label>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="justify-self-end sm:mb-0.5"
                  aria-label={`Remove ${weekdayNames[slot.weekday - 1]} ${slot.starts}`}
                  onClick={() =>
                    setSlots((current) => current.filter((_, itemIndex) => itemIndex !== index))
                  }
                >
                  <Trash2 />
                </Button>
              </div>
            );
          })}
          {!slots.length && (
            <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
              No regular streams yet.
            </p>
          )}
          <div className="mt-2 flex flex-wrap gap-3">
            <Button
              type="button"
              variant="outline"
              disabled={slots.length >= 21}
              onClick={() =>
                setSlots((current) => [
                  ...current,
                  {
                    key: crypto.randomUUID(),
                    weekday: current.at(-1)?.weekday ?? 1,
                    starts: current.at(-1)?.starts ?? "18:00",
                    ends: current.at(-1)?.ends ?? "22:00",
                    title: "",
                  },
                ])
              }
            >
              <Plus />
              Add time slot
            </Button>
            <Button disabled={busy || !dirty}>
              <Save />
              Save weekly plan
            </Button>
          </div>
        </form>
      </section>

      <section
        className={cn("panel p-6 sm:p-8", !savedZone && "pointer-events-none opacity-50")}
        aria-disabled={!savedZone}
      >
        <div className="flex items-center gap-2">
          <CalendarPlus className="size-4 text-primary" />
          <p className="eyebrow">One-off stream</p>
        </div>
        <h2 className="display-title mt-3 text-2xl">Add a single stream</h2>
        <form
          className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-[10rem_7rem_7rem_1fr_auto] sm:items-end"
          onSubmit={(event) => {
            event.preventDefault();
            addStream();
          }}
        >
          <label className="form-label">
            Date
            <input
              type="date"
              className="form-field"
              value={oneOff.date}
              onChange={(event) => setOneOff({ ...oneOff, date: event.target.value })}
              required
            />
          </label>
          <label className="form-label">
            From
            <input
              type="time"
              className="form-field"
              value={oneOff.starts}
              onChange={(event) => setOneOff({ ...oneOff, starts: event.target.value })}
              required
            />
          </label>
          <label className="form-label">
            To
            <input
              type="time"
              className="form-field"
              value={oneOff.ends}
              onChange={(event) => setOneOff({ ...oneOff, ends: event.target.value })}
              required
            />
          </label>
          <label className="form-label">
            What (optional)
            <input
              className="form-field"
              maxLength={60}
              value={oneOff.title}
              onChange={(event) => setOneOff({ ...oneOff, title: event.target.value })}
              placeholder="e.g. Launch day marathon"
            />
          </label>
          <Button disabled={busy}>
            <Plus />
            Add
          </Button>
        </form>
      </section>

      <section className="panel p-6 sm:p-8">
        <div className="flex items-center gap-2">
          <Palette className="size-4 text-primary" />
          <p className="eyebrow">Your calendar</p>
        </div>
        <h2 className="display-title mt-3 text-2xl">What viewers see</h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
          This is your calendar as it appears on your{" "}
          <Link
            to="/members/$username"
            params={{ username: profile.username }}
            className="font-semibold text-primary hover:underline"
          >
            public profile
          </Link>
          . Its frame takes on the colours around it, a shade darker or lighter, so it fits your
          profile look. Can't make a regular stream? Skip just that date; the weekly plan stays.
        </p>
        <LookPicker look={look} onChange={setLook} />
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button
            type="button"
            disabled={busy || (look.accent === savedLook.accent && look.tone === savedLook.tone)}
            onClick={() =>
              void run(async () => {
                await saveMyScheduleLook({ data: look });
                await refresh();
              }, "Calendar look saved")
            }
          >
            <Save />
            Save look
          </Button>
        </div>
        <div className="mt-6">
          {!savedZone ? (
            <p className="text-sm text-muted-foreground">Save your time zone to start planning.</p>
          ) : (
            <ScheduleCalendar
              schedule={schedule}
              look={look}
              now={now}
              viewerZone={viewerZone}
              actions={(item) => (
                <div className="mt-1 flex flex-wrap gap-1">
                  {item.slotId && !item.skipped && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      disabled={busy}
                      onClick={() =>
                        void run(
                          () =>
                            skipMyStreamSlot({
                              data: {
                                slotId: item.slotId!,
                                startsAt: item.start.toISOString(),
                                endsAt: item.end.toISOString(),
                              },
                            }),
                          "Skipped for that date",
                        )
                      }
                    >
                      <X />
                      Skip
                    </Button>
                  )}
                  {item.skipped && item.eventId && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      disabled={busy}
                      onClick={() =>
                        void run(
                          () => deleteMyStreamEvent({ data: { id: item.eventId! } }),
                          "Back in the calendar",
                        )
                      }
                    >
                      <Undo2 />
                      Undo skip
                    </Button>
                  )}
                  {!item.slotId && item.eventId && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      disabled={busy}
                      onClick={() =>
                        void run(
                          () => deleteMyStreamEvent({ data: { id: item.eventId! } }),
                          "Stream removed",
                        )
                      }
                    >
                      <Trash2 />
                      Remove
                    </Button>
                  )}
                </div>
              )}
            />
          )}
        </div>
      </section>
    </div>
  );
}

const accentNames: Record<ScheduleAccent, string> = {
  auto: "Match my profile",
  gold: "Gold",
  crimson: "Crimson",
  ember: "Ember",
  emerald: "Emerald",
  crystal: "Crystal",
  sky: "Sky",
  violet: "Violet",
  rose: "Rose",
  silver: "Silver",
};

function LookPicker({
  look,
  onChange,
}: {
  look: ScheduleLook;
  onChange: (look: ScheduleLook) => void;
}) {
  return (
    <div className="mt-6 grid grid-cols-1 gap-4">
      <fieldset>
        <legend className="text-xs font-bold uppercase tracking-wider">Accent colour</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {(Object.keys(scheduleAccents) as ScheduleAccent[]).map((accent) => (
            <button
              key={accent}
              type="button"
              aria-pressed={look.accent === accent}
              title={accentNames[accent]}
              onClick={() => onChange({ ...look, accent })}
              className={cn(
                "flex min-h-9 cursor-pointer items-center gap-2 rounded-full border px-3 text-xs font-semibold transition-colors",
                look.accent === accent
                  ? "border-primary bg-primary/10 text-foreground"
                  : "text-muted-foreground hover:border-primary/60",
              )}
            >
              <span
                className="size-4 shrink-0 rounded-full border border-white/30"
                style={{
                  background:
                    accent === "auto"
                      ? "conic-gradient(var(--primary), var(--crystal, #5fd4e8), var(--primary))"
                      : scheduleAccents[accent],
                }}
              />
              {accentNames[accent]}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="text-xs font-bold uppercase tracking-wider">Frame</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {(
            [
              ["shade", "Darker than the background"],
              ["light", "Lighter than the background"],
            ] as const
          ).map(([tone, label]) => (
            <button
              key={tone}
              type="button"
              aria-pressed={look.tone === tone}
              onClick={() => onChange({ ...look, tone })}
              className={cn(
                "min-h-9 cursor-pointer rounded-full border px-3 text-xs font-semibold transition-colors",
                look.tone === tone
                  ? "border-primary bg-primary/10 text-foreground"
                  : "text-muted-foreground hover:border-primary/60",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
