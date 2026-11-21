import { describe, expect, it } from "vitest";
import { can, highestRole } from "@/lib/permissions";

describe("The Crystal Tavern role permissions", () => {
  it("lets a user participate but not publish blog posts", () => {
    expect(can("user", "participate")).toBe(true);
    expect(can("user", "publish")).toBe(false);
  });

  it("lets a streamer publish and mark their stream live", () => {
    expect(can("streamer", "publish")).toBe(true);
    expect(can("streamer", "stream_live")).toBe(true);
  });

  it("lets a moderator moderate but not assign roles", () => {
    expect(can("moderator", "moderate")).toBe(true);
    expect(can("moderator", "manage_roles")).toBe(false);
  });

  it("lets an administrator assign roles and manage categories", () => {
    expect(can("admin", "manage_roles")).toBe(true);
    expect(can("admin", "manage_categories")).toBe(true);
  });

  it("uses the highest assigned role for navigation", () => {
    expect(highestRole(["user", "streamer"])).toBe("streamer");
    expect(highestRole(["streamer", "admin"])).toBe("admin");
  });
});
