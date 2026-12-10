import { z } from "zod";
import type { AppRole } from "@/lib/permissions";

export const messageMaxLength = 2000;

export const messageInput = z.object({
  to: z.string().uuid(),
  body: z
    .string()
    .trim()
    .min(1, "Write a message first")
    .max(messageMaxLength, `Messages can be up to ${messageMaxLength} characters`),
});

export const messageReportReasons = [
  "Harassment or hate",
  "Spam or scam",
  "Sexual or violent content",
  "Other",
] as const;

export type Correspondent = {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  role: AppRole | null;
};

export type ConversationSummary = {
  id: string;
  other: Correspondent | null;
  lastMessage: { body: string; fromMe: boolean; createdAt: string } | null;
  lastMessageAt: string;
  unread: boolean;
};

export type ChatMessage = { id: string; body: string; fromMe: boolean; createdAt: string };

export type ConversationView = {
  other: Correspondent;
  conversationId: string | null;
  messages: ChatMessage[];
  /** True when there are older messages than the ones loaded. */
  hasOlder: boolean;
  iBlocked: boolean;
};

export type MessageReportView = {
  id: string;
  reason: string;
  details: string;
  status: "open" | "resolved" | "dismissed";
  createdAt: string;
  reporter: { username: string; display_name: string } | null;
  reported: { id: string; username: string; display_name: string } | null;
  context: { sender: string; body: string; created_at: string; reported: boolean }[];
};
