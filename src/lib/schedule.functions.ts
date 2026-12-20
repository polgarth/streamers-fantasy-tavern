import { createServerFn } from "@tanstack/react-start";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { type Censor } from "@/lib/censor";
import type { AppRole } from "@/lib/permissions";
import {
  isTimeZone,
  scheduleAccents,
  type ScheduleAccent,
  type StreamEvent,
  type StreamSchedule,
  type StreamSlot,
} from "@/lib/schedule";
import { client, fail, loadCensor } from "@/lib/community-db";

// Stream calendar ------------------------------------------------------------
// Weekly plan in the streamer's time zone, plus one-off streams and skipped
// dates. Public to read; RLS and triggers in 0011_stream_schedule.sql decide
// who may write and enforce the limits.
const slotFields = "id,weekday,starts,ends,title";

const eventFields = "id,kind,slot_id,starts_at,ends_at,title";

type ScheduleStreamer = {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  role: AppRole;
  is_live: boolean;
  timezone: string | null;
};

export type UpcomingStreamer = { streamer: ScheduleStreamer; schedule: StreamSchedule };

const cleanSchedule =
  (censor: Censor) =>
  (timezone: string | null, slots: StreamSlot[], events: StreamEvent[]): StreamSchedule => ({
    timezone,
    slots: slots
      .map((slot) => ({
        id: slot.id,
        weekday: slot.weekday,
        starts: slot.starts.slice(0, 5),
        ends: slot.ends.slice(0, 5),
        title: censor(slot.title),
      }))
      .sort((a, b) => a.weekday - b.weekday || a.starts.localeCompare(b.starts)),
    events: events.map((event) => ({
      id: event.id,
      kind: event.kind,
      slot_id: event.slot_id,
      starts_at: event.starts_at,
      ends_at: event.ends_at,
      title: censor(event.title),
    })),
  });

export async function loadSchedule(
  db: ReturnType<typeof client>,
  profileId: string,
  timezone: string | null,
  censor: Censor,
): Promise<StreamSchedule> {
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const [slots, events] = await Promise.all([
    db.from("stream_slots").select(slotFields).eq("profile_id", profileId),
    db
      .from("stream_events")
      .select(eventFields)
      .eq("profile_id", profileId)
      .gt("ends_at", since)
      .order("starts_at")
      .limit(200),
  ]);
  fail(slots.error);
  fail(events.error);
  return cleanSchedule(censor)(
    timezone,
    (slots.data ?? []) as StreamSlot[],
    (events.data ?? []) as StreamEvent[],
  );
}

export const getStreamSchedule = createServerFn({ method: "GET" })
  .inputValidator(z.object({ profileId: z.string().uuid() }))
  .handler(async ({ data }) => {
    const db = client();
    const [{ data: profile, error }, censor] = await Promise.all([
      db.from("profiles").select("timezone").eq("id", data.profileId).maybeSingle(),
      loadCensor(db),
    ]);
    fail(error);
    return loadSchedule(db, data.profileId, profile?.timezone ?? null, censor);
  });

/** Everyone's calendar for the coming week, for "Upcoming streams" on /live. */
export const getUpcomingStreams = createServerFn({ method: "GET" }).handler(
  async (): Promise<UpcomingStreamer[]> => {
    const db = client();
    const since = new Date(Date.now() - 86_400_000).toISOString();
    const until = new Date(Date.now() + 8 * 86_400_000).toISOString();
    const [slots, events, censor] = await Promise.all([
      db.from("stream_slots").select(`${slotFields},profile_id`).limit(2000),
      db
        .from("stream_events")
        .select(`${eventFields},profile_id`)
        .gt("ends_at", since)
        .lt("starts_at", until)
        .order("starts_at")
        .limit(2000),
      loadCensor(db),
    ]);
    fail(slots.error);
    fail(events.error);
    const slotRows = (slots.data ?? []) as (StreamSlot & { profile_id: string })[];
    const eventRows = (events.data ?? []) as (StreamEvent & { profile_id: string })[];
    const ids = [...new Set([...slotRows, ...eventRows].map((row) => row.profile_id))];
    if (!ids.length) return [];
    const { data: profiles, error } = await db
      .from("profiles")
      .select("id,username,display_name,avatar_url,role,is_live,timezone")
      .in("id", ids)
      .in("role", ["streamer", "creator", "admin"]);
    fail(error);
    const clean = cleanSchedule(censor);
    return ((profiles ?? []) as ScheduleStreamer[])
      .filter((profile) => profile.timezone)
      .map((profile) => ({
        streamer: { ...profile, display_name: censor(profile.display_name) },
        schedule: clean(
          profile.timezone,
          slotRows.filter((row) => row.profile_id === profile.id),
          eventRows.filter((row) => row.profile_id === profile.id),
        ),
      }));
  },
);

const timeOfDay = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a time like 18:00");

const scheduleTitle = z.string().trim().max(60, "Keep the title under 60 characters").default("");

const instant = z.string().datetime({ offset: true });

export const saveMyTimezone = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({ timezone: z.string().min(1).max(64).refine(isTimeZone, "Unknown time zone") }),
  )
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase
      .from("profiles")
      .update({ timezone: data.timezone })
      .eq("id", context.userId);
    fail(error);
    return { timezone: data.timezone };
  });

export const saveMyWeeklyPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      slots: z
        .array(
          z.object({
            id: z.string().uuid().optional(),
            weekday: z.number().int().min(1).max(7),
            starts: timeOfDay,
            ends: timeOfDay,
            title: scheduleTitle,
          }),
        )
        .max(21, "A weekly plan can have at most 21 time slots")
        .refine(
          (slots) => slots.every((slot) => slot.starts !== slot.ends),
          "A stream can't start and end at the same time",
        ),
    }),
  )
  .handler(async ({ context, data }) => {
    const db = context.supabase;
    const { data: existing, error } = await db
      .from("stream_slots")
      .select("id")
      .eq("profile_id", context.userId);
    fail(error);
    const known = new Set((existing ?? []).map((row) => row.id));
    const kept = data.slots.filter((slot) => slot.id && known.has(slot.id));
    const removed = [...known].filter((id) => !kept.some((slot) => slot.id === id));
    if (removed.length)
      fail(
        (await db.from("stream_slots").delete().eq("profile_id", context.userId).in("id", removed))
          .error,
      );
    for (const slot of kept)
      fail(
        (
          await db
            .from("stream_slots")
            .update({
              weekday: slot.weekday,
              starts: slot.starts,
              ends: slot.ends,
              title: slot.title,
            })
            .eq("id", slot.id!)
            .eq("profile_id", context.userId)
        ).error,
      );
    const added = data.slots.filter((slot) => !slot.id || !known.has(slot.id));
    if (added.length)
      fail(
        (
          await db.from("stream_slots").insert(
            added.map((slot) => ({
              profile_id: context.userId,
              weekday: slot.weekday,
              starts: slot.starts,
              ends: slot.ends,
              title: slot.title,
            })),
          )
        ).error,
      );
    return { saved: data.slots.length };
  });

export const addMyStream = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z
      .object({ startsAt: instant, endsAt: instant, title: scheduleTitle })
      .refine(
        (value) => Date.parse(value.endsAt) > Date.parse(value.startsAt),
        "The stream must end after it starts",
      ),
  )
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase.from("stream_events").insert({
      profile_id: context.userId,
      kind: "extra",
      starts_at: data.startsAt,
      ends_at: data.endsAt,
      title: data.title,
    });
    fail(error);
    return { added: true };
  });

export const skipMyStreamSlot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ slotId: z.string().uuid(), startsAt: instant, endsAt: instant }))
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase.from("stream_events").insert({
      profile_id: context.userId,
      kind: "skipped",
      slot_id: data.slotId,
      starts_at: data.startsAt,
      ends_at: data.endsAt,
    });
    // Already skipped (for example a double click): that's fine.
    if (error?.code === "23505") return { skipped: true };
    fail(error);
    return { skipped: true };
  });

export const deleteMyStreamEvent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase
      .from("stream_events")
      .delete()
      .eq("id", data.id)
      .eq("profile_id", context.userId);
    fail(error);
    return { deleted: true };
  });

export const upcomingStreamsQuery = () =>
  queryOptions({ queryKey: ["upcoming-streams"], queryFn: () => getUpcomingStreams() });

export const streamScheduleQuery = (profileId: string) =>
  queryOptions({
    queryKey: ["stream-schedule", profileId],
    queryFn: () => getStreamSchedule({ data: { profileId } }),
  });

export const saveMyScheduleLook = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      accent: z.enum(Object.keys(scheduleAccents) as [ScheduleAccent, ...ScheduleAccent[]]),
      tone: z.enum(["shade", "light"]),
    }),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("profiles")
      .update({ schedule_accent: data.accent, schedule_tone: data.tone })
      .eq("id", context.userId);
    fail(error);
    return { ok: true };
  });
