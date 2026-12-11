import { describe, expect, it } from "vitest";
import { fetchContentPreview, safeThumbnail, shareContentInput } from "@/lib/shared-content";

const reply = (body: unknown, ok = true) =>
  (async () => ({ ok, json: async () => body })) as unknown as typeof fetch;

describe("Sharing a clip or video", () => {
  it("accepts only full https links", () => {
    expect(shareContentInput.safeParse({ url: "https://youtu.be/abc" }).success).toBe(true);
    expect(shareContentInput.safeParse({ url: "http://youtu.be/abc" }).success).toBe(false);
    expect(shareContentInput.safeParse({ url: "javascript:alert(1)" }).success).toBe(false);
  });

  it("keeps preview images only from the platforms' own servers", () => {
    expect(safeThumbnail("https://i.ytimg.com/vi/x/hqdefault.jpg")).toBe(
      "https://i.ytimg.com/vi/x/hqdefault.jpg",
    );
    expect(safeThumbnail("https://p16-sign-va.tiktokcdn.com/obj/x.jpeg")).not.toBeNull();
    expect(safeThumbnail("https://evil.example/ytimg.com/x.jpg")).toBeNull();
    expect(safeThumbnail("https://ytimg.com.evil.example/x.jpg")).toBeNull();
    expect(safeThumbnail(42)).toBeNull();
  });

  it("reads the title and preview image from YouTube", async () => {
    const preview = await fetchContentPreview(
      "https://www.youtube.com/watch?v=abc",
      reply({ title: " Boss guide ", thumbnail_url: "https://i.ytimg.com/vi/abc/hqdefault.jpg" }),
    );
    expect(preview).toEqual({
      platform: "youtube",
      title: "Boss guide",
      thumbnail: "https://i.ytimg.com/vi/abc/hqdefault.jpg",
    });
  });

  it("doesn't ask platforms without a public preview, and survives errors", async () => {
    const never = (async () => {
      throw new Error("should not be called");
    }) as unknown as typeof fetch;
    expect(await fetchContentPreview("https://kick.com/x", never)).toEqual({
      platform: "kick",
      title: null,
      thumbnail: null,
    });
    expect(
      await fetchContentPreview("https://www.tiktok.com/@x/video/1", reply({}, false)),
    ).toEqual({ platform: "tiktok", title: null, thumbnail: null });
  });
});
