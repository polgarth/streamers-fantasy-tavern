import { z } from "zod";

/** Limits shared by the form and the server; the database checks them again. */
export const applicationRules = {
  minLinks: 1,
  maxLinks: 5,
  aboutMin: 50,
  aboutMax: 1000,
  linkMax: 300,
  retryDays: 7,
} as const;

const linkInput = z
  .string()
  .trim()
  .max(applicationRules.linkMax, "That link is too long")
  .refine((value) => {
    try {
      const url = new URL(value);
      return (url.protocol === "https:" || url.protocol === "http:") && url.hostname.includes(".");
    } catch {
      return false;
    }
  }, "Each channel link must be a full web address starting with https://");

/** The rank a member applies for. Both get the same tools; only the badge differs. */
export const applicationKinds = ["streamer", "creator"] as const;
export type ApplicationKind = (typeof applicationKinds)[number];
export const applicationKindLabels: Record<ApplicationKind, string> = {
  streamer: "Streamer",
  creator: "Content creator",
};

export const applicationInput = z.object({
  kind: z.enum(applicationKinds).default("streamer"),
  links: z
    .array(linkInput)
    .min(applicationRules.minLinks, "Add at least one channel link")
    .max(applicationRules.maxLinks, `Add at most ${applicationRules.maxLinks} links`),
  about: z
    .string()
    .trim()
    .min(
      applicationRules.aboutMin,
      `Tell us a little more about yourself (at least ${applicationRules.aboutMin} characters)`,
    )
    .max(applicationRules.aboutMax, `Keep it under ${applicationRules.aboutMax} characters`),
});
export type ApplicationInput = z.infer<typeof applicationInput>;

export type ApplicationStatus = "pending" | "approved" | "rejected";

export type MyApplication = {
  signedIn: boolean;
  isStreamer: boolean;
  latest: {
    kind: ApplicationKind;
    status: ApplicationStatus;
    links: string[];
    about: string;
    createdAt: string;
    reviewedAt: string | null;
  } | null;
  /** When a rejected member may apply again, or null if they can apply now. */
  retryAt: string | null;
};

export type AdminApplication = {
  id: string;
  kind: ApplicationKind;
  status: ApplicationStatus;
  links: string[];
  about: string;
  createdAt: string;
  reviewedAt: string | null;
  member: { id: string; username: string; displayName: string; avatarUrl: string | null } | null;
};

export type AdminNotification = {
  id: string;
  kind: string;
  title: string;
  body: string;
  link: string;
  readAt: string | null;
  createdAt: string;
};

/** When a rejected applicant may apply again. */
export function retryDate(reviewedAt: string, now = new Date()): string | null {
  const at = new Date(
    new Date(reviewedAt).getTime() + applicationRules.retryDays * 24 * 60 * 60 * 1000,
  );
  return at > now ? at.toISOString() : null;
}
