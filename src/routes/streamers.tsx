import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ExternalLink, Radio, Search, Sparkles, Users, BadgeCheck } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/community/Avatar";
import { LegendBadge } from "@/components/community/LegendBadge";
import { PageIntro } from "@/components/community/PageIntro";
import { TagBadge } from "@/components/community/TagBadge";
import { RoleBadge } from "@/components/community/RoleBadge";
import { FollowStreamerButton } from "@/components/community/Tags";
import { streamersQuery } from "@/lib/content.functions";
import type { Profile } from "@/lib/community-types";
import { breadcrumbs, seo } from "@/lib/seo";
import { can } from "@/lib/permissions";
import { platformLabels, isVerifiedLink } from "@/lib/streaming";

export const Route = createFileRoute("/streamers")({
  loader: ({ context }) => context.queryClient.ensureQueryData(streamersQuery()),
  head: () =>
    seo(
      "Final Fantasy & Zelda Streamers and Creators",
      "Meet the Final Fantasy, Zelda and fantasy RPG streamers and content creators of The Crystal Tavern. Read about them, find their channels and follow the ones you like.",
      {
        path: "/streamers",
        jsonLd: breadcrumbs([
          { name: "Home", path: "/" },
          { name: "Streamers", path: "/streamers" },
        ]),
      },
    ),
  component: StreamersPage,
});

function StreamersPage() {
  const { data } = useSuspenseQuery(streamersQuery());
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState<Kind>("all");
  const hasCreators = data.streamers.some((person) => person.role === "creator");
  const shown = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const ofKind = data.streamers.filter(
      (person) => kind === "all" || (kind === "creator") === (person.role === "creator"),
    );
    if (!needle) return ofKind;
    return ofKind.filter((person) =>
      [person.display_name, person.username, person.tag?.name ?? "", person.bio ?? ""].some(
        (text) => text.toLowerCase().includes(needle),
      ),
    );
  }, [data.streamers, search, kind]);
  const live = data.streamers.filter((person) => person.is_live).length;
  const { role } = useAuth();

  return (
    <>
      <PageIntro
        eyebrow="Streamers"
        title="Meet our streamers"
        description="Every streamer and content creator in the Tavern in one place. Follow the ones you like to see them in your profile, wear their tag and hear when they go live."
        action={
          <div className="flex flex-col items-start gap-4 md:items-end">
            <div className="flex gap-6 text-sm text-muted-foreground">
              <span className="flex items-center gap-2">
                <Users className="size-4 text-primary" />
                <strong className="tabular-nums text-foreground">
                  {data.streamers.length}
                </strong>{" "}
                streamers
              </span>
              {live > 0 && (
                <Link to="/live" className="flex items-center gap-2 hover:text-primary">
                  <Radio className="size-4 animate-pulse text-destructive" />
                  <strong className="tabular-nums text-foreground">{live}</strong> live now
                </Link>
              )}
            </div>
            {!can(role, "stream_live") && (
              <Button asChild>
                <Link to="/streamers/apply">
                  <Sparkles />
                  Become a streamer or creator
                </Link>
              </Button>
            )}
          </div>
        }
      />
      <div className="section-shell py-10 sm:py-12">
        {hasCreators && (
          <div className="mb-6 flex flex-wrap gap-2" role="group" aria-label="Show">
            {kinds.map((item) => (
              <Button
                key={item.kind}
                size="sm"
                variant={kind === item.kind ? "default" : "outline"}
                aria-pressed={kind === item.kind}
                onClick={() => setKind(item.kind)}
              >
                {item.label}
              </Button>
            ))}
          </div>
        )}
        {data.streamers.length > 6 && (
          <label className="relative mb-8 block max-w-sm">
            <span className="sr-only">Search streamers</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              className="form-field mt-0 pl-9"
              placeholder="Search by name, tag or description"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
        )}
        {!data.streamers.length ? (
          <p className="rounded-md border border-dashed p-6 text-sm text-muted-foreground">
            No streamers yet. Check back soon.
          </p>
        ) : !shown.length ? (
          <p className="text-sm text-muted-foreground">
            {search ? `No one matches "${search}".` : "No one here yet."}
          </p>
        ) : (
          <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((person) => (
              <li key={person.id} className="min-w-0">
                <StreamerCard person={person} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

type Kind = "all" | "streamer" | "creator";
const kinds: { kind: Kind; label: string }[] = [
  { kind: "all", label: "Everyone" },
  { kind: "streamer", label: "Streamers" },
  { kind: "creator", label: "Content creators" },
];

function StreamerCard({ person }: { person: Profile }) {
  const links = person.stream_links ?? [];
  return (
    <article className="flex h-full min-w-0 flex-col rounded-lg border bg-card/40 p-4 transition-colors hover:border-primary/40 sm:p-5">
      <div className="flex items-center gap-3 sm:gap-4">
        {/* Room for an avatar frame, which reaches past the avatar's edge. */}
        <span className="grid size-20 shrink-0 place-items-center sm:size-24">
          <Avatar author={person} sparkle className="size-12 text-base sm:size-14 sm:text-lg" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="min-w-0 max-w-full font-editorial text-lg font-bold leading-tight [overflow-wrap:anywhere] sm:text-xl">
              <Link
                to="/members/$username"
                params={{ username: person.username }}
                className="hover:text-primary"
              >
                {person.display_name}
              </Link>
            </h2>
            <LegendBadge on={person.legend} />
          </div>
          <p className="truncate text-xs text-muted-foreground">@{person.username}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {person.is_live && (
              <a
                href={person.stream_url ?? undefined}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-full bg-destructive/15 px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-wider text-destructive hover:bg-destructive/25"
              >
                <Radio className="size-3" />
                Live · watch
              </a>
            )}
            {person.role === "creator" && <RoleBadge role="creator" />}
            {person.tag && <TagBadge tag={person.tag} className="text-xs" />}
          </div>
        </div>
      </div>
      <p className="mt-4 line-clamp-4 flex-1 break-words text-sm leading-6 text-foreground/80">
        {person.bio || (
          <span className="text-muted-foreground">
            This streamer hasn't written a description yet.
          </span>
        )}
      </p>
      {links.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {links.map((link) => (
            <a
              key={link.id}
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-bold text-primary hover:underline"
            >
              {platformLabels[link.platform]}
              {isVerifiedLink(link.url, person.twitch) && (
                <BadgeCheck
                  className="size-3 text-crystal"
                  aria-label="Verified: connected to this Tavern account"
                />
              )}
              <ExternalLink className="size-3" />
            </a>
          ))}
        </div>
      )}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
        <Link
          to="/members/$username"
          params={{ username: person.username }}
          className="text-sm font-semibold text-muted-foreground hover:text-primary"
        >
          View profile
        </Link>
        <FollowStreamerButton streamer={person} compact />
      </div>
    </article>
  );
}
