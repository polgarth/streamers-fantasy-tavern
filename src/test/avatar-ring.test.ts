import { describe, expect, it } from "vitest";
import { avatarRing } from "@/lib/avatar-ring";

describe("Avatar rings by role", () => {
  it("gives every role its own colour", () => {
    expect(avatarRing({ role: "admin" })?.className).toBe("avatar-ring avatar-ring-admin");
    expect(avatarRing({ role: "moderator" })?.className).toBe("avatar-ring avatar-ring-moderator");
    expect(avatarRing({ role: "streamer" })?.className).toBe("avatar-ring avatar-ring-streamer");
    expect(avatarRing({ role: "creator" })?.className).toBe("avatar-ring avatar-ring-creator");
    expect(avatarRing({ role: "user" })?.className).toBe("avatar-ring avatar-ring-user");
  });

  it("makes a content creator pulse while they are live", () => {
    expect(avatarRing({ role: "creator", is_live: true })?.className).toBe(
      "avatar-ring avatar-ring-creator avatar-ring-live",
    );
  });

  it("makes a streamer pulse while they are live", () => {
    expect(avatarRing({ role: "streamer", is_live: true })).toEqual({
      className: "avatar-ring avatar-ring-streamer avatar-ring-live",
      label: "Streamer, streaming live",
    });
  });

  it("keeps the default border for editorial content", () => {
    expect(avatarRing(null)).toBeNull();
    expect(avatarRing({})).toBeNull();
  });
});
