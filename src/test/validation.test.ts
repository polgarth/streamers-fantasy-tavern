import { describe, expect, it } from "vitest";
import { profileSchema } from "@/lib/validation";

const profile = {
  username: "CrystalRanger",
  displayName: "Crystal Ranger",
  bio: "Final Fantasy and Zelda adventurer.",
  avatarUrl: "",
  streamUrl: "https://twitch.tv/crystalranger",
  isLive: false,
};

describe("Profile validation", () => {
  it("requires a stream URL before a streamer can go live", () => {
    const result = profileSchema.safeParse({ ...profile, streamUrl: "", isLive: true });

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe("Add your stream URL before going live");
  });

  it("allows Live status when a valid stream URL is present", () => {
    expect(profileSchema.safeParse({ ...profile, isLive: true }).success).toBe(true);
  });
});
