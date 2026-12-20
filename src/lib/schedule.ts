// Stream calendar: time zone maths with the built-in Intl API (no extra
// libraries). A streamer's weekly plan is stored as wall-clock times in their
// IANA time zone, so daylight saving time is applied for the actual date.

export type StreamSlot = {
  id: string;
  weekday: number;
  starts: string;
  ends: string;
  title: string;
};
export type StreamEvent = {
  id: string;
  kind: "extra" | "skipped";
  slot_id: string | null;
  starts_at: string;
  ends_at: string;
  title: string;
};
export type StreamSchedule = {
  timezone: string | null;
  slots: StreamSlot[];
  events: StreamEvent[];
};

export type Occurrence = {
  key: string;
  start: Date;
  end: Date;
  title: string;
  /** The weekly slot this comes from, or null for a one-off stream. */
  slotId: string | null;
  /** The one-off stream, or the "skipped" entry that cancels this slot date. */
  eventId: string | null;
  skipped: boolean;
};

export const weekdayNames = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;
const isoWeekday: Record<string, number> = {
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
  Sun: 7,
};

const formatters = new Map<string, Intl.DateTimeFormat>();
function partsFormatter(timeZone: string) {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      weekday: "short",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    formatters.set(timeZone, formatter);
  }
  return formatter;
}

export function isTimeZone(value: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return value.length > 0 && value.length <= 64;
  } catch {
    return false;
  }
}

/** The browser's own time zone (call on the client). */
export function browserTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

export function timeZoneList(): string[] {
  const intl = Intl as unknown as { supportedValuesOf?: (key: string) => string[] };
  try {
    return intl.supportedValuesOf?.("timeZone") ?? [];
  } catch {
    return [];
  }
}

/** Calendar date, time and ISO weekday of an instant in a time zone. */
export function zonedParts(date: Date, timeZone: string) {
  const parts: Partial<Record<Intl.DateTimeFormatPartTypes, string>> = {};
  for (const part of partsFormatter(timeZone).formatToParts(date)) parts[part.type] = part.value;
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour) % 24,
    minute: Number(parts.minute),
    second: Number(parts.second),
    weekday: isoWeekday[parts.weekday ?? "Mon"] ?? 1,
  };
}

/** Minutes the time zone is ahead of UTC at this instant (UTC−4 → −240). */
export function offsetMinutes(date: Date, timeZone: string) {
  const time = Math.floor(date.getTime() / 1000) * 1000;
  const p = zonedParts(new Date(time), timeZone);
  return Math.round(
    (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - time) / 60_000,
  );
}

/** The instant when a wall clock in the time zone shows this date and time. */
export function zonedToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string,
) {
  const wall = Date.UTC(year, month - 1, day, hour, minute);
  const first = wall - offsetMinutes(new Date(wall), timeZone) * 60_000;
  // Near a daylight saving change the offset at the result can differ from the first guess.
  const second = wall - offsetMinutes(new Date(first), timeZone) * 60_000;
  return new Date(second);
}

/** "UTC", "UTC+1", "UTC−4", "UTC+5:30". */
export function offsetLabel(minutes: number) {
  if (minutes === 0) return "UTC";
  const abs = Math.abs(minutes);
  const hours = Math.floor(abs / 60);
  const rest = abs % 60;
  return `UTC${minutes > 0 ? "+" : "−"}${hours}${rest ? `:${String(rest).padStart(2, "0")}` : ""}`;
}

function parseTime(value: string) {
  const [hour = 0, minute = 0] = value.split(":").map(Number);
  return { hour, minute };
}

/** Stream dates from `from` for `days` days: weekly slots, skips and one-off streams, sorted by start. */
export function occurrences(schedule: StreamSchedule, from: Date, days: number): Occurrence[] {
  const timeZone = schedule.timezone;
  const until = from.getTime() + days * 86_400_000;
  const result: Occurrence[] = [];
  if (timeZone && schedule.slots.length) {
    const today = zonedParts(from, timeZone);
    // Start a day early so a stream that began yesterday and is still running is included.
    for (let offset = -1; offset <= days; offset++) {
      const date = new Date(Date.UTC(today.year, today.month - 1, today.day + offset));
      const weekday = date.getUTCDay() === 0 ? 7 : date.getUTCDay();
      for (const slot of schedule.slots) {
        if (slot.weekday !== weekday) continue;
        const starts = parseTime(slot.starts);
        const ends = parseTime(slot.ends);
        const overnight = ends.hour * 60 + ends.minute <= starts.hour * 60 + starts.minute;
        const start = zonedToUtc(
          date.getUTCFullYear(),
          date.getUTCMonth() + 1,
          date.getUTCDate(),
          starts.hour,
          starts.minute,
          timeZone,
        );
        const end = zonedToUtc(
          date.getUTCFullYear(),
          date.getUTCMonth() + 1,
          date.getUTCDate() + (overnight ? 1 : 0),
          ends.hour,
          ends.minute,
          timeZone,
        );
        if (end.getTime() <= from.getTime() || start.getTime() >= until) continue;
        const skip = schedule.events.find(
          (event) =>
            event.kind === "skipped" &&
            event.slot_id === slot.id &&
            Date.parse(event.starts_at) === start.getTime(),
        );
        result.push({
          key: `${slot.id}@${start.toISOString()}`,
          start,
          end,
          title: slot.title,
          slotId: slot.id,
          eventId: skip?.id ?? null,
          skipped: Boolean(skip),
        });
      }
    }
  }
  for (const event of schedule.events) {
    if (event.kind !== "extra") continue;
    const start = new Date(event.starts_at);
    const end = new Date(event.ends_at);
    if (end.getTime() <= from.getTime() || start.getTime() >= until) continue;
    result.push({
      key: event.id,
      start,
      end,
      title: event.title,
      slotId: null,
      eventId: event.id,
      skipped: false,
    });
  }
  return result.sort((a, b) => a.start.getTime() - b.start.getTime());
}

/** The next time a weekly slot happens (used to show it in another time zone with the right DST offset). */
export function nextSlotOccurrence(slot: StreamSlot, timeZone: string, from: Date) {
  return occurrences({ timezone: timeZone, slots: [slot], events: [] }, from, 8)[0] ?? null;
}

export function formatClock(date: Date, timeZone: string) {
  const p = zonedParts(date, timeZone);
  return `${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
}

export function formatDay(date: Date, timeZone: string, withDate = true) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    weekday: "short",
    ...(withDate ? { day: "numeric", month: "short" } : {}),
  }).format(date);
}

/**
 * How a stream reads for a viewer: the streamer's own time with their UTC offset,
 * plus the viewer's local time when it differs, e.g.
 * { main: "Mon 18:00–22:00 UTC−4", local: "Tue 00:00–04:00" }.
 */
export function describeTimes(
  start: Date,
  end: Date,
  streamerZone: string,
  viewerZone: string | null,
  withDate: boolean,
) {
  const main = `${formatDay(start, streamerZone, withDate)} ${formatClock(start, streamerZone)}–${formatClock(end, streamerZone)} ${offsetLabel(offsetMinutes(start, streamerZone))}`;
  if (!viewerZone || offsetMinutes(start, viewerZone) === offsetMinutes(start, streamerZone))
    return { main, local: null };
  const here = zonedParts(start, viewerZone);
  const there = zonedParts(start, streamerZone);
  const sameDay = here.year === there.year && here.month === there.month && here.day === there.day;
  const day = sameDay ? "" : `${formatDay(start, viewerZone, withDate)} `;
  return { main, local: `${day}${formatClock(start, viewerZone)}–${formatClock(end, viewerZone)}` };
}

/** Accent colours a streamer can pick for their calendar; "auto" follows the profile's own colours. */
export const scheduleAccents = {
  auto: "var(--schedule-accent, var(--primary))",
  gold: "#e8c36a",
  crimson: "#e5545e",
  ember: "#ff9a4d",
  emerald: "#5fd79a",
  crystal: "#5fd4e8",
  sky: "#7fb2ff",
  violet: "#b48cff",
  rose: "#f07a9a",
  silver: "#c3cad6",
} as const;
export type ScheduleAccent = keyof typeof scheduleAccents;
/** "shade" darkens whatever is behind the calendar, "light" lightens it, so it always matches its surroundings. */
export type ScheduleTone = "shade" | "light";
export type ScheduleLook = { accent: ScheduleAccent; tone: ScheduleTone };
export const defaultScheduleLook: ScheduleLook = { accent: "auto", tone: "shade" };

export function scheduleLookOf(profile: {
  schedule_accent?: string | null | undefined;
  schedule_tone?: string | null | undefined;
}): ScheduleLook {
  const accent = profile.schedule_accent ?? "auto";
  return {
    accent: accent in scheduleAccents ? (accent as ScheduleAccent) : "auto",
    tone: profile.schedule_tone === "light" ? "light" : "shade",
  };
}

/** Year, month and day of a calendar date, moved by a number of days. */
export function addDays(date: { year: number; month: number; day: number }, days: number) {
  const moved = new Date(Date.UTC(date.year, date.month - 1, date.day + days));
  return {
    year: moved.getUTCFullYear(),
    month: moved.getUTCMonth() + 1,
    day: moved.getUTCDate(),
  };
}

export type CalendarDay = {
  key: string;
  year: number;
  month: number;
  day: number;
  /** 1 = Monday … 7 = Sunday */
  weekday: number;
  today: boolean;
  items: Occurrence[];
};

/** The seven days (Monday first) of the week `week` weeks from now, in `timeZone`, with their streams. */
export function calendarWeek(
  schedule: StreamSchedule,
  now: Date,
  timeZone: string,
  week: number,
): CalendarDay[] {
  const today = zonedParts(now, timeZone);
  const monday = addDays(today, 7 * week - (today.weekday - 1));
  const from = zonedToUtc(monday.year, monday.month, monday.day, 0, 0, timeZone);
  const key = (date: { year: number; month: number; day: number }) =>
    `${date.year}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`;
  const days: CalendarDay[] = Array.from({ length: 7 }, (_, index) => {
    const date = addDays(monday, index);
    return {
      key: key(date),
      ...date,
      weekday: index + 1,
      today: key(date) === key(today),
      items: [],
    };
  });
  const byKey = new Map(days.map((day) => [day.key, day]));
  for (const item of occurrences(schedule, from, 7))
    byKey.get(key(zonedParts(item.start, timeZone)))?.items.push(item);
  return days;
}
