import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMarkSeen } from "@/hooks/use-mark-seen";
import { Lock } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth-provider";
import { TitleFlag } from "@/components/community/TitleFlag";
import { myTitlesQuery, showTitle, type MyTitle } from "@/lib/frames.functions";
import { errorMessage } from "@/lib/format";
import { cn } from "@/lib/utils";

const groups = [
  {
    kind: "forum",
    heading: "Forum titles",
    unit: "forum posts",
    hint: "Threads and replies you write on the forum.",
  },
  {
    kind: "blog",
    heading: "Blog titles",
    unit: "blog posts",
    hint: "Stories you publish on the blog.",
  },
] as const;

/** Profile → Cosmetics → Titles: every title, the ones earned, and which one to show. */
export function MyTitles() {
  const { profile, refresh } = useAuth();
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery(myTitlesQuery());
  useMarkSeen("titles", Boolean(data?.titles.some((title) => !title.seen)));

  async function choose(titleId: string | null) {
    try {
      await showTitle({ data: { titleId } });
      toast.success(titleId ? "Title shown under your avatar" : "No title shown");
      await Promise.all([queryClient.invalidateQueries({ queryKey: ["my-titles"] }), refresh()]);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  if (isLoading || !data)
    return <p className="text-sm text-muted-foreground">Loading your titles…</p>;
  const frame = profile?.frame?.frame ?? null;
  const progressOf = (kind: MyTitle["kind"]) =>
    kind === "forum" ? data.forumPosts : data.blogPosts;

  return (
    <div className="grid gap-8" role="radiogroup" aria-label="Title you show">
      <p className="text-sm leading-6 text-muted-foreground">
        Titles are earned automatically as you write, and you keep them for good. The one you choose
        is shown on a flag under your avatar.
        {data.canShowAny && " As an administrator you can show any title, earned or not."}
      </p>
      <label
        className={cn(
          "flex w-fit cursor-pointer items-center gap-3 rounded-md border px-4 py-2.5 text-sm",
          !data.shownId && "border-primary bg-primary/5",
        )}
      >
        <input
          type="radio"
          name="shown-title"
          className="accent-primary"
          checked={!data.shownId}
          onChange={() => void choose(null)}
        />
        Don't show a title
      </label>
      {groups.map((group) => (
        <section key={group.kind}>
          <h3 className="font-display text-lg font-semibold">{group.heading}</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            {group.hint} You have {progressOf(group.kind)}.
          </p>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data.titles
              .filter((title) => title.kind === group.kind)
              .map((title) => {
                const earned = title.obtainedAt !== null;
                const usable = earned || data.canShowAny;
                const have = progressOf(title.kind);
                const shown = data.shownId === title.id;
                return (
                  <li key={title.id}>
                    <label
                      className={cn(
                        "relative flex h-full flex-col gap-3 rounded-lg border p-4 transition-colors",
                        usable ? "cursor-pointer hover:border-primary/60" : "opacity-70",
                        shown && "border-primary bg-primary/5",
                      )}
                    >
                      {earned && !title.seen && (
                        <span className="absolute right-3 top-3 inline-flex items-center gap-1.5 text-xs font-semibold text-red-400">
                          <span className="new-dot" />
                          New
                        </span>
                      )}
                      <input
                        type="radio"
                        name="shown-title"
                        className="sr-only"
                        checked={shown}
                        disabled={!usable}
                        onChange={() => void choose(title.id)}
                      />
                      <span className="grid h-10 place-items-center">
                        {usable ? (
                          <TitleFlag title={title.name} frame={frame} size="lg" />
                        ) : (
                          <span className="inline-flex items-center gap-2 font-display text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                            <Lock className="size-3.5" />
                            {title.name}
                          </span>
                        )}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {title.threshold} {group.unit}
                        {earned ? "" : ` · ${Math.min(have, title.threshold)} / ${title.threshold}`}
                      </span>
                      {!earned && (
                        <span className="h-1 overflow-hidden rounded-full bg-secondary">
                          <span
                            className="block h-full rounded-full bg-primary"
                            style={{ width: `${Math.min(100, (have / title.threshold) * 100)}%` }}
                          />
                        </span>
                      )}
                      {shown && <span className="text-xs font-semibold text-primary">Shown</span>}
                    </label>
                  </li>
                );
              })}
          </ul>
        </section>
      ))}
    </div>
  );
}
