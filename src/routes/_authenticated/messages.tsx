import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Ban, Flag, Mail, MessageSquare, Send, X } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { Avatar } from "@/components/community/Avatar";
import { RoleBadge } from "@/components/community/RoleBadge";
import { Button } from "@/components/ui/button";
import { errorMessage, formatDateTime } from "@/lib/format";
import {
  messageMaxLength,
  messageReportReasons,
  type ChatMessage,
  type ConversationSummary,
  type Correspondent,
} from "@/lib/messages";
import {
  conversationQuery,
  conversationsQuery,
  reportMessage,
  sendMessage,
  setBlocked,
} from "@/lib/messages.functions";
import { privateSeo } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/messages")({
  validateSearch: z.object({ with: z.string().max(60).optional() }),
  head: () => privateSeo("Messages", "Your private conversations in The Crystal Tavern."),
  component: MessagesPage,
});

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" });
const dayFormat = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" });

function avatarOf(person: Correspondent) {
  return {
    display_name: person.display_name,
    username: person.username,
    avatar_url: person.avatar_url,
  };
}

function shortTime(value: string) {
  const date = new Date(value);
  return date.toDateString() === new Date().toDateString()
    ? timeFormat.format(date)
    : dayFormat.format(date);
}

function MessagesPage() {
  const { with: username } = Route.useSearch();
  const { data: conversations, isLoading } = useQuery(conversationsQuery());

  return (
    <div className="section-shell py-6 sm:py-10">
      <div className="panel grid grid-cols-1 h-[calc(100dvh-9rem)] min-h-[28rem] overflow-hidden p-0 md:grid-cols-[19rem_1fr] lg:h-[calc(100dvh-8rem)]">
        <aside className={`min-h-0 flex-col border-r ${username ? "hidden md:flex" : "flex"}`}>
          <div className="flex items-center gap-2 border-b px-4 py-4">
            <Mail className="size-5 text-primary" />
            <h1 className="font-display text-xl font-semibold">Messages</h1>
          </div>
          <ConversationList items={conversations ?? []} loading={isLoading} active={username} />
        </aside>
        <section className={`min-h-0 flex-col ${username ? "flex" : "hidden md:flex"}`}>
          {username ? (
            <Thread key={username} username={username} />
          ) : (
            <div className="grid flex-1 place-items-center p-8 text-center">
              <div>
                <MessageSquare className="mx-auto size-10 text-primary/60" />
                <p className="mt-4 font-display text-lg">Pick a conversation</p>
                <p className="mt-2 max-w-xs text-sm text-muted-foreground">
                  To start a new one, open a member's profile and press <strong>Message</strong>.
                </p>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function ConversationList({
  items,
  loading,
  active,
}: {
  items: ConversationSummary[];
  loading: boolean;
  active: string | undefined;
}) {
  if (loading) return <p className="p-4 text-sm text-muted-foreground">Loading…</p>;
  if (!items.length)
    return (
      <div className="p-4 text-sm text-muted-foreground">
        <p>No conversations yet.</p>
        <p className="mt-2">
          Open a member's profile, or a streamer in{" "}
          <Link to="/streamers" className="text-primary hover:underline">
            Streamers
          </Link>
          , and press <strong>Message</strong>.
        </p>
      </div>
    );
  return (
    <ul className="min-h-0 flex-1 overflow-y-auto">
      {items.map((item) => {
        const name = item.other?.display_name ?? "Deleted member";
        const isActive = item.other?.username === active;
        const row = (
          <span className="flex w-full items-center gap-3 px-4 py-3">
            <Avatar
              author={item.other ? avatarOf(item.other) : undefined}
              name={name}
              className="size-10 shrink-0"
            />
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-2">
                <span className={`truncate text-sm ${item.unread ? "font-bold" : "font-semibold"}`}>
                  {name}
                </span>
                <span className="shrink-0 text-[0.65rem] text-muted-foreground">
                  {shortTime(item.lastMessageAt)}
                </span>
              </span>
              <span className="flex items-center gap-2">
                <span
                  className={`truncate text-xs ${item.unread ? "text-foreground" : "text-muted-foreground"}`}
                >
                  {item.lastMessage
                    ? `${item.lastMessage.fromMe ? "You: " : ""}${item.lastMessage.body}`
                    : ""}
                </span>
                {item.unread && (
                  <span
                    className="ml-auto size-2 shrink-0 rounded-full bg-primary"
                    aria-label="Unread"
                  />
                )}
              </span>
            </span>
          </span>
        );
        return (
          <li key={item.id} className="border-b last:border-0">
            {item.other ? (
              <Link
                to="/messages"
                search={{ with: item.other.username }}
                className={`block hover:bg-muted ${isActive ? "bg-muted" : ""}`}
              >
                {row}
              </Link>
            ) : (
              <div className="opacity-60">{row}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function Thread({ username }: { username: string }) {
  const { data, isLoading, error } = useQuery(conversationQuery(username));
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [reporting, setReporting] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const bottom = useRef<HTMLDivElement>(null);
  const lastId = data?.messages.at(-1)?.id;

  // Reading the conversation marks it read on the server; refresh the counters.
  useEffect(() => {
    if (!lastId) return;
    void queryClient.invalidateQueries({ queryKey: ["unread-messages"] });
    void queryClient.invalidateQueries({ queryKey: ["conversations"] });
  }, [lastId, queryClient]);
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [lastId]);

  if (isLoading) return <p className="p-6 text-sm text-muted-foreground">Loading…</p>;
  if (error || !data)
    return (
      <div className="p-6">
        <BackLink />
        <p className="mt-4 text-sm text-muted-foreground">
          {errorMessage(error) || "This conversation couldn't be opened."}
        </p>
      </div>
    );
  const other = data.other;

  async function send() {
    const text = body.trim();
    if (!text || busy) return;
    setBusy(true);
    try {
      await sendMessage({ data: { to: other.id, body: text } });
      setBody("");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["conversation", username] }),
        queryClient.invalidateQueries({ queryKey: ["conversations"] }),
      ]);
    } catch (sendError) {
      toast.error(errorMessage(sendError));
    } finally {
      setBusy(false);
    }
  }

  async function toggleBlock() {
    const blocking = !data?.iBlocked;
    if (
      blocking &&
      !window.confirm(
        `Block ${other.display_name}? They won't be able to message you, and you won't be able to message them until you unblock them.`,
      )
    )
      return;
    try {
      await setBlocked({ data: { userId: other.id, blocked: blocking } });
      toast.success(
        blocking ? `${other.display_name} is blocked` : `${other.display_name} is unblocked`,
      );
      await queryClient.invalidateQueries({ queryKey: ["conversation", username] });
    } catch (blockError) {
      toast.error(errorMessage(blockError));
    }
  }

  return (
    <>
      <header className="flex items-center gap-3 border-b px-3 py-3 sm:px-4">
        <BackLink />
        <Link
          to="/members/$username"
          params={{ username: other.username }}
          className="flex min-w-0 flex-1 items-center gap-3 hover:text-primary"
        >
          <Avatar author={avatarOf(other)} className="size-9 shrink-0" />
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold">{other.display_name}</span>
            <span className="block truncate text-xs text-muted-foreground">@{other.username}</span>
          </span>
        </Link>
        {other.role && other.role !== "user" && (
          <RoleBadge role={other.role} className="hidden sm:inline-flex" />
        )}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => void toggleBlock()}
          className="text-muted-foreground"
        >
          <Ban />
          {data.iBlocked ? "Unblock" : "Block"}
        </Button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-5">
        {data.hasOlder && (
          <p className="mb-4 text-center text-xs text-muted-foreground">
            Showing the latest 100 messages.
          </p>
        )}
        {!data.messages.length && (
          <div className="grid h-full place-items-center text-center">
            <div>
              <MessageSquare className="mx-auto size-8 text-primary/60" />
              <p className="mt-3 text-sm text-muted-foreground">
                Say hello to {other.display_name}.<br />
                Only the two of you can read this conversation.
              </p>
            </div>
          </div>
        )}
        <ul className="grid grid-cols-1 gap-2">
          {data.messages.map((message) => (
            <Bubble
              key={message.id}
              message={message}
              reporting={reporting === message.id}
              onReport={() => setReporting(reporting === message.id ? null : message.id)}
              onReported={() => setReporting(null)}
            />
          ))}
        </ul>
        <div ref={bottom} />
      </div>

      <form
        className="border-t p-3 sm:p-4"
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        {data.iBlocked ? (
          <p className="text-center text-sm text-muted-foreground">
            You blocked {other.display_name}. Unblock them to send a message.
          </p>
        ) : (
          <>
            <div className="flex items-end gap-2">
              <label className="min-w-0 flex-1">
                <span className="sr-only">Message to {other.display_name}</span>
                <textarea
                  className="form-field mt-0 max-h-40 min-h-11 resize-none py-2.5 text-sm normal-case tracking-normal"
                  rows={1}
                  value={body}
                  maxLength={messageMaxLength}
                  placeholder={`Message ${other.display_name}…`}
                  onChange={(event) => setBody(event.target.value)}
                  onKeyDown={(event) => {
                    if (
                      event.key === "Enter" &&
                      !event.shiftKey &&
                      !event.nativeEvent.isComposing
                    ) {
                      event.preventDefault();
                      void send();
                    }
                  }}
                />
              </label>
              <Button className="h-11 shrink-0" disabled={busy || !body.trim()} aria-label="Send">
                <Send />
                <span className="hidden sm:inline">Send</span>
              </Button>
            </div>
            <p className="mt-1.5 flex justify-between gap-3 text-[0.65rem] text-muted-foreground">
              <span>Enter sends · Shift+Enter adds a new line</span>
              {body.length > messageMaxLength - 200 && (
                <span>
                  {body.length}/{messageMaxLength}
                </span>
              )}
            </p>
          </>
        )}
      </form>
    </>
  );
}

function BackLink() {
  return (
    <Button asChild variant="ghost" size="icon" className="shrink-0 md:hidden">
      <Link to="/messages" search={{}} aria-label="Back to conversations">
        <ArrowLeft />
      </Link>
    </Button>
  );
}

function Bubble({
  message,
  reporting,
  onReport,
  onReported,
}: {
  message: ChatMessage;
  reporting: boolean;
  onReport: () => void;
  onReported: () => void;
}) {
  return (
    <li className={`group flex flex-col ${message.fromMe ? "items-end" : "items-start"}`}>
      <div
        className={`flex max-w-[85%] items-end gap-1 sm:max-w-[70%] ${message.fromMe ? "flex-row-reverse" : ""}`}
      >
        <p
          className={`whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-sm leading-6 [overflow-wrap:anywhere] ${message.fromMe ? "rounded-br-md bg-primary text-primary-foreground" : "rounded-bl-md bg-muted text-foreground"}`}
        >
          {message.body}
        </p>
        {!message.fromMe && (
          <button
            type="button"
            onClick={onReport}
            className="mb-1 rounded p-1 text-muted-foreground opacity-60 hover:bg-muted hover:text-destructive hover:opacity-100 focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-60"
            aria-label="Report this message"
          >
            <Flag className="size-3.5" />
          </button>
        )}
      </div>
      <span
        className="mt-0.5 px-1 text-[0.65rem] text-muted-foreground"
        title={formatDateTime(message.createdAt)}
      >
        {shortTime(message.createdAt)}
      </span>
      {reporting && <ReportForm messageId={message.id} onDone={onReported} />}
    </li>
  );
}

function ReportForm({ messageId, onDone }: { messageId: string; onDone: () => void }) {
  const [reason, setReason] = useState<(typeof messageReportReasons)[number]>(
    messageReportReasons[0],
  );
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    try {
      await reportMessage({ data: { messageId, reason, details } });
      toast.success("Thanks. Our moderators will take a look.");
      onDone();
    } catch (reportError) {
      toast.error(errorMessage(reportError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-2 w-full max-w-sm rounded-lg border bg-background/60 p-3">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold">Report this message</p>
        <button
          type="button"
          onClick={onDone}
          aria-label="Cancel"
          className="rounded p-1 text-muted-foreground hover:bg-muted"
        >
          <X className="size-4" />
        </button>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        Moderators will see this message and the few before it, not the rest of your conversation.
        You can also block this member.
      </p>
      <label className="form-label mt-3 block">
        Reason
        <select
          className="form-field"
          value={reason}
          onChange={(event) => setReason(event.target.value as typeof reason)}
        >
          {messageReportReasons.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
      </label>
      <label className="form-label mt-3 block">
        Details (optional)
        <textarea
          className="form-field min-h-16"
          maxLength={1000}
          value={details}
          onChange={(event) => setDetails(event.target.value)}
        />
      </label>
      <Button size="sm" className="mt-3" disabled={busy} onClick={() => void submit()}>
        <Flag />
        {busy ? "Sending…" : "Send report"}
      </Button>
    </div>
  );
}
