import { describe, expect, it } from "vitest";
import { detectPlatform, streamThumbnail } from "@/lib/streaming";

describe("Streaming platforms", () => {
  it("recognises platforms from channel links", () => {
    expect(detectPlatform("https://www.twitch.tv/crystalranger")).toBe("twitch");
    expect(detectPlatform("https://m.youtube.com/@crystal/live")).toBe("youtube");
    expect(detectPlatform("https://youtu.be/dQw4w9WgXcQ")).toBe("youtube");
    expect(detectPlatform("https://www.tiktok.com/@crystal/live")).toBe("tiktok");
    expect(detectPlatform("https://kick.com/crystal")).toBe("kick");
    expect(detectPlatform("https://example.com/twitch.tv")).toBe("other");
    expect(detectPlatform("not a url")).toBe("other");
  });

  it("builds preview thumbnails where platforms publish them", () => {
    expect(streamThumbnail("https://twitch.tv/CrystalRanger")).toBe(
      "https://static-cdn.jtvnw.net/previews-ttv/live_user_crystalranger-640x360.jpg",
    );
    expect(streamThumbnail("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe(
      "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault_live.jpg",
    );
    expect(streamThumbnail("https://www.youtube.com/live/dQw4w9WgXcQ")).toBe(
      "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault_live.jpg",
    );
    expect(streamThumbnail("https://www.tiktok.com/@crystal/live")).toBeNull();
  });
});
