import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { z } from "zod";
import { ExternalLink, Radio, Search, Sparkles, Users, BadgeCheck, X } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/community/Avatar";
import { LegendBadge } from "@/components/community/LegendBadge";
import { PageIntro } from "@/components/community/PageIntro";
import { TagBadge } from "@/components/community/TagBadge";
import { RoleBadge } from "@/components/community/RoleBadge";
import { SearchTagLinks, searchTagClass } from "@/components/community/SearchTags";
import { FollowStreamerButton } from "@/components/community/Tags";
import { streamersQuery } from "@/lib/content.functions";
import type { Profile } from "@/lib/community-types";
import { breadcrumbs, seo } from "@/lib/seo";
import { can } from "@/lib/permissions";
import { platformLabels, isVerifiedLink } from "@/lib/streaming";
import { countTags, findPeople, tagKey, tagMatches } from "@/lib/search-tags";
import { cn } from "@/lib/utils";

// Numbers are fine too: ?q=2077 arrives as a number.
const text = z
  .union([z.string(), z.number()])
  .transform((value) => String(value).slice(0, 100))
  .optional()
  .catch(undefined);

export const Route = createFileRoute("/streamers")({
  // ?q=typed words &tag=ffviii,cozy (chosen tags), so a search can be shared as a link.
  validateSearch: z.object({ q: text, tag: text }),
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
  const { q = "", tag = "" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const [search, setSearch] = useState(q);
  const [kind, setKind] = useState<Kind>("all");
  // Follow the address when it changes by itself (back button, a tag link), not while typing.
  const typed = useRef(q);
  useEffect(() => {
    if (q === typed.current) return;
    typed.current = q;
    setSearch(q);
  }, [q]);
  const chosen = useMemo(() => [...new Set(tag.split(",").map(tagKey).filter(Boolean))], [tag]);
  const hasCreators = data.streamers.some((person) => person.role === "creator");

  function show(next: { search?: string; tags?: string[] }) {
    const words = next.search ?? search;
    const tags = next.tags ?? chosen;
    typed.current = words;
    setSearch(words);
    void navigate({
      search: {
        q: words.trim() ? words : undefined,
        tag: tags.length ? tags.join(",") : undefined,
      },
      replace: true,
      resetScroll: false,
    });
  }

  const { shown, chosenTags, offered } = useMemo(() => {
    const ofKind = data.streamers.filter(
      (person) => kind === "all" || (kind === "creator") === (person.role === "creator"),
    );
    const everyTag = countTags(data.streamers);
    const withTags = findPeople(ofKind, "", chosen);
    const others = countTags(withTags).filter((item) => !chosen.includes(item.key));
    const fitting = search.trim()
      ? others.filter((item) => tagMatches(item.label, search))
      : others;
    return {
      shown: findPeople(ofKind, search, chosen),
      chosenTags: chosen.map((key) => ({
        key,
        label: everyTag.find((item) => item.key === key)?.label ?? key,
      })),
      offered: (fitting.length ? fitting : others).slice(0, 16),
    };
  }, [data.streamers, search, kind, chosen]);
  const filtered = Boolean(search.trim() || chosen.length);
  const live = data.streamers.filter((person) => person.is_live).length;
  const { role } = useAuth();

  return (
    <>
      <PageIntro
        eyebrow="Streamers"
        title="Meet our streamers"
        description="Every streamer and content creator in the Tavern in one place. Search by game, style or name, then follow the ones you like to hear when they go live."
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
        <div className="mb-8 grid grid-cols-1 gap-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <label className="relative block min-w-0 flex-1 sm:max-w-xl">
              <span className="sr-only">Search streamers by game, style or name</span>
              <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
              <input
                type="search"
                className="form-field mt-0 h-12 pl-12 text-base"
                placeholder="Search by game, style or name"
                maxLength={100}
                value={search}
                onChange={(event) => show({ search: event.target.value })}
              />
            </label>
            {hasCreators && (
              <div className="flex flex-wrap gap-2" role="group" aria-label="Show">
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
          </div>
          {(chosenTags.length > 0 || offered.length > 0) && (
            <div className="flex min-w-0 flex-wrap gap-2" role="group" aria-label="Filter by tag">
              {chosenTags.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  aria-pressed="true"
                  className={cn(
                    searchTagClass,
                    "min-h-8 cursor-pointer border-primary bg-primary text-primary-foreground hover:text-primary-foreground",
                  )}
                  onClick={() => show({ tags: chosen.filter((key) => key !== item.key) })}
                >
                  <span className="truncate">#{item.label}</span>
                  <X className="size-3.5 shrink-0" />
                </button>
              ))}
              {offered.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  aria-pressed="false"
                  className={cn(searchTagClass, "min-h-8 cursor-pointer")}
                  onClick={() =>
                    show({
                      tags: [...chosen, item.key],
                      // The tag replaces the words that led to it.
                      search: tagMatches(item.label, search) ? "" : search,
                    })
                  }
                >
                  <span className="truncate">#{item.label}</span>
                  <span className="tabular-nums text-muted-foreground">{item.count}</span>
                </button>
              ))}
            </div>
          )}
          {filtered && (
            <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
              <span role="status">
                {shown.length} {shown.length === 1 ? "match" : "matches"}
              </span>
              <button
                type="button"
                className="cursor-pointer font-semibold text-primary hover:underline"
                onClick={() => show({ search: "", tags: [] })}
              >
                Clear search
              </button>
            </p>
          )}
        </div>
        {!data.streamers.length ? (
          <p className="rounded-md border border-dashed p-6 text-sm text-muted-foreground">
            No streamers yet. Check back soon.
          </p>
        ) : !shown.length ? (
          <p className="text-sm text-muted-foreground">
            {filtered
              ? "No one matches this search. Try another game, style or name."
              : "No one here yet."}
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
      <SearchTagLinks tags={person.search_tags} className="mt-4" />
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
