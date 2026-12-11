// "Share new content": a streamer or creator posts a link to a new clip or
// video. Shared by the form and the server; the database checks again
// (drizzle/migrations/0044_shared_content.sql).
import { z } from "zod";
import { detectPlatform, type StreamPlatform } from "@/lib/streaming";

export const sharedContentRules = {
  urlMax: 300,
  titleMax: 150,
  noteMax: 280,
  dailyLimit: 10,
} as const;

export const contentUrlInput = z
  .string()
  .trim()
  .max(sharedContentRules.urlMax, "That link is too long")
  .refine((value) => {
    try {
      const url = new URL(value);
      return url.protocol === "https:" && url.hostname.includes(".");
    } catch {
      return false;
    }
  }, "Paste the full link to the video, starting with https://");

export const shareContentInput = z.object({
  url: contentUrlInput,
  title: z.string().trim().max(sharedContentRules.titleMax, "Keep the title shorter").optional(),
  note: z.string().trim().max(sharedContentRules.noteMax, "Keep the note shorter").optional(),
  notify: z.boolean().default(true),
});
export type ShareContentInput = z.infer<typeof shareContentInput>;

export type SharedContent = {
  id: string;
  url: string;
  platform: StreamPlatform;
  title: string;
  note: string | null;
  thumbnail_url: string | null;
  created_at: string;
};

export type SharedContentWithAuthor = SharedContent & {
  author: {
    id: string;
    username: string;
    display_name: string;
    avatar_url: string | null;
  } | null;
};

/** Platforms whose public oEmbed gives a title and preview image without an API key. */
const oembedEndpoints: Partial<Record<StreamPlatform, string>> = {
  tiktok: "https://www.tiktok.com/oembed?url=",
  youtube: "https://www.youtube.com/oembed?format=json&url=",
};

/** Same rule as the database: preview images only from the platforms' own image servers. */
const thumbnailHost =
  /^https:\/\/([a-z0-9-]+\.)*(ytimg\.com|tiktokcdn\.com|tiktokcdn-us\.com|tiktokcdn-eu\.com|ibyteimg\.com)\//i;

export function safeThumbnail(url: unknown): string | null {
  return typeof url === "string" && url.length <= 1000 && thumbnailHost.test(url) ? url : null;
}

export type ContentPreview = {
  platform: StreamPlatform;
  title: string | null;
  thumbnail: string | null;
};

/** Title and preview image for a video link, when the platform offers them. Never throws. */
export async function fetchContentPreview(
  url: string,
  fetcher: typeof fetch = fetch,
): Promise<ContentPreview> {
  const platform = detectPlatform(url);
  const endpoint = oembedEndpoints[platform];
  if (!endpoint) return { platform, title: null, thumbnail: null };
  try {
    const response = await fetcher(endpoint + encodeURIComponent(url), {
      headers: {
        accept: "application/json",
        "user-agent": "CrystalTavern/1.0 (+https://thecrystaltavern.com)",
      },
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return { platform, title: null, thumbnail: null };
    const data = (await response.json()) as { title?: unknown; thumbnail_url?: unknown };
    const title =
      typeof data.title === "string" && data.title.trim()
        ? data.title.trim().slice(0, sharedContentRules.titleMax)
        : null;
    return { platform, title, thumbnail: safeThumbnail(data.thumbnail_url) };
  } catch {
    return { platform, title: null, thumbnail: null };
  }
}
