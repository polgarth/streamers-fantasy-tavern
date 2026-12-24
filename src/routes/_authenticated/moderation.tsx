import { useState } from "react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Ban,
  Check,
  Eye,
  EyeOff,
  ExternalLink,
  Gavel,
  Pencil,
  Plus,
  Shield,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  addBannedWord,
  bannedWordsQuery,
  editModeratedContent,
  issueUserSanction,
  moderateContent,
  moderationQuery,
  removeBannedWord,
  resolveContentReport,
} from "@/lib/moderation.functions";
import { privateSeo } from "@/lib/seo";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { authorName, type SanctionKind } from "@/lib/community-types";
import { DurationSelect } from "@/components/community/Sanctions";
import { sanctionHelp, sanctionLabel } from "@/lib/sanctions";
import { PollManager } from "@/components/community/PollManager";
import { MessageReports } from "@/components/community/MessageReports";
import { errorMessage, formatDate } from "@/lib/format";
import { MemberName } from "@/components/community/MemberName";

export const Route = createFileRoute("/_authenticated/moderation")({
  head: () =>
    privateSeo(
      "Moderation Center",
      "Review reports, moderate content and uphold the Crystal Tavern community code.",
    ),
  component: ModerationPage,
});

function ModerationPage() {
  const { role, user } = useAuth();
  const allowed = role === "moderator" || role === "admin";
  const { data, isLoading, error, refetch } = useQuery({ ...moderationQuery(), enabled: allowed });
  const [userId, setUserId] = useState("");
  const [kind, setKind] = useState<SanctionKind>("warning");
  const [days, setDays] = useState<number | null>(7);
  const [reason, setReason] = useState("");
  const [editingReportId, setEditingReportId] = useState<string | null>(null);
  const [editedContent, setEditedContent] = useState("");
  const [busy, setBusy] = useState(false);
  const queryClient = useQueryClient();
  const router = useRouter();

  if (!allowed)
    return (
      <div className="section-shell py-20">
        <div className="panel mx-auto max-w-lg p-8 text-center">
          <Shield className="mx-auto size-8 text-primary" />
          <h1 className="display-title mt-5 text-3xl">Moderator access required</h1>
          <p className="mt-4 text-sm text-muted-foreground">
            This chamber is reserved for the keepers of the community code.
          </p>
          <Button asChild className="mt-6">
            <Link to="/profile">Back to my profile</Link>
          </Button>
        </div>
      </div>
    );
  if (error)
    return (
      <div className="section-shell py-20">
        <div className="panel mx-auto max-w-lg p-8 text-center">
          <Shield className="mx-auto size-8 text-primary" />
          <h1 className="display-title mt-5 text-3xl">The moderation ledger didn't open</h1>
          <p className="mt-4 text-sm text-muted-foreground">{errorMessage(error)}</p>
          <Button className="mt-6" onClick={() => void refetch()}>
            Try again
          </Button>
        </div>
      </div>
    );
  if (isLoading || !data)
    return (
      <div className="section-shell py-20 text-center text-muted-foreground">
        Opening the moderation ledger…
      </div>
    );

  async function action(work: () => Promise<unknown>, message: string) {
    setBusy(true);
    try {
      await work();
      toast.success(message);
      await queryClient.invalidateQueries({ queryKey: ["moderation"] });
      await router.invalidate();
      return true;
    } catch (error) {
      toast.error(errorMessage(error));
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="section-shell py-12 sm:py-16">
      <p className="eyebrow">Keepers of the code</p>
      <h1 className="display-title mt-4 text-4xl">Moderation center</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        Review reports fairly, restore good faith and keep every adventurer safe.
      </p>

      <div className="mt-10 grid gap-8 xl:grid-cols-[1fr_22rem]">
        <section>
          <div className="panel p-6">
            <h2 className="font-display text-xl font-semibold">
              Reports{" "}
              <span className="ml-2 text-sm text-muted-foreground">
                {data.reports.filter((report) => report.status === "open").length} open
              </span>
            </h2>
            <div className="mt-4">
              {data.reports.length ? (
                data.reports.map((report) => {
                  const hidden = report.target?.status === "hidden";
                  const publicTarget =
                    report.target?.slug && !hidden && report.target.status !== "draft";
                  return (
                    <article key={report.id} className="border-b py-5 last:border-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={`rounded-full px-2 py-1 font-bold uppercase ${report.status === "open" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}
                        >
                          {report.status}
                        </span>
                        <span className="text-muted-foreground">
                          {report.target_type} · {formatDate(report.created_at)}
                        </span>
                      </div>
                      <h3 className="mt-3 font-semibold">{report.reason}</h3>
                      <p className="mt-2 text-sm leading-6 text-muted-foreground">
                        {report.details || "No additional details supplied."}
                      </p>
                      <p className="mt-2 text-xs text-muted-foreground">
                        Reported by{" "}
                        <MemberName username={report.reporter?.username}>
                          {authorName(report.reporter)}
                        </MemberName>
                      </p>

                      <div className="mt-4 rounded-md border bg-background/40 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                            Reported content
                          </p>
                          {report.target && (
                            <span className="text-xs text-muted-foreground">
                              Status: {report.target.status}
                            </span>
                          )}
                        </div>
                        {report.target?.title && (
                          <p className="mt-3 text-sm font-semibold">{report.target.title}</p>
                        )}
                        <p className="mt-2 max-h-48 overflow-y-auto whitespace-pre-wrap text-sm leading-6 text-foreground/85">
                          {report.target?.content ?? "This content is no longer available."}
                        </p>
                        {publicTarget &&
                          report.target?.slug &&
                          (report.target_type === "post" ? (
                            <Link
                              to="/blog/$slug"
                              params={{ slug: report.target.slug }}
                              className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-primary"
                            >
                              Open public page <ExternalLink className="size-3.5" />
                            </Link>
                          ) : report.target_type === "thread" ? (
                            <Link
                              to="/forum/$slug"
                              params={{ slug: report.target.slug }}
                              className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-primary"
                            >
                              Open public page <ExternalLink className="size-3.5" />
                            </Link>
                          ) : null)}
                      </div>

                      {editingReportId === report.id && (
                        <div className="mt-4 rounded-md border border-primary/30 p-4">
                          <label className="form-label block">
                            Corrected text
                            <textarea
                              className="form-field min-h-40"
                              minLength={1}
                              maxLength={30000}
                              value={editedContent}
                              onChange={(event) => setEditedContent(event.target.value)}
                            />
                          </label>
                          <div className="mt-3 flex flex-wrap gap-2">
                            <Button
                              type="button"
                              size="sm"
                              disabled={busy || !editedContent.trim()}
                              onClick={() =>
                                void action(
                                  () =>
                                    editModeratedContent({
                                      data: {
                                        targetType: report.target_type,
                                        targetId: report.target_id,
                                        content: editedContent,
                                      },
                                    }),
                                  "Content edited",
                                ).then((saved) => {
                                  if (saved) setEditingReportId(null);
                                })
                              }
                            >
                              Save correction
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={busy}
                              onClick={() => setEditingReportId(null)}
                            >
                              Cancel
                            </Button>
                          </div>
                        </div>
                      )}

                      {report.status === "open" && (
                        <div className="mt-4 flex flex-wrap gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() =>
                              void action(
                                () =>
                                  resolveContentReport({
                                    data: { id: report.id, status: "resolved" },
                                  }),
                                "Report resolved",
                              )
                            }
                          >
                            <Check />
                            Resolve
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={busy}
                            onClick={() =>
                              void action(
                                () =>
                                  resolveContentReport({
                                    data: { id: report.id, status: "dismissed" },
                                  }),
                                "Report dismissed",
                              )
                            }
                          >
                            <X />
                            Dismiss
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            disabled={busy || !report.target}
                            onClick={() => {
                              setEditingReportId(report.id);
                              setEditedContent(report.target?.content ?? "");
                            }}
                          >
                            <Pencil />
                            Edit text
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            disabled={busy || !report.target}
                            onClick={() =>
                              void action(
                                () =>
                                  moderateContent({
                                    data: {
                                      targetType: report.target_type,
                                      targetId: report.target_id,
                                      action: hidden ? "restore" : "hide",
                                    },
                                  }),
                                hidden ? "Content restored" : "Content hidden",
                              )
                            }
                          >
                            {hidden ? <Eye /> : <EyeOff />}
                            {hidden ? "Restore" : "Hide content"}
                          </Button>
                          {(role === "admin" || report.target_type !== "thread") && (
                            <Button
                              type="button"
                              size="sm"
                              variant="destructive"
                              disabled={busy || !report.target}
                              onClick={() => {
                                if (window.confirm("Permanently delete this content?"))
                                  void action(
                                    () =>
                                      moderateContent({
                                        data: {
                                          targetType: report.target_type,
                                          targetId: report.target_id,
                                          action: "delete",
                                        },
                                      }),
                                    "Content deleted",
                                  );
                              }}
                            >
                              <Trash2 />
                              Delete
                            </Button>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })
              ) : (
                <p className="py-10 text-center text-sm text-muted-foreground">
                  The report queue is clear. Enjoy the quiet.
                </p>
              )}
            </div>
          </div>
        </section>

        <aside id="sanction-form" className="panel h-fit scroll-mt-24 p-6">
          <Gavel className="size-5 text-primary" />
          <h2 className="mt-3 font-display text-xl font-semibold">Warn, mute or ban</h2>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">
            Moderators can mute or ban members for 1–30 days; staff accounts, bans for good and
            lifting a sanction early are for administrators.
          </p>
          <form
            className="mt-5"
            onSubmit={(event) => {
              event.preventDefault();
              void action(
                () =>
                  issueUserSanction({
                    data: { userId, kind, reason, days: kind === "warning" ? null : days },
                  }),
                "Sanction recorded",
              ).then((recorded) => {
                if (recorded) {
                  setReason("");
                  setUserId("");
                }
              });
            }}
          >
            <label className="form-label">
              Member
              <select
                className="form-field"
                value={userId}
                onChange={(event) => setUserId(event.target.value)}
                required
              >
                <option value="">Choose a member</option>
                {data.profiles
                  .filter((profile) => profile.id !== user?.id)
                  .map((profile) => (
                    <option key={profile.id} value={profile.id}>
                      {profile.display_name} (@{profile.username})
                    </option>
                  ))}
              </select>
            </label>
            <label className="form-label mt-4 block">
              Action
              <select
                className="form-field"
                value={kind}
                onChange={(event) => setKind(event.target.value as typeof kind)}
              >
                <option value="warning">Warning</option>
                <option value="mute">Mute (can read, can't post)</option>
                <option value="ban">Ban (can't sign in)</option>
              </select>
              <span className="mt-1 block text-[0.7rem] font-normal normal-case leading-4 tracking-normal text-muted-foreground">
                {sanctionHelp[kind]}
              </span>
            </label>
            {kind !== "warning" && (
              <label className="form-label mt-4 block">
                How long
                <DurationSelect value={days} onChange={setDays} allowForever={role === "admin"} />
              </label>
            )}
            <label className="form-label mt-4 block">
              Reason
              <textarea
                className="form-field min-h-24"
                minLength={3}
                maxLength={500}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                required
              />
            </label>
            <Button className="mt-5 w-full" disabled={busy}>
              Record action
            </Button>
          </form>
          <div className="mt-6 border-t pt-5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Recent actions
            </h3>
            {data.sanctions.slice(0, 5).map((item) => {
              const member = data.profiles.find((profile) => profile.id === item.user_id);
              return (
                <div key={item.id} className="mt-3 text-xs">
                  <span className="font-bold text-primary">{sanctionLabel(item)}</span>
                  {member && (
                    <p className="mt-1 font-semibold">
                      {member.display_name} (@{member.username})
                    </p>
                  )}
                  <p className="mt-1 text-muted-foreground">{item.reason}</p>
                </div>
              );
            })}
          </div>
        </aside>
      </div>

      <MessageReports
        onSanction={(memberId) => {
          setUserId(memberId);
          document
            .getElementById("sanction-form")
            ?.scrollIntoView({ behavior: "smooth", block: "start" });
        }}
      />

      <BannedWords />
      <div id="polls" className="mt-8 scroll-mt-28">
        <PollManager staff />
      </div>
    </div>
  );
}

function BannedWords() {
  const { data: words = [], isLoading } = useQuery(bannedWordsQuery());
  const [word, setWord] = useState("");
  const [filter, setFilter] = useState("");
  const [showList, setShowList] = useState(false);
  const [busy, setBusy] = useState(false);
  const queryClient = useQueryClient();
  const router = useRouter();
  const matches = filter.trim()
    ? words.filter((item) => item.word.includes(filter.trim().toLowerCase()))
    : words;

  async function change(work: () => Promise<unknown>, message: string) {
    setBusy(true);
    try {
      await work();
      toast.success(message);
      await queryClient.invalidateQueries({ queryKey: ["banned-words"] });
      await router.invalidate();
      return true;
    } catch (error) {
      toast.error(errorMessage(error));
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel mt-8 p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Ban className="size-5 text-primary" />
            <h2 className="font-display text-xl font-semibold">Banned words</h2>
          </div>
          <p className="mt-2 max-w-2xl text-xs leading-5 text-muted-foreground">
            These words show up as **** in public posts, comments, forum threads and profiles.
            Moderators still see the original text in reports.{" "}
            {isLoading ? "" : `${words.length} words on the list.`}
          </p>
        </div>
        <form
          className="flex w-full max-w-sm items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void change(
              () => addBannedWord({ data: { word } }),
              `"${word.trim().toLowerCase()}" added`,
            ).then((added) => {
              if (added) setWord("");
            });
          }}
        >
          <label className="form-label flex-1">
            Add a word or phrase
            <input
              className="form-field"
              minLength={2}
              maxLength={60}
              value={word}
              onChange={(event) => setWord(event.target.value)}
              required
            />
          </label>
          <Button className="mb-0.5" disabled={busy}>
            <Plus />
            Add
          </Button>
        </form>
      </div>
      <div className="mt-5 border-t pt-5">
        {!showList ? (
          <Button type="button" variant="outline" size="sm" onClick={() => setShowList(true)}>
            <Eye />
            Show the list
          </Button>
        ) : (
          <>
            <div className="flex flex-wrap items-end gap-3">
              <label className="form-label w-full max-w-xs">
                Search
                <input
                  className="form-field"
                  value={filter}
                  onChange={(event) => setFilter(event.target.value)}
                  placeholder="Type to filter…"
                />
              </label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="mb-1"
                onClick={() => setShowList(false)}
              >
                <EyeOff />
                Hide the list
              </Button>
            </div>
            <ul className="mt-4 flex max-h-72 flex-wrap gap-2 overflow-y-auto">
              {matches.map((item) => (
                <li
                  key={item.id}
                  className="inline-flex items-center gap-1 rounded-full border bg-background/40 py-1 pl-3 pr-1 text-xs"
                >
                  {item.word}
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={`Remove ${item.word}`}
                    className="grid size-5 place-items-center rounded-full text-muted-foreground hover:bg-destructive/15 hover:text-destructive"
                    onClick={() =>
                      void change(
                        () => removeBannedWord({ data: { id: item.id } }),
                        `"${item.word}" removed`,
                      )
                    }
                  >
                    <X className="size-3" />
                  </button>
                </li>
              ))}
              {!matches.length && (
                <li className="text-sm text-muted-foreground">No matching words.</li>
              )}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
