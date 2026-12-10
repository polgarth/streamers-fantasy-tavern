import { describe, expect, it } from "vitest";
import { maxStreamLinks, postInput, streamLinksInput } from "@/lib/validation";

describe("Stream channel validation", () => {
  it("accepts several channels from different platforms", () => {
    const result = streamLinksInput.safeParse({
      urls: ["https://twitch.tv/crystalranger", "https://www.tiktok.com/@crystalranger"],
    });

    expect(result.success).toBe(true);
  });

  it("rejects duplicates, non-web links and too many channels", () => {
    expect(
      streamLinksInput.safeParse({ urls: ["https://twitch.tv/a", "https://TWITCH.tv/a"] }).success,
    ).toBe(false);
    expect(streamLinksInput.safeParse({ urls: ["javascript:alert(1)"] }).success).toBe(false);
    const tooMany = Array.from(
      { length: maxStreamLinks + 1 },
      (_, index) => `https://twitch.tv/channel${index}`,
    );
    expect(streamLinksInput.safeParse({ urls: tooMany }).success).toBe(false);
  });
});

describe("Blog post scheduling", () => {
  const post = {
    title: "The Crystal Tower",
    excerpt: "A look back at the final raid.",
    content: "Thirty adventurers climbed the tower that night and only a few came back.",
    categoryId: "10000000-0000-4000-8000-000000000001",
    status: "published" as const,
  };

  it("accepts a publish time with a timezone", () => {
    expect(postInput.safeParse({ ...post, publishAt: "2026-12-24T18:00:00.000Z" }).success).toBe(
      true,
    );
  });

  it("rejects a publish time that is not a date", () => {
    expect(postInput.safeParse({ ...post, publishAt: "next friday" }).success).toBe(false);
  });
});
