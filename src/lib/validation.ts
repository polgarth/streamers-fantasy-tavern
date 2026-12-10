import { z } from "zod";

export const signUpSchema = z.object({
  displayName: z.string().trim().min(2).max(50),
  email: z.string().trim().email().max(255),
  password: z.string().min(8).max(72),
});

export const profileSchema = z.object({
  username: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9_]{3,30}$/, "Use 3–30 letters, numbers or underscores"),
  displayName: z.string().trim().min(2).max(50),
  bio: z.string().trim().max(500),
  avatarUrl: z.union([z.string().url().max(1000), z.literal(""), z.null()]).optional(),
});

export const maxStreamLinks = 8;

export const streamLinksInput = z.object({
  // The scheme is lower-cased ("HTTPS://" → "https://"), as the database expects.
  urls: z
    .array(
      z
        .string()
        .trim()
        .url("Enter a full link starting with https://")
        .max(1000)
        .regex(/^https?:\/\//i, "Enter a full link starting with https://")
        .transform((url) => url.replace(/^https?:\/\//i, (scheme) => scheme.toLowerCase())),
    )
    .max(maxStreamLinks, `Add up to ${maxStreamLinks} channels`)
    .refine(
      (urls) => new Set(urls.map((url) => url.toLowerCase())).size === urls.length,
      "Each channel can only be added once",
    ),
});

export const liveStatusInput = z.object({ linkId: z.string().uuid().nullable() });

export const postInput = z.object({
  title: z.string().trim().min(5).max(120),
  excerpt: z.string().trim().min(10).max(240),
  content: z.string().trim().min(30).max(30000),
  categoryId: z.string().uuid(),
  coverImageUrl: z.union([z.string().url().max(1000), z.literal(""), z.null()]).optional(),
  status: z.enum(["draft", "published"]),
  publishAt: z.string().datetime({ offset: true }).nullable().optional(),
});

export const bannedWordInput = z.object({
  word: z
    .string()
    .trim()
    .toLowerCase()
    .min(2)
    .max(60)
    .regex(/^[\p{L}\p{N}' -]+$/u, "Use letters, numbers, spaces or apostrophes"),
});

export const threadInput = z.object({
  title: z.string().trim().min(5).max(140),
  body: z.string().trim().min(10).max(15000),
  categoryId: z.string().uuid(),
});

export const messageInput = z.object({ content: z.string().trim().min(1).max(5000) });
