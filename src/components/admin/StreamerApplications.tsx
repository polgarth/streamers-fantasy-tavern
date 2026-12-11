import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ExternalLink, Radio, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { reviewStreamerApplication, streamerApplicationsQuery } from "@/lib/applications.functions";
import { errorMessage, formatDateTime } from "@/lib/format";
import { applicationKindLabels, type AdminApplication } from "@/lib/applications";
import { detectPlatform, platformLabels } from "@/lib/streaming";

const statusLabel = { pending: "Waiting", approved: "Approved", rejected: "Rejected" } as const;

export function StreamerApplications() {
  const { data, isLoading } = useQuery(streamerApplicationsQuery());
  const [busy, setBusy] = useState<string | null>(null);
  const [showReviewed, setShowReviewed] = useState(false);
  const queryClient = useQueryClient();
  const pending = (data ?? []).filter((item) => item.status === "pending");
  const reviewed = (data ?? []).filter((item) => item.status !== "pending");
  const section = useRef<HTMLElement>(null);
  // Notifications link to /admin#applications; the page loads after the browser tried to scroll.
  useEffect(() => {
    if (data && window.location.hash === "#applications")
      section.current?.scrollIntoView({ block: "start" });
  }, [data]);

  async function review(item: AdminApplication, approve: boolean) {
    const name = item.member?.displayName ?? "this member";
    if (
      !window.confirm(
        approve
          ? `Make ${name} a streamer?`
          : `Reject ${name}'s application? They can apply again in 7 days.`,
      )
    )
      return;
    setBusy(item.id);
    try {
      await reviewStreamerApplication({ data: { applicationId: item.id, approve } });
      toast.success(approve ? `${name} is now a streamer` : "Application rejected");
      await Promise.all(
        ["streamer-applications", "admin-notifications", "admin", "streamers"].map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      );
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(null);
    }
  }

  return (
    <section ref={section} id="applications" className="panel mt-8 scroll-mt-24 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Radio className="size-5 text-primary" />
          <h2 className="font-display text-xl font-semibold">Rank applications</h2>
          {pending.length > 0 && (
            <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-bold text-primary-foreground">
              {pending.length}
            </span>
          )}
        </div>
        {reviewed.length > 0 && (
          <Button variant="ghost" size="sm" onClick={() => setShowReviewed((value) => !value)}>
            {showReviewed ? "Hide reviewed" : `Show reviewed (${reviewed.length})`}
          </Button>
        )}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        Approve gives the member the rank they asked for (Streamer or Content creator) right away.
        Rejected members can apply again after 7 days.
      </p>
      {isLoading ? (
        <p className="mt-5 text-sm text-muted-foreground">Loading…</p>
      ) : !pending.length ? (
        <p className="mt-5 rounded-md border border-dashed p-4 text-sm text-muted-foreground">
          No applications waiting.
        </p>
      ) : (
        <ul className="mt-5 grid grid-cols-1 gap-4">
          {pending.map((item) => (
            <ApplicationCard
              key={item.id}
              item={item}
              busy={busy === item.id}
              onReview={(approve) => void review(item, approve)}
            />
          ))}
        </ul>
      )}
      {showReviewed && reviewed.length > 0 && (
        <ul className="mt-5 grid grid-cols-1 gap-4 border-t pt-5">
          {reviewed.map((item) => (
            <ApplicationCard key={item.id} item={item} />
          ))}
        </ul>
      )}
    </section>
  );
}

function ApplicationCard({
  item,
  busy,
  onReview,
}: {
  item: AdminApplication;
  busy?: boolean;
  onReview?: (approve: boolean) => void;
}) {
  return (
    <li className="rounded-lg border bg-background/40 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          {item.member ? (
            <Link
              to="/members/$username"
              params={{ username: item.member.username }}
              className="font-semibold hover:text-primary"
            >
              {item.member.displayName}
            </Link>
          ) : (
            <span className="font-semibold">Deleted member</span>
          )}
          {item.member && (
            <span className="ml-2 text-xs text-muted-foreground">@{item.member.username}</span>
          )}
          <p className="text-xs text-muted-foreground">
            <span className="font-bold text-primary">
              Wants: {applicationKindLabels[item.kind]}
            </span>
            {" · "}
            Sent {formatDateTime(item.createdAt)}
            {item.reviewedAt
              ? ` · ${statusLabel[item.status]} ${formatDateTime(item.reviewedAt)}`
              : ""}
          </p>
        </div>
        {onReview ? (
          <div className="flex gap-2">
            <Button size="sm" disabled={busy} onClick={() => onReview(true)}>
              <Check />
              Approve
            </Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => onReview(false)}>
              <X />
              Reject
            </Button>
          </div>
        ) : (
          <span className="rounded-full bg-muted px-2 py-0.5 text-[0.65rem] uppercase tracking-wider text-muted-foreground">
            {statusLabel[item.status]}
          </span>
        )}
      </div>
      <ul className="mt-3 grid grid-cols-1 gap-1 text-sm">
        {item.links.map((link) => (
          <li key={link} className="min-w-0">
            <a
              href={link}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="inline-flex max-w-full items-center gap-1 text-primary hover:underline"
            >
              <span className="font-bold">{platformLabels[detectPlatform(link)]}</span>
              <span className="truncate">{link}</span>
              <ExternalLink className="size-3 shrink-0" />
            </a>
          </li>
        ))}
      </ul>
      <p className="mt-3 whitespace-pre-line break-words text-sm leading-6 text-foreground/85">
        {item.about}
      </p>
    </li>
  );
}
