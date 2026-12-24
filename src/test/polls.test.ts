import { describe, expect, it } from "vitest";
import {
  createPollInput,
  pollPercentages,
  pollStatus,
  pollToAnnounce,
  timeLeft,
  type Poll,
} from "@/lib/polls";

const now = Date.parse("2026-12-28T12:00:00Z");
const inHours = (hours: number) => new Date(now + hours * 3_600_000).toISOString();

describe("Poll results", () => {
  it("add up to 100% with one answer each", () => {
    expect(pollPercentages([1, 1, 1], 3, false)).toEqual([34, 33, 33]);
    expect(pollPercentages([2, 0, 1], 3, false)).toEqual([67, 0, 33]);
    expect(pollPercentages([5, 0], 5, false)).toEqual([100, 0]);
  });

  it("count people, not answers, when several can be chosen", () => {
    expect(pollPercentages([4, 3, 1], 4, true)).toEqual([100, 75, 25]);
  });

  it("are zero when nobody voted", () => {
    expect(pollPercentages([0, 0], 0, false)).toEqual([0, 0]);
  });
});

describe("Poll times", () => {
  it("decide whether a poll is planned, open or ended", () => {
    const poll = { starts_at: inHours(-1), ends_at: inHours(1) };
    expect(pollStatus(poll, now)).toBe("open");
    expect(pollStatus(poll, now + 3_600_000)).toBe("ended");
    expect(pollStatus(poll, now - 2 * 3_600_000)).toBe("planned");
  });

  it("are shown in the largest sensible unit", () => {
    expect(timeLeft(inHours(72), now)).toBe("3 days");
    expect(timeLeft(inHours(5), now)).toBe("5 hours");
    expect(timeLeft(inHours(0.5), now)).toBe("30 minutes");
    expect(timeLeft(inHours(-1), now)).toBe("1 minute");
  });
});

describe("The poll bar on the home page", () => {
  const poll = (id: string, over: Partial<Poll>) =>
    ({ id, status: "open", official: false, starts_at: inHours(-1), ...over }) as Poll;

  it("prefers the newest streamer poll and counts the rest", () => {
    const news = pollToAnnounce([
      poll("old", { starts_at: inHours(-5) }),
      poll("tavern", { official: true, starts_at: inHours(0) }),
      poll("new", { starts_at: inHours(-2) }),
      poll("ended", { status: "ended" }),
    ]);
    expect(news?.poll.id).toBe("new");
    expect(news?.more).toBe(2);
  });

  it("falls back to the Tavern's poll, and to nothing", () => {
    expect(pollToAnnounce([poll("tavern", { official: true })])?.poll.id).toBe("tavern");
    expect(pollToAnnounce([poll("ended", { status: "ended" })])).toBeNull();
  });
});

describe("The poll form", () => {
  const form = {
    question: "Which game next?",
    details: "",
    options: ["FFVIII", " Zelda ", ""],
    multiple: false,
    allowCustom: false,
    anonymous: false,
    startsAt: null,
    endsAt: new Date(Date.now() + 3_600_000).toISOString(),
  };

  it("drops empty answers and tidies the rest", () => {
    expect(createPollInput.parse(form).options).toEqual(["FFVIII", "Zelda"]);
  });

  it("needs two different answers and an end after the start", () => {
    expect(createPollInput.safeParse({ ...form, options: ["A", ""] }).success).toBe(false);
    expect(createPollInput.safeParse({ ...form, options: ["A", "a"] }).success).toBe(false);
    expect(createPollInput.safeParse({ ...form, startsAt: form.endsAt }).success).toBe(false);
  });
});
