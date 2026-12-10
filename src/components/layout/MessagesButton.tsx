import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { unreadMessagesQuery } from "@/lib/messages.functions";

/** Envelope in the header with the number of conversations that have unread messages. */
export function MessagesButton() {
  const { data } = useQuery(unreadMessagesQuery());
  const unread = data?.unread ?? 0;
  return (
    <Button asChild variant="ghost" size="icon" className="relative size-9">
      <Link
        to="/messages"
        search={{}}
        aria-label={unread ? `Messages, ${unread} unread` : "Messages"}
      >
        <Mail className="size-5" />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[0.6rem] font-bold tabular-nums text-primary-foreground">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </Link>
    </Button>
  );
}
