import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Gavel, Mail, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { messageReportsQuery, resolveMessageReport } from "@/lib/messages.functions";
import { errorMessage, formatDateTime } from "@/lib/format";
import { MemberName } from "@/components/community/MemberName";

/** Reported private messages. Moderators see a snapshot, never the conversation. */
export function MessageReports({ onSanction }: { onSanction: (userId: string) => void }) {
  const { data, isLoading } = useQuery(messageReportsQuery());
  const [busy, setBusy] = useState(false);
  const [showClosed, setShowClosed] = useState(false);
  const queryClient = useQueryClient();
  const section = useRef<HTMLElement>(null);
  const open = (data ?? []).filter((item) => item.status === "open");
  const closed = (data ?? []).filter((item) => item.status !== "open");
  const shown = showClosed ? [...open, ...closed] : open;

  useEffect(() => {
    if (data && window.location.hash === "#message-reports")
      section.current?.scrollIntoView({ block: "start" });
  }, [data]);

  async function resolve(id: string, status: "resolved" | "dismissed") {
    setBusy(true);
    try {
      await resolveMessageReport({ data: { id, status } });
      toast.success(status === "resolved" ? "Marked as handled" : "Dismissed");
      await queryClient.invalidateQueries({ queryKey: ["message-reports"] });
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section ref={section} id="message-reports" className="panel mt-8 scroll-mt-24 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Mail className="size-5 text-primary" />
          <h2 className="font-display text-xl font-semibold">Reported messages</h2>
          <span className="text-sm text-muted-foreground">{open.length} open</span>
        </div>
        {closed.length > 0 && (
          <Button variant="ghost" size="sm" onClick={() => setShowClosed((value) => !value)}>
            {showClosed ? "Hide handled" : `Show handled (${closed.length})`}
          </Button>
        )}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        You see the reported message (highlighted) and up to four before it, as they were when
        reported. The rest of the conversation stays private.
      </p>
      {isLoading ? (
        <p className="mt-5 text-sm text-muted-foreground">Loading…</p>
      ) : !shown.length ? (
        <p className="mt-5 rounded-md border border-dashed p-4 text-sm text-muted-foreground">
          No reported messages.
        </p>
      ) : (
        <ul className="mt-5 grid gap-4">
          {shown.map((report) => (
            <li key={report.id} className="rounded-lg border bg-background/40 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="text-sm">
                  <p>
                    <span className="font-bold text-primary">{report.reason}</span>
                    <span className="text-muted-foreground">
                      {" "}
                      · {formatDateTime(report.createdAt)}
                    </span>
                    {report.status !== "open" && (
                      <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-[0.65rem] uppercase tracking-wider text-muted-foreground">
                        {report.status}
                      </span>
                    )}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Reported by{" "}
                    {report.reporter ? (
                      <MemberName username={report.reporter.username}>
                        @{report.reporter.username}
                      </MemberName>
                    ) : (
                      "a deleted member"
                    )}{" "}
                    · about{" "}
                    {report.reported ? (
                      <strong className="text-foreground">
                        <MemberName username={report.reported.username}>
                          @{report.reported.username}
                        </MemberName>
                      </strong>
                    ) : (
                      "a deleted member"
                    )}
                  </p>
                  {report.details && (
                    <p className="mt-2 max-w-xl whitespace-pre-wrap text-xs text-foreground/80">
                      “{report.details}”
                    </p>
                  )}
                </div>
                {report.status === "open" && (
                  <div className="flex flex-wrap gap-2">
                    {report.reported && (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busy}
                        onClick={() => onSanction(report.reported!.id)}
                      >
                        <Gavel />
                        Warn, mute or ban
                      </Button>
                    )}
                    <Button
                      size="sm"
                      disabled={busy}
                      onClick={() => void resolve(report.id, "resolved")}
                    >
                      <Check />
                      Handled
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => void resolve(report.id, "dismissed")}
                    >
                      <X />
                      Dismiss
                    </Button>
                  </div>
                )}
              </div>
              <ol className="mt-3 grid gap-1.5 rounded-md border bg-card/40 p-3">
                {report.context.map((message, index) => (
                  <li
                    key={index}
                    className={`rounded px-2 py-1 text-sm ${message.reported ? "bg-destructive/10 ring-1 ring-destructive/40" : ""}`}
                  >
                    <span className="text-xs font-bold">@{message.sender}</span>
                    <span className="ml-2 text-[0.65rem] text-muted-foreground">
                      {formatDateTime(message.created_at)}
                    </span>
                    <p className="whitespace-pre-wrap break-words text-foreground/85">
                      {message.body}
                    </p>
                  </li>
                ))}
              </ol>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
