import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { ArrowRight, Crown, Flame, Gem, MessageSquare, Radio } from "lucide-react";
import heroImage from "@/assets/crystal-tavern-kingdom.jpg";
import winterHeroImage from "@/assets/crystal-tavern-kingdom-winter.jpg";
import { homeQuery } from "@/lib/content.functions";
import { pollsQuery } from "@/lib/polls.functions";
import { PollBar, TavernPolls } from "@/components/community/Polls";
import { isSnowSeason } from "@/lib/snow";
import { absoluteUrl, organizationJsonLd, seo, siteName } from "@/lib/seo";
import { PostCard } from "@/components/community/PostCard";
import { Avatar } from "@/components/community/Avatar";
import { StreamPreview } from "@/components/community/StreamPreview";
import { LatestContent } from "@/components/community/SharedContent";
import { LegendBadge } from "@/components/community/LegendBadge";
import { StreamerFinder } from "@/components/community/StreamerFinder";
import { TagBadge } from "@/components/community/TagBadge";
import { Button } from "@/components/ui/button";
import { DiscordIcon } from "@/components/community/DiscordIcon";
import { origin } from "@/lib/story";

export const Route = createFileRoute("/")({
  loader: async ({ context }) => {
    const [, polls] = await Promise.all([
      context.queryClient.ensureQueryData(homeQuery()),
      // The page works without polls, so a problem with them never takes it down.
      context.queryClient.ensureQueryData(pollsQuery()).catch(() => undefined),
    ]);
    // Decided here so the server and the browser show the same picture, without a flash.
    return { winter: isSnowSeason(new Date()), polls };
  },
  head: () =>
    seo(
      "The Crystal Tavern: Final Fantasy & Zelda Streamers & Guides",
      "Final Fantasy and Zelda guides, lore, forums and live streamers in one place. Find fantasy streamers to watch and a community to play with.",
      {
        path: "/",
        jsonLd: [
          {
            "@type": "WebSite",
            name: siteName,
            url: absoluteUrl("/"),
            description: "Final Fantasy and Zelda guides, forums and live streamers.",
          },
          organizationJsonLd,
        ],
      },
    ),
  component: Index,
});

function Index() {
  const { data } = useSuspenseQuery(homeQuery());
  const { winter, polls: loadedPolls } = Route.useLoaderData();
  const { data: polls = [] } = useQuery({
    ...pollsQuery(),
    ...(loadedPolls ? { initialData: loadedPolls } : {}),
  });
  return (
    <>
      <section className="kingdom-hero relative flex items-center border-b">
        <img
          src={winter ? winterHeroImage : heroImage}
          alt={
            winter
              ? "A snowy mountain kingdom with a castle, waterfalls and Santa Claus with a sack of presents"
              : "A mountain kingdom with a castle, waterfalls and a cloaked adventurer"
          }
          width={1920}
          height={768}
          className="absolute inset-0 z-0 size-full object-cover object-center"
          fetchPriority="high"
        />
        <div className="kingdom-shade absolute inset-0 z-[1]" />
        <div className="section-shell relative z-10 py-12 sm:py-14">
          <div className="max-w-xl">
            <p className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-primary">
              <Gem className="size-3.5 text-crystal" />
              Stream · Play · Belong
            </p>
            <h1 className="font-editorial text-4xl font-bold leading-[1.08] text-foreground md:text-5xl">
              Where Fantasy
              <br />
              Streamers Gather
            </h1>
            <p className="mt-5 max-w-sm font-editorial text-lg leading-6 text-foreground/90">
              Blogs, forums and live streams for Final Fantasy, Zelda &amp; beyond.
            </p>
            <Button
              asChild
              size="lg"
              className="guild-button mt-7 h-14 w-full max-w-sm font-editorial text-xl font-bold"
            >
              <Link to="/live">
                <Radio className="size-5" />
                LIVE
                <ArrowRight className="size-5" />
              </Link>
            </Button>
            <p className="mt-5 flex max-w-sm flex-wrap items-center gap-x-2 gap-y-1 text-sm text-foreground/85">
              <DiscordIcon className="size-4 text-crystal" />
              <span>
                Born in{" "}
                <a
                  href={origin.discordUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-foreground underline-offset-4 hover:text-primary hover:underline"
                >
                  {origin.creator}'s Discord
                </a>
              </span>
              <span aria-hidden="true">·</span>
              <Link
                to="/about"
                className="font-semibold text-primary underline-offset-4 hover:underline"
              >
                Our story
              </Link>
            </p>
          </div>
        </div>
        <p className="absolute bottom-5 right-8 hidden text-right text-[0.6rem] font-semibold uppercase leading-4 tracking-[0.12em] text-foreground [text-shadow:0_0_3px_var(--background),0_0_8px_var(--background),0_0_14px_var(--background)] lg:block">
          Different worlds
          <br />
          Same community
        </p>
      </section>

      <section id="streams" className="scroll-mt-20 border-b">
        <div className="section-shell py-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <h2 className="font-editorial text-2xl font-bold">Live Now</h2>
              <span className="flex items-center gap-2 text-xs text-muted-foreground">
                <span
                  className={`size-1.5 rounded-full ${data.live.length ? "bg-destructive" : "bg-crystal"}`}
                />
                {data.live.length
                  ? "Fantasy games. Amazing people. Live right now."
                  : "The next adventure is just around the corner."}
              </span>
            </div>
            {data.live.length === 0 && (
              <Button asChild variant="link" className="h-auto p-0 text-xs text-primary">
                <Link to="/profile">
                  Your stream <ArrowRight className="size-3.5" />
                </Link>
              </Button>
            )}
          </div>
          {data.live.length > 0 ? (
            <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {data.live.map((profile) => (
                <article key={profile.id} className="overflow-hidden rounded-md border bg-card/40">
                  <StreamPreview profile={profile} />
                  <div className="flex items-center gap-3 p-3">
                    <Avatar author={profile} className="size-8" />
                    <div className="min-w-0">
                      <Link
                        to="/members/$username"
                        params={{ username: profile.username }}
                        className="block truncate text-sm font-semibold hover:text-primary"
                      >
                        {profile.display_name}
                      </Link>
                      <a
                        href={profile.stream_url ?? undefined}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-muted-foreground hover:text-primary"
                      >
                        Watch stream →
                      </a>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-border/60 pt-4">
              <div className="flex items-center gap-3">
                <Radio className="size-5 text-crystal" />
                <p className="text-sm text-muted-foreground">
                  No guild members are live right now.
                </p>
              </div>
              <Button
                asChild
                variant="outline"
                size="sm"
                className="border-primary/40 bg-transparent text-primary"
              >
                <Link to="/auth" search={{ mode: "signup" }}>
                  Join the fellowship <ArrowRight />
                </Link>
              </Button>
            </div>
          )}
        </div>
      </section>

      <PollBar polls={polls} />
      <StreamerFinder tags={data.tags} />
      <TavernPolls polls={polls} />

      {data.featured.length > 0 && (
        <section aria-labelledby="featured-title" className="border-b">
          <div className="section-shell py-7">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <h2
                id="featured-title"
                className="flex items-center gap-2 font-editorial text-2xl font-bold"
              >
                <Crown className="size-5 text-amber-300" />
                Featured streamers
              </h2>
              <span className="text-xs text-muted-foreground">
                Legends of the Tavern. Say hello, follow them, catch them live.
              </span>
            </div>
            <ul className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {data.featured.map((profile) => (
                <li
                  key={profile.id}
                  className="featured-card relative flex flex-col items-center rounded-md border bg-card/40 px-4 pb-4 pt-6 text-center"
                >
                  {profile.is_live && (
                    <span className="absolute left-2 top-2 rounded-sm bg-destructive px-2 py-0.5 text-[0.65rem] font-bold text-destructive-foreground">
                      LIVE
                    </span>
                  )}
                  <Avatar author={profile} sparkle className="size-16 text-lg" />
                  <Link
                    to="/members/$username"
                    params={{ username: profile.username }}
                    className="mt-4 block max-w-full truncate text-sm font-semibold hover:text-primary"
                  >
                    {profile.display_name}
                  </Link>
                  <div className="mt-1.5 flex flex-wrap justify-center gap-1.5">
                    <TagBadge tag={profile.shown_tag} />
                    <LegendBadge on={profile.legend} />
                  </div>
                  {profile.bio && (
                    <p className="mt-2 line-clamp-2 text-xs leading-5 text-muted-foreground">
                      {profile.bio}
                    </p>
                  )}
                  {profile.is_live && profile.stream_url ? (
                    <a
                      href={profile.stream_url}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-auto pt-3 text-xs font-semibold text-primary hover:underline"
                    >
                      Watch stream →
                    </a>
                  ) : (
                    <Link
                      to="/members/$username"
                      params={{ username: profile.username }}
                      className="mt-auto pt-3 text-xs text-muted-foreground hover:text-primary"
                    >
                      View profile →
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <div className="border-b empty:hidden">
        <LatestContent title="New from our creators" className="section-shell py-7" />
      </div>

      <section className="section-shell grid gap-8 py-7 lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)] lg:gap-7">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-editorial text-2xl font-bold">Latest from the Blog</h2>
            <Link
              to="/blog"
              className="inline-flex items-center gap-2 text-xs text-muted-foreground underline underline-offset-4 hover:text-primary"
            >
              View all blog posts <ArrowRight className="size-3.5" />
            </Link>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {data.posts.map((post) => (
              <PostCard key={post.id} post={post} compact />
            ))}
          </div>
        </div>
        <aside className="min-w-0 border-t pt-6 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-editorial text-xl font-bold">
              <Flame className="size-5 text-destructive" />
              Hot Forum Threads
            </h2>
            <Link
              to="/forum"
              className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground hover:text-primary"
            >
              View all <ArrowRight className="size-3" />
            </Link>
          </div>
          <div className="mt-2">
            {data.threads.map((thread) => (
              <article
                key={thread.id}
                className="flex items-start gap-3 border-b border-border/50 py-4 last:border-0"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-full border border-crystal/30 bg-crystal/10">
                  <Gem className="size-4 text-crystal" />
                </span>
                <div className="min-w-0 flex-1">
                  <Link
                    to="/forum/$slug"
                    params={{ slug: thread.slug }}
                    className="block text-sm font-medium leading-5 hover:text-primary"
                  >
                    {thread.title}
                  </Link>
                  <p className="mt-1 text-[0.65rem] text-muted-foreground">
                    {thread.category?.name}
                  </p>
                </div>
                <span className="flex shrink-0 items-center gap-1 pt-1 text-xs text-muted-foreground">
                  <MessageSquare className="size-3.5" />
                  {thread.replies?.[0]?.count ?? 0}
                </span>
              </article>
            ))}
          </div>
        </aside>
      </section>
    </>
  );
}
