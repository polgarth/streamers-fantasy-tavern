// Server-side visit counting for the admin statistics (see drizzle/migrations/0005_site_stats.sql).
// Counts full page loads ("visits"), not client-side navigation inside the app.

const knownBots: [RegExp, string][] = [
  [/googlebot|google-inspectiontool|storebot-google|adsbot-google/i, "Googlebot"],
  [/bingbot|bingpreview|msnbot/i, "Bingbot"],
  [/duckduckbot|duckassistbot/i, "DuckDuckBot"],
  [/yandex/i, "YandexBot"],
  [/baiduspider/i, "Baiduspider"],
  [/applebot/i, "Applebot"],
  [/gptbot|chatgpt-user|oai-searchbot/i, "OpenAI"],
  [/claudebot|claude-user|claude-searchbot|anthropic-ai/i, "Anthropic"],
  [/perplexitybot|perplexity-user/i, "PerplexityBot"],
  [/ccbot/i, "Common Crawl"],
  [/ahrefsbot/i, "AhrefsBot"],
  [/semrushbot/i, "SemrushBot"],
  [/mj12bot/i, "MJ12bot"],
  [/dotbot/i, "DotBot"],
  [/petalbot/i, "PetalBot"],
  [/bytespider/i, "Bytespider"],
  [/facebookexternalhit|facebookcatalog|meta-externalagent/i, "Facebook"],
  [/twitterbot/i, "Twitter/X"],
  [/discordbot/i, "Discord"],
  [/slackbot/i, "Slack"],
  [/telegrambot/i, "Telegram"],
  [/whatsapp/i, "WhatsApp"],
  [/linkedinbot/i, "LinkedIn"],
  [/pinterest/i, "Pinterest"],
];

const genericBot = /bot\b|bot\/|crawl|spider|slurp|scrapy|python-requests|python-urllib|curl\/|wget\/|go-http-client|node-fetch|axios\/|headlesschrome|phantomjs|httpclient|java\/|libwww|okhttp|uptime|monitor|lighthouse|pingdom/i;

/** Name of the crawler behind a user agent, or null for a regular browser. */
export function detectBot(userAgent: string | null | undefined): string | null {
  const ua = (userAgent ?? "").trim();
  if (!ua) return "Unknown bot";
  for (const [pattern, name] of knownBots) if (pattern.test(ua)) return name;
  return genericBot.test(ua) ? "Other bots" : null;
}

const skippedPrefixes = ["/assets/", "/_serverFn", "/_server", "/@", "/node_modules/", "/src/", "/__"];
const crawlerFiles = new Set(["/robots.txt", "/sitemap.xml"]);

export type VisitKind = { bot: string | null } | null;

/**
 * Decides whether a finished request counts as a visit.
 * People: successful GET page loads of HTML documents (prefetches excluded).
 * Bots: any successful GET of a page, plus robots.txt and sitemap.xml.
 */
export function classifyVisit(request: Request, status: number, contentType: string | null): VisitKind {
  if (request.method !== "GET" || status >= 400) return null;
  const { pathname } = new URL(request.url);
  if (skippedPrefixes.some((prefix) => pathname.startsWith(prefix))) return null;
  const bot = detectBot(request.headers.get("user-agent"));
  const isPage = (contentType ?? "").includes("text/html");
  if (bot) return isPage || crawlerFiles.has(pathname) ? { bot } : null;
  if (!isPage) return null;
  const purpose = request.headers.get("sec-purpose") ?? request.headers.get("purpose") ?? "";
  if (/prefetch|prerender/i.test(purpose)) return null;
  const dest = request.headers.get("sec-fetch-dest");
  if (dest && dest !== "document") return null;
  return { bot: null };
}

/** Calendar day in Polish time, matching the database's day boundaries. */
export function statsDay(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Warsaw" }).format(date);
}

/** Anonymous visitor id: changes every day and can't be turned back into an IP without the secret key. */
export async function visitorHash(key: string, day: string, ip: string, userAgent: string) {
  const data = new TextEncoder().encode(`${day}|${key}|${ip}|${userAgent}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

type StatsEnv = { supabaseUrl?: string | undefined; publishableKey?: string | undefined; ingestKey?: string | undefined };

/** Sends one visit to the database. Never throws: statistics must not break the page. */
export async function recordVisit(request: Request, kind: NonNullable<VisitKind>, env: StatsEnv) {
  const { supabaseUrl, publishableKey, ingestKey } = env;
  if (!supabaseUrl || !publishableKey || !ingestKey) return;
  try {
    let hash: string | null = null;
    if (!kind.bot) {
      const ip = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
      hash = await visitorHash(ingestKey, statsDay(), ip, request.headers.get("user-agent") ?? "");
    }
    const response = await fetch(`${supabaseUrl.replace(/\/+$/, "")}/rest/v1/rpc/record_page_view`, {
      method: "POST",
      headers: { apikey: publishableKey, authorization: `Bearer ${publishableKey}`, "content-type": "application/json" },
      body: JSON.stringify({ p_key: ingestKey, p_visitor_hash: hash, p_bot: kind.bot }),
    });
    if (!response.ok) console.error(`[stats] record_page_view failed: ${response.status} ${await response.text()}`);
  } catch (error) {
    console.error("[stats] record_page_view failed", error);
  }
}
