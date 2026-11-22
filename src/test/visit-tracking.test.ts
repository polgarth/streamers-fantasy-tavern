import { describe, expect, it } from "vitest";
import { classifyVisit, detectBot, statsDay, visitorHash } from "@/lib/visit-tracking";

const chrome = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const googlebot = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";

function get(path: string, headers: Record<string, string> = {}) {
  return new Request(`https://crystal-tavern.example${path}`, { headers: { "user-agent": chrome, "sec-fetch-dest": "document", ...headers } });
}

describe("Bot detection", () => {
  it("names well-known crawlers", () => {
    expect(detectBot(googlebot)).toBe("Googlebot");
    expect(detectBot("Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)")).toBe("OpenAI");
    expect(detectBot("Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)")).toBe("Bingbot");
  });

  it("groups other automated clients and treats a missing user agent as a bot", () => {
    expect(detectBot("python-requests/2.32.3")).toBe("Other bots");
    expect(detectBot("curl/8.7.1")).toBe("Other bots");
    expect(detectBot("")).toBe("Unknown bot");
  });

  it("leaves real browsers alone", () => {
    expect(detectBot(chrome)).toBeNull();
    expect(detectBot("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1")).toBeNull();
  });
});

describe("What counts as a visit", () => {
  it("counts a person loading a page", () => {
    expect(classifyVisit(get("/blog"), 200, "text/html; charset=utf-8")).toEqual({ bot: null });
  });

  it("ignores assets, server functions, errors, prefetches and non-GET requests", () => {
    expect(classifyVisit(get("/assets/index-abc.js"), 200, "text/javascript")).toBeNull();
    expect(classifyVisit(get("/_serverFn/abc"), 200, "application/json")).toBeNull();
    expect(classifyVisit(get("/missing"), 404, "text/html")).toBeNull();
    expect(classifyVisit(get("/blog", { "sec-purpose": "prefetch" }), 200, "text/html")).toBeNull();
    expect(classifyVisit(get("/blog", { "sec-fetch-dest": "iframe" }), 200, "text/html")).toBeNull();
    expect(classifyVisit(new Request("https://crystal-tavern.example/blog", { method: "POST", headers: { "user-agent": chrome } }), 200, "text/html")).toBeNull();
  });

  it("counts crawlers on pages and on robots.txt and the sitemap", () => {
    expect(classifyVisit(get("/forum", { "user-agent": googlebot }), 200, "text/html")).toEqual({ bot: "Googlebot" });
    expect(classifyVisit(get("/sitemap.xml", { "user-agent": googlebot }), 200, "application/xml")).toEqual({ bot: "Googlebot" });
    expect(classifyVisit(get("/robots.txt", { "user-agent": googlebot }), 200, "text/plain")).toEqual({ bot: "Googlebot" });
  });
});

describe("Anonymous visitor ids", () => {
  it("are stable within a day and change the next day", async () => {
    const today = await visitorHash("key", "2026-11-22", "203.0.113.7", chrome);
    expect(today).toMatch(/^[0-9a-f]{64}$/);
    expect(await visitorHash("key", "2026-11-22", "203.0.113.7", chrome)).toBe(today);
    expect(await visitorHash("key", "2026-11-23", "203.0.113.7", chrome)).not.toBe(today);
  });

  it("use the Polish calendar day", () => {
    expect(statsDay(new Date("2026-11-22T23:30:00Z"))).toBe("2026-11-23");
  });
});
