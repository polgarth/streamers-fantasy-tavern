import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Clapperboard, Crown, ExternalLink, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Avatar } from "@/components/community/Avatar";
import { Button } from "@/components/ui/button";
import {
  adminCreatorsQuery,
  adminGrantPlan,
  adminPlansQuery,
  type AdminCreator,
} from "@/lib/admin-plans.functions";
import { assignUserRole } from "@/lib/moderation.functions";
import { deleteSharedContent } from "@/lib/shared-content.functions";
import { roleLabels, type AppRole } from "@/lib/permissions";
import { termLabels, type PremiumTerm } from "@/lib/premium";
import { platformLabels } from "@/lib/streaming";
import { errorMessage, formatDate } from "@/lib/format";

const rankChoices: AppRole[] = ["creator", "streamer", "user"];

/** Admin panel: everyone with the Content creator rank. */
export function AdminCreators() {
  const { data, isLoading } = useQuery(adminCreatorsQuery());
  const { data: plans } = useQuery(adminPlansQuery());
  return (
    <section id="creators" className="panel mt-8 scroll-mt-24 p-6">
      <h2 className="flex items-center gap-2 font-display text-xl font-semibold">
        <Clapperboard className="size-5 text-primary" />
        Content creators
        {data ? <span className="text-sm text-muted-foreground">({data.length})</span> : null}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Members with the Content creator rank: their channels, what they shared lately and their
        plan. They have the same tools as streamers.
      </p>
      {isLoading ? (
        <p className="mt-4 text-sm text-muted-foreground">Loading…</p>
      ) : !data?.length ? (
        <p className="mt-4 rounded-md border border-dashed p-4 text-sm text-muted-foreground">
          No content creators yet. Approve an application for Content creator, or change a
          member&apos;s rank in Members &amp; roles.
        </p>
      ) : (
        <ul className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {data.map((creator) => (
            <CreatorRow
              key={creator.id}
              creator={creator}
              plan={plans?.find((plan) => plan.userId === creator.id) ?? null}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function CreatorRow({
  creator,
  plan,
}: {
  creator: AdminCreator;
  plan: { term: PremiumTerm; endsAt: string | null } | null;
}) {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [term, setTerm] = useState<PremiumTerm>(12);

  async function run(work: () => Promise<unknown>, message: string, keys: string[][]) {
    setBusy(true);
    try {
      await work();
      toast.success(message);
      await Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="min-w-0 rounded-md border bg-background/40 p-4">
      <div className="flex min-w-0 flex-wrap items-center gap-3">
        <Avatar
          author={{
            display_name: creator.displayName,
            username: creator.username,
            avatar_url: creator.avatarUrl,
            role: "creator",
            is_live: creator.isLive,
          }}
          className="size-10 shrink-0"
        />
        <div className="min-w-0 flex-1 basis-40">
          <Link
            to="/members/$username"
            params={{ username: creator.username }}
            className="block truncate font-semibold hover:text-primary"
          >
            {creator.displayName}
          </Link>
          <p className="truncate text-xs text-muted-foreground">
            @{creator.username} · joined {formatDate(creator.joinedAt)}
            {creator.isLive ? " · live now" : ""}
          </p>
        </div>
        <select
          className="form-field mt-0 h-9 w-full py-0 text-xs sm:w-auto"
          value="creator"
          disabled={busy}
          aria-label={`Rank of ${creator.displayName}`}
          onChange={(event) => {
            const role = event.target.value as AppRole;
            if (!window.confirm(`Change ${creator.displayName}'s rank to ${roleLabels[role]}?`))
              return;
            void run(() => assignUserRole({ data: { userId: creator.id, role } }), "Rank changed", [
              ["admin-creators"],
              ["admin"],
            ]);
          }}
        >
          {rankChoices.map((role) => (
            <option key={role} value={role}>
              {roleLabels[role]}
            </option>
          ))}
        </select>
      </div>

      <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs">
        {creator.links.length ? (
          creator.links.map((link) => (
            <a
              key={link.url}
              href={link.url}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
            >
              {platformLabels[link.platform] ?? "Link"}
              <ExternalLink className="size-3" />
            </a>
          ))
        ) : (
          <span className="text-muted-foreground">No channels added</span>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
        <Crown className="size-3.5 text-primary" />
        {plan ? (
          <span>
            {termLabels[plan.term]} plan{" "}
            {plan.endsAt ? `until ${formatDate(plan.endsAt)}` : "for good"}
          </span>
        ) : (
          <>
            <span className="text-muted-foreground">No plan</span>
            <select
              className="form-field mt-0 h-8 w-auto py-0 text-xs"
              value={term}
              onChange={(event) => setTerm(Number(event.target.value) as PremiumTerm)}
              aria-label="Plan tier"
            >
              {([1, 3, 12] as PremiumTerm[]).map((item) => (
                <option key={item} value={item}>
                  {termLabels[item]}
                </option>
              ))}
            </select>
            <Button
              size="sm"
              variant="outline"
              className="h-8 px-2 text-xs"
              disabled={busy}
              onClick={() =>
                void run(
                  () => adminGrantPlan({ data: { userId: creator.id, term, duration: "forever" } }),
                  `${termLabels[term]} plan given for good`,
                  [["admin-plans"]],
                )
              }
            >
              Give for good
            </Button>
          </>
        )}
      </div>

      <p className="mt-3 text-xs font-bold uppercase tracking-wider text-foreground">
        Shared lately ({creator.sharedTotal})
      </p>
      {!creator.shared.length ? (
        <p className="mt-1 text-xs text-muted-foreground">Nothing shared yet.</p>
      ) : (
        <ul className="mt-1 grid gap-1">
          {creator.shared.map((item) => (
            <li key={item.id} className="flex min-w-0 items-center gap-2 text-sm">
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="min-w-0 flex-1 truncate hover:text-primary"
              >
                <span className="text-xs font-bold text-muted-foreground">
                  {platformLabels[item.platform] ?? "Link"}
                </span>{" "}
                {item.title}
              </a>
              <span className="shrink-0 text-xs text-muted-foreground">
                {formatDate(item.created_at)}
              </span>
              <button
                type="button"
                className="shrink-0 rounded p-1 text-muted-foreground hover:text-destructive"
                aria-label={`Remove "${item.title}"`}
                disabled={busy}
                onClick={() => {
                  if (!window.confirm(`Remove "${item.title}" from the Tavern?`)) return;
                  void run(() => deleteSharedContent({ data: { id: item.id } }), "Link removed", [
                    ["admin-creators"],
                    ["latest-content"],
                  ]);
                }}
              >
                <Trash2 className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
