import { describe, expect, it } from "vitest";
import {
  describeTimes,
  nextSlotOccurrence,
  occurrences,
  offsetLabel,
  offsetMinutes,
  zonedToUtc,
  type StreamSchedule,
} from "@/lib/schedule";

const ny = "America/New_York";
const warsaw = "Europe/Warsaw";

describe("time zones", () => {
  it("knows offsets including daylight saving time", () => {
    expect(offsetMinutes(new Date("2026-07-01T12:00:00Z"), ny)).toBe(-240);
    expect(offsetMinutes(new Date("2026-12-01T12:00:00Z"), ny)).toBe(-300);
    expect(offsetMinutes(new Date("2026-12-01T12:00:00Z"), warsaw)).toBe(60);
    expect(offsetMinutes(new Date("2026-12-01T12:00:00Z"), "Asia/Kolkata")).toBe(330);
  });

  it("labels offsets", () => {
    expect(offsetLabel(0)).toBe("UTC");
    expect(offsetLabel(60)).toBe("UTC+1");
    expect(offsetLabel(-240)).toBe("UTC−4");
    expect(offsetLabel(330)).toBe("UTC+5:30");
  });

  it("turns a wall-clock time into an instant", () => {
    expect(zonedToUtc(2026, 7, 6, 18, 0, ny).toISOString()).toBe("2026-07-06T22:00:00.000Z");
    expect(zonedToUtc(2026, 12, 7, 18, 0, ny).toISOString()).toBe("2026-12-07T23:00:00.000Z");
    // The day clocks change in New York (8 March 2026, 02:00 → 03:00).
    expect(zonedToUtc(2026, 3, 8, 18, 0, ny).toISOString()).toBe("2026-03-08T22:00:00.000Z");
  });
});

describe("occurrences", () => {
  const schedule: StreamSchedule = {
    timezone: ny,
    slots: [
      { id: "mon", weekday: 1, starts: "18:00", ends: "22:00", title: "Raid night" },
      { id: "fri", weekday: 5, starts: "22:00", ends: "02:00", title: "Late" },
    ],
    events: [
      {
        id: "skip",
        kind: "skipped",
        slot_id: "mon",
        starts_at: "2026-07-13T22:00:00Z",
        ends_at: "2026-07-14T02:00:00Z",
        title: "",
      },
      {
        id: "one",
        kind: "extra",
        slot_id: null,
        starts_at: "2026-07-08T16:00:00Z",
        ends_at: "2026-07-08T18:00:00Z",
        title: "Special",
      },
    ],
  };

  it("lists weekly slots, skips and one-off streams in order", () => {
    const list = occurrences(schedule, new Date("2026-07-06T12:00:00Z"), 14);
    expect(
      list.map((item) => [item.key.split("@")[0], item.start.toISOString(), item.skipped]),
    ).toEqual([
      ["mon", "2026-07-06T22:00:00.000Z", false],
      ["one", "2026-07-08T16:00:00.000Z", false],
      ["fri", "2026-07-11T02:00:00.000Z", false],
      ["mon", "2026-07-13T22:00:00.000Z", true],
      ["fri", "2026-07-18T02:00:00.000Z", false],
    ]);
  });

  it("ends overnight streams the next day", () => {
    const friday = occurrences(schedule, new Date("2026-07-06T12:00:00Z"), 14).find(
      (item) => item.slotId === "fri",
    )!;
    expect(friday.end.toISOString()).toBe("2026-07-11T06:00:00.000Z");
  });

  it("keeps a stream that is still running", () => {
    const list = occurrences(schedule, new Date("2026-07-07T00:00:00Z"), 1);
    expect(list[0]?.slotId).toBe("mon");
  });

  it("returns nothing without a time zone", () => {
    expect(occurrences({ ...schedule, timezone: null, events: [] }, new Date(), 7)).toEqual([]);
  });
});

describe("describeTimes", () => {
  it("shows the streamer's time and the viewer's own time", () => {
    const slot = nextSlotOccurrence(
      { id: "mon", weekday: 1, starts: "18:00", ends: "22:00", title: "" },
      ny,
      new Date("2026-07-01T00:00:00Z"),
    )!;
    expect(describeTimes(slot.start, slot.end, ny, warsaw, false)).toEqual({
      main: "Mon 18:00–22:00 UTC−4",
      local: "Tue 00:00–04:00",
    });
  });

  it("leaves out the day when it is the same and the local time when zones match", () => {
    const start = new Date("2026-07-06T14:00:00Z");
    const end = new Date("2026-07-06T16:00:00Z");
    expect(describeTimes(start, end, ny, warsaw, false)).toEqual({
      main: "Mon 10:00–12:00 UTC−4",
      local: "16:00–18:00",
    });
    expect(describeTimes(start, end, ny, "America/Toronto", false).local).toBeNull();
    expect(describeTimes(start, end, ny, null, false).local).toBeNull();
  });
});
