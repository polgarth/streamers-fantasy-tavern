import { describe, expect, it } from "vitest";
import { summarizePresence } from "@/lib/presence";
import { can } from "@/lib/permissions";

describe("Online visitor counts", () => {
  it("counts each browser once, even with several tabs open", () => {
    const summary = summarizePresence({
      visitorA: [
        { member: true, path: "/blog" },
        { member: true, path: "/forum" },
      ],
      visitorB: [{ member: false, path: "/blog" }],
      visitorC: [{ member: false, path: "/" }],
    });

    expect(summary).toEqual({
      online: 3,
      members: 1,
      guests: 2,
      pages: [
        { path: "/blog", count: 2 },
        { path: "/", count: 1 },
        { path: "/forum", count: 1 },
      ],
    });
  });

  it("counts a browser as a member when any of its tabs is signed in", () => {
    expect(
      summarizePresence({
        visitorA: [
          { member: false, path: "/" },
          { member: true, path: "/" },
        ],
      }).members,
    ).toBe(1);
  });

  it("is empty when nobody is on the site", () => {
    expect(summarizePresence({})).toEqual({ online: 0, members: 0, guests: 0, pages: [] });
  });

  it("shows the counter to streamers, moderators and administrators only", () => {
    expect(can("user", "see_presence")).toBe(false);
    expect(can("streamer", "see_presence")).toBe(true);
    expect(can("moderator", "see_presence")).toBe(true);
    expect(can("admin", "see_presence")).toBe(true);
  });
});
