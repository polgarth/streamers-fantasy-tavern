import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { eventSubSecret, twitchAuthorizeUrl, verifyEventSub } from "@/lib/twitch";
import { isVerifiedLink, twitchChannel } from "@/lib/streaming";

function signedHeaders(secret: string, body: string, timestamp: string, id = "msg-1") {
  const signature = createHmac("sha256", secret)
    .update(id + timestamp + body)
    .digest("hex");
  return new Headers({
    "twitch-eventsub-message-id": id,
    "twitch-eventsub-message-timestamp": timestamp,
    "twitch-eventsub-message-signature": `sha256=${signature}`,
  });
}

describe("Twitch EventSub signatures", () => {
  const secret = "s3cret-for-tests";
  const body = JSON.stringify({ event: { broadcaster_user_id: "123" } });
  const now = Date.parse("2026-12-11T12:00:00Z");

  it("accepts a correctly signed, recent message", async () => {
    const headers = signedHeaders(secret, body, "2026-12-11T11:59:00Z");
    expect(await verifyEventSub(headers, body, secret, now)).toBe(true);
  });

  it("rejects a changed body or a wrong secret", async () => {
    const headers = signedHeaders(secret, body, "2026-12-11T11:59:00Z");
    expect(await verifyEventSub(headers, body.replace("123", "999"), secret, now)).toBe(false);
    expect(await verifyEventSub(headers, body, "another-secret", now)).toBe(false);
  });

  it("rejects old messages (replays) and missing headers", async () => {
    const headers = signedHeaders(secret, body, "2026-12-11T11:40:00Z");
    expect(await verifyEventSub(headers, body, secret, now)).toBe(false);
    expect(await verifyEventSub(new Headers(), body, secret, now)).toBe(false);
  });

  it("derives a stable webhook secret within Twitch's length limits", async () => {
    const derived = await eventSubSecret("client-secret");
    expect(derived).toBe(await eventSubSecret("client-secret"));
    expect(derived).not.toBe(await eventSubSecret("other-secret"));
    expect(derived.length).toBeGreaterThanOrEqual(10);
    expect(derived.length).toBeLessThanOrEqual(100);
  });
});

describe("Twitch links", () => {
  it("reads the channel name from Twitch links only", () => {
    expect(twitchChannel("https://www.twitch.tv/CrystalRanger")).toBe("crystalranger");
    expect(twitchChannel("https://twitch.tv/crystalranger/videos")).toBe("crystalranger");
    expect(twitchChannel("https://www.youtube.com/@crystalranger")).toBeNull();
  });

  it("marks only the connected channel as verified", () => {
    const twitch = { login: "crystalranger" };
    expect(isVerifiedLink("https://www.twitch.tv/CrystalRanger", twitch)).toBe(true);
    expect(isVerifiedLink("https://www.twitch.tv/someoneelse", twitch)).toBe(false);
    expect(isVerifiedLink("https://www.twitch.tv/crystalranger", null)).toBe(false);
  });

  it("asks Twitch for no permissions", () => {
    const url = new URL(twitchAuthorizeUrl("client", "https://example.com/cb", "state123"));
    expect(url.searchParams.get("scope")).toBe("");
    expect(url.searchParams.get("state")).toBe("state123");
  });
});
