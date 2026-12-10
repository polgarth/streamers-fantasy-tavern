import { createServerFn } from "@tanstack/react-start";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { fail, requireModerator, type AuthedClient } from "@/lib/community-db";
import { highestRole } from "@/lib/permissions";
import {
  messageInput,
  messageReportReasons,
  type ChatMessage,
  type ConversationSummary,
  type ConversationView,
  type Correspondent,
  type MessageReportView,
} from "@/lib/messages";

const pageSize = 100;

async function correspondents(
  db: AuthedClient,
  ids: string[],
): Promise<Map<string, Correspondent>> {
  if (!ids.length) return new Map();
  const [profiles, roles] = await Promise.all([
    db.from("profiles").select("id,username,display_name,avatar_url").in("id", ids),
    db.from("user_roles").select("user_id,role").in("user_id", ids),
  ]);
  fail(profiles.error);
  fail(roles.error);
  return new Map(
    (profiles.data ?? []).map((profile) => [
      profile.id,
      {
        ...profile,
        role: highestRole(
          (roles.data ?? []).filter((row) => row.user_id === profile.id).map((row) => row.role),
        ),
      },
    ]),
  );
}

export const getConversations = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<ConversationSummary[]> => {
    const db = context.supabase;
    const me = context.userId;
    const { data, error } = await db
      .from("conversations")
      .select("id,user_a,user_b,last_message_at,a_read_at,b_read_at")
      .order("last_message_at", { ascending: false })
      .limit(100);
    fail(error);
    const rows = data ?? [];
    if (!rows.length) return [];
    const otherOf = (row: (typeof rows)[number]) => (row.user_a === me ? row.user_b : row.user_a);
    const [people, latest] = await Promise.all([
      correspondents(db, rows.map(otherOf)),
      // One query for the newest messages; each conversation takes its first.
      db
        .from("messages")
        .select("conversation_id,sender_id,body,created_at")
        .in(
          "conversation_id",
          rows.map((row) => row.id),
        )
        .order("created_at", { ascending: false })
        .limit(rows.length * 20),
    ]);
    fail(latest.error);
    const last = new Map<string, { sender_id: string; body: string; created_at: string }>();
    for (const message of latest.data ?? [])
      if (!last.has(message.conversation_id)) last.set(message.conversation_id, message);
    return rows.map((row) => {
      const message = last.get(row.id);
      const readAt = row.user_a === me ? row.a_read_at : row.b_read_at;
      return {
        id: row.id,
        other: people.get(otherOf(row)) ?? null,
        lastMessage: message
          ? { body: message.body, fromMe: message.sender_id === me, createdAt: message.created_at }
          : null,
        lastMessageAt: row.last_message_at,
        unread: !readAt || row.last_message_at > readAt,
      };
    });
  });

export const getConversation = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      username: z.string().min(1).max(60),
      before: z.string().datetime({ offset: true }).optional(),
    }),
  )
  .handler(async ({ data, context }): Promise<ConversationView> => {
    const db = context.supabase;
    const me = context.userId;
    const { data: profile, error } = await db
      .from("profiles")
      .select("id")
      .eq("username", data.username)
      .maybeSingle();
    fail(error);
    if (!profile) throw new Error("Member not found");
    if (profile.id === me) throw new Error("You can't message yourself");
    // Same order as the database: user_a is the smaller id.
    const [a, b] = me < profile.id ? [me, profile.id] : [profile.id, me];
    const [people, conversation, block] = await Promise.all([
      correspondents(db, [profile.id]),
      db.from("conversations").select("id").eq("user_a", a).eq("user_b", b).maybeSingle(),
      db
        .from("user_blocks")
        .select("blocked_id")
        .eq("blocker_id", me)
        .eq("blocked_id", profile.id)
        .maybeSingle(),
    ]);
    fail(conversation.error);
    fail(block.error);
    const other = people.get(profile.id);
    if (!other) throw new Error("Member not found");
    let messages: ChatMessage[] = [];
    let hasOlder = false;
    if (conversation.data) {
      let query = db
        .from("messages")
        .select("id,sender_id,body,created_at")
        .eq("conversation_id", conversation.data.id)
        .order("created_at", { ascending: false })
        .limit(pageSize + 1);
      if (data.before) query = query.lt("created_at", data.before);
      const rows = await query;
      fail(rows.error);
      const list = rows.data ?? [];
      hasOlder = list.length > pageSize;
      messages = list
        .slice(0, pageSize)
        .reverse()
        .map((row) => ({
          id: row.id,
          body: row.body,
          fromMe: row.sender_id === me,
          createdAt: row.created_at,
        }));
      if (!data.before) {
        const read = await db.rpc("mark_conversation_read", {
          _conversation_id: conversation.data.id,
        });
        fail(read.error);
      }
    }
    return {
      other,
      conversationId: conversation.data?.id ?? null,
      messages,
      hasOlder,
      iBlocked: Boolean(block.data),
    };
  });

export const sendMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(messageInput)
  .handler(async ({ data, context }) => {
    // The database checks blocks, restrictions and the rate limit.
    const { data: conversationId, error } = await context.supabase.rpc("send_message", {
      _recipient: data.to,
      _body: data.body,
    });
    fail(error);
    return { conversationId };
  });

export const setBlocked = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ userId: z.string().uuid(), blocked: z.boolean() }))
  .handler(async ({ data, context }) => {
    if (data.userId === context.userId) throw new Error("You can't block yourself");
    const db = context.supabase;
    const { error } = data.blocked
      ? await db
          .from("user_blocks")
          .upsert(
            { blocker_id: context.userId, blocked_id: data.userId },
            { onConflict: "blocker_id,blocked_id", ignoreDuplicates: true },
          )
      : await db
          .from("user_blocks")
          .delete()
          .eq("blocker_id", context.userId)
          .eq("blocked_id", data.userId);
    fail(error);
    return { blocked: data.blocked };
  });

export const reportMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      messageId: z.string().uuid(),
      reason: z.enum(messageReportReasons),
      details: z.string().trim().max(1000),
    }),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("report_message", {
      _message_id: data.messageId,
      _reason: data.reason,
      _details: data.details,
    });
    fail(error);
    return { reported: true };
  });

export const getUnreadMessages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.rpc("my_unread_conversations");
    fail(error);
    return { unread: data ?? 0 };
  });

export const getMessageReports = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<MessageReportView[]> => {
    const db = context.supabase;
    await requireModerator(db, context.userId);
    const { data, error } = await db
      .from("message_reports")
      .select("id,reporter_id,reported_user_id,reason,details,status,context,created_at")
      .order("created_at", { ascending: false })
      .limit(100);
    fail(error);
    const rows = data ?? [];
    const ids = [...new Set(rows.flatMap((row) => [row.reporter_id, row.reported_user_id]))];
    const profiles = ids.length
      ? await db.from("profiles").select("id,username,display_name").in("id", ids)
      : { data: [], error: null };
    fail(profiles.error);
    const byId = new Map((profiles.data ?? []).map((profile) => [profile.id, profile]));
    return rows.map((row) => ({
      id: row.id,
      reason: row.reason,
      details: row.details,
      status: row.status as MessageReportView["status"],
      createdAt: row.created_at,
      reporter: byId.get(row.reporter_id) ?? null,
      reported: byId.get(row.reported_user_id) ?? null,
      context: (Array.isArray(row.context) ? row.context : []) as MessageReportView["context"],
    }));
  });

export const resolveMessageReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid(), status: z.enum(["resolved", "dismissed"]) }))
  .handler(async ({ data, context }) => {
    await requireModerator(context.supabase, context.userId);
    const { error } = await context.supabase
      .from("message_reports")
      .update({
        status: data.status,
        resolved_by: context.userId,
        resolved_at: new Date().toISOString(),
      })
      .eq("id", data.id);
    fail(error);
    return { done: true };
  });

export const conversationsQuery = () =>
  queryOptions({
    queryKey: ["conversations"],
    queryFn: () => getConversations(),
    refetchInterval: 30_000,
  });
export const conversationQuery = (username: string) =>
  queryOptions({
    queryKey: ["conversation", username],
    queryFn: () => getConversation({ data: { username } }),
    refetchInterval: 10_000,
  });
export const unreadMessagesQuery = () =>
  queryOptions({
    queryKey: ["unread-messages"],
    queryFn: () => getUnreadMessages(),
    refetchInterval: 60_000,
  });
export const messageReportsQuery = () =>
  queryOptions({ queryKey: ["message-reports"], queryFn: () => getMessageReports() });
