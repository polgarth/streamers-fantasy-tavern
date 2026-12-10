import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarClock,
  CalendarPlus,
  Globe2,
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
import {
  addMyStream,
  deleteMyStreamEvent,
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
  nextSlotOccurrence,
  occurrences,
  offsetLabel,
  offsetMinutes,
  timeZoneList,
  weekdayNames,
  zonedParts,
  zonedToUtc,
  type Occurrence,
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

/** Public profile: the weekly plan and the next two weeks. Renders nothing when the streamer has no plan. */
export function ScheduleView({ schedule }: { schedule: StreamSchedule }) {
  const viewerZone = useViewerTimeZone();
  const now = useNow();
  const upcoming = useMemo(() => (now ? occurrences(schedule, now, 14) : []), [schedule, now]);
  const zone = schedule.timezone;
  if (!zone || !hasPlan(schedule)) return null;
  const reference = now ?? new Date();

  return (
    <section className="panel p-6 sm:p-8">
      <div className="flex items-center gap-2">
        <CalendarClock className="size-4 text-primary" />
        <p className="eyebrow">Stream schedule</p>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">{zoneNote(zone, viewerZone, reference)}</p>
      <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-2">
        {schedule.slots.length > 0 && (
          <div>
            <h2 className="font-display text-lg">Every week</h2>
            <ul className="mt-3 grid grid-cols-1 gap-2">
              {schedule.slots.map((slot) => {
                const next = nextSlotOccurrence(slot, zone, reference);
                return (
                  next && (
                    <li key={slot.id} className="rounded-md border px-4 py-3 text-sm">
                      <TimeRange
                        start={next.start}
                        end={next.end}
                        streamerZone={zone}
                        viewerZone={viewerZone}
                        withDate={false}
                      />
                      {slot.title && (
                        <span className="mt-0.5 block text-xs text-muted-foreground">
                          {slot.title}
                        </span>
                      )}
                    </li>
                  )
                );
              })}
            </ul>
          </div>
        )}
        <div>
          <h2 className="font-display text-lg">Next two weeks</h2>
          {!now ? (
            <p className="mt-3 text-sm text-muted-foreground">Loading dates…</p>
          ) : !upcoming.length ? (
            <p className="mt-3 text-sm text-muted-foreground">
              No streams planned in the next two weeks.
            </p>
          ) : (
            <ul className="mt-3 grid grid-cols-1 gap-2">
              {upcoming.map((item) => (
                <OccurrenceRow
                  key={item.key}
                  item={item}
                  zone={zone}
                  viewerZone={viewerZone}
                  now={now}
                />
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

function OccurrenceRow({
  item,
  zone,
  viewerZone,
  now,
  children,
}: {
  item: Occurrence;
  zone: string;
  viewerZone: string | null;
  now: Date;
  children?: React.ReactNode;
}) {
  const live = !item.skipped && item.start <= now && item.end > now;
  return (
    <li
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border px-4 py-3 text-sm",
        item.skipped && "opacity-60",
      )}
    >
      <span className="min-w-0 flex-1">
        <TimeRange
          start={item.start}
          end={item.end}
          streamerZone={zone}
          viewerZone={viewerZone}
          withDate
          className={cn(item.skipped && "line-through")}
        />
        <span className="mt-0.5 block text-xs text-muted-foreground">
          {item.skipped
            ? "Skipped this time"
            : [item.slotId ? null : "One-off stream", item.title].filter(Boolean).join(" · ")}
          {live && <span className="ml-1 font-bold uppercase text-destructive">· On now</span>}
        </span>
      </span>
      {children}
    </li>
  );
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

  const upcoming = now && savedZone ? occurrences(schedule, now, 14) : [];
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
          <CalendarClock className="size-4 text-primary" />
          <p className="eyebrow">Next two weeks</p>
        </div>
        <h2 className="display-title mt-3 text-2xl">What viewers see</h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
          Can't make a regular stream? Skip just that date; the weekly plan stays as it is. Your
          calendar is also on your{" "}
          <Link
            to="/members/$username"
            params={{ username: profile.username }}
            className="font-semibold text-primary hover:underline"
          >
            public profile
          </Link>{" "}
          and in Upcoming streams on the Live page.
        </p>
        {!savedZone ? (
          <p className="mt-6 text-sm text-muted-foreground">
            Save your time zone to start planning.
          </p>
        ) : !now ? (
          <p className="mt-6 text-sm text-muted-foreground">Loading dates…</p>
        ) : !upcoming.length ? (
          <p className="mt-6 rounded-md border border-dashed p-4 text-sm text-muted-foreground">
            Nothing planned in the next two weeks.
          </p>
        ) : (
          <ul className="mt-6 grid grid-cols-1 gap-2">
            {upcoming.map((item) => (
              <OccurrenceRow
                key={item.key}
                item={item}
                zone={savedZone}
                viewerZone={viewerZone}
                now={now}
              >
                {item.slotId && !item.skipped && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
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
              </OccurrenceRow>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
