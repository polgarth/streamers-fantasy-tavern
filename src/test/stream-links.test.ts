import { describe, expect, it } from "vitest";
import { streamLinksInput } from "@/lib/validation";

describe("channel links", () => {
  it("lower-cases the scheme, as the database requires", () => {
    expect(streamLinksInput.parse({ urls: ["HTTPS://twitch.tv/Foo"] }).urls).toEqual([
      "https://twitch.tv/Foo",
    ]);
  });
  it("refuses the same channel twice", () => {
    expect(
      streamLinksInput.safeParse({ urls: ["https://twitch.tv/a", "HTTPS://twitch.tv/a"] }).success,
    ).toBe(false);
  });
});
