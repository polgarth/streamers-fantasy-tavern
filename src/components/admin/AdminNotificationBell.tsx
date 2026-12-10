import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck, Flag, Radio } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { adminNotificationsQuery, markAdminNotificationsRead } from "@/lib/applications.functions";
import { errorMessage, formatDateTime } from "@/lib/format";
import type { AdminNotification } from "@/lib/applications";

/** Administrator-only inbox in the header: new streamer applications and, later, other alerts. */
export function AdminNotificationBell() {
  const [open, setOpen] = useState(false);
  const { data } = useQuery(adminNotificationsQuery());
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const unread = data?.unread ?? 0;

  async function markRead(ids?: string[]) {
    try {
      await markAdminNotificationsRead({ data: { ids } });
      await queryClient.invalidateQueries({ queryKey: ["admin-notifications"] });
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  function openItem(item: AdminNotification) {
    setOpen(false);
    if (!item.readAt) void markRead([item.id]);
    void queryClient.invalidateQueries({ queryKey: ["streamer-applications"] });
    void navigate({ href: item.link });
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative size-9"
          aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        >
          <Bell className="size-5" />
          {unread > 0 && (
            <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-destructive px-1 text-[0.6rem] font-bold tabular-nums text-white">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
          <p className="font-display text-sm font-semibold">Notifications</p>
          {unread > 0 && (
            <button
              type="button"
              className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
              onClick={() => void markRead()}
            >
              <CheckCheck className="size-3.5" />
              Mark all read
            </button>
          )}
        </div>
        {!data?.items.length ? (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">
            Nothing new. You'll see streamer applications and reported messages here.
          </p>
        ) : (
          <ul className="max-h-96 overflow-y-auto">
            {data.items.map((item) => (
              <li key={item.id} className="border-b last:border-0">
                <button
                  type="button"
                  onClick={() => openItem(item)}
                  className={`flex w-full gap-3 px-4 py-3 text-left hover:bg-muted ${item.readAt ? "opacity-70" : ""}`}
                >
                  {item.kind === "message_report" ? (
                    <Flag className="mt-0.5 size-4 shrink-0 text-destructive" />
                  ) : (
                    <Radio className="mt-0.5 size-4 shrink-0 text-primary" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="flex items-start gap-2">
                      <span className="min-w-0 flex-1 text-sm font-semibold leading-5">
                        {item.title}
                      </span>
                      {!item.readAt && (
                        <span
                          className="mt-1.5 size-2 shrink-0 rounded-full bg-primary"
                          aria-label="Unread"
                        />
                      )}
                    </span>
                    {item.body && (
                      <span className="mt-1 line-clamp-2 block break-words text-xs text-muted-foreground">
                        {item.body}
                      </span>
                    )}
                    <span className="mt-1 block text-[0.65rem] text-muted-foreground">
                      {formatDateTime(item.createdAt)}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
