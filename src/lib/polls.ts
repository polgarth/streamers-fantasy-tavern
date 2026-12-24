// Polls: shared types and pure helpers. The rules live in the database
// (drizzle/migrations/0052_polls.sql); server functions in polls.functions.ts.
import { z } from "zod";

export const pollLimits = { options: 10, label: 100, question: 200, details: 500 };

export type PollOption = {
  id: string;
  label: string;
  /** Added by a member while voting. */
  custom: boolean;
  /** Only once the poll has ended. */
  votes: number | null;
};

export type Poll = {
  id: string;
  question: string;
  details: string | null;
  multiple: boolean;
  allow_custom: boolean;
  anonymous: boolean;
  /** Asked by the Tavern team rather than a streamer. */
  official: boolean;
  starts_at: string;
  ends_at: string;
  status: "planned" | "open" | "ended";
  voters: number;
  options: PollOption[];
  author: { id: string; username: string; display_name: string; avatar_url: string | null };
};

export type PollVoter = { option_id: string; username: string; display_name: string };

const singleLine = (value: string) => value.trim().replace(/\s+/g, " ");

export const createPollInput = z
  .object({
    question: z
      .string()
      .transform(singleLine)
      .pipe(
        z
          .string()
          .min(5, "Write a question of at least 5 characters")
          .max(pollLimits.question, `Keep the question under ${pollLimits.question} characters`),
      ),
    details: z.string().trim().max(pollLimits.details),
    options: z
      .array(z.string().transform(singleLine).pipe(z.string().max(pollLimits.label)))
      .max(pollLimits.options)
      .transform((options) => options.filter(Boolean))
      .refine((options) => options.length >= 2, "Add at least 2 answers")
      .refine(
        (options) => new Set(options.map((option) => option.toLowerCase())).size === options.length,
        "Each answer can be added once",
      ),
    multiple: z.boolean(),
    allowCustom: z.boolean(),
    anonymous: z.boolean(),
    /** null = right away. */
    startsAt: z.string().datetime().nullable(),
    endsAt: z.string().datetime(),
  })
  .refine(
    (poll) => Date.parse(poll.endsAt) > (poll.startsAt ? Date.parse(poll.startsAt) : Date.now()),
    "The poll has to end after it starts",
  );
export type CreatePollInput = z.input<typeof createPollInput>;

export const votePollInput = z.object({
  pollId: z.string().uuid(),
  optionIds: z.array(z.string().uuid()).max(60),
  custom: z.string().max(200),
});

export function pollStatus(
  poll: { starts_at: string; ends_at: string },
  now = Date.now(),
): Poll["status"] {
  if (Date.parse(poll.ends_at) <= now) return "ended";
  return Date.parse(poll.starts_at) > now ? "planned" : "open";
}

/**
 * Whole percentages of the people who voted. With one answer each they always
 * add up to 100 (largest remainder); with several answers each stands alone.
 */
export function pollPercentages(votes: number[], voters: number, multiple: boolean): number[] {
  if (!voters) return votes.map(() => 0);
  const exact = votes.map((count) => (count / voters) * 100);
  if (multiple) return exact.map(Math.round);
  const whole = exact.map(Math.floor);
  let missing = 100 - whole.reduce((sum, value) => sum + value, 0);
  const byRemainder = exact
    .map((value, index) => ({ index, rest: value - Math.floor(value) }))
    .filter((item) => item.rest > 0)
    .sort((a, b) => b.rest - a.rest || a.index - b.index);
  for (const { index } of byRemainder) {
    if (missing-- <= 0) break;
    whole[index]! += 1;
  }
  return whole;
}

/** "3 days", "5 hours", "12 minutes" until `end`. */
export function timeLeft(end: string, now: number) {
  const minutes = Math.max(0, Math.ceil((Date.parse(end) - now) / 60_000));
  const [value, unit] =
    minutes >= 2880
      ? [Math.floor(minutes / 1440), "day"]
      : minutes >= 120
        ? [Math.floor(minutes / 60), "hour"]
        : [Math.max(1, minutes), "minute"];
  return `${value} ${unit}${value === 1 ? "" : "s"}`;
}

/** The poll the bar on the home page is about: the newest from a streamer, else the Tavern's. */
export function pollToAnnounce(polls: Poll[]): { poll: Poll; more: number } | null {
  const open = polls
    .filter((poll) => poll.status === "open")
    .sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at));
  const poll = open.find((item) => !item.official) ?? open[0];
  return poll ? { poll, more: open.length - 1 } : null;
}
