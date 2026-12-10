import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowRight, Gem, MessageSquare, Radio } from "lucide-react";
import { gameHubQuery } from "@/lib/content.functions";
import { findGameHub, gameHubs } from "@/lib/games";
import { absoluteUrl, breadcrumbs, seo } from "@/lib/seo";
import { PostCard } from "@/components/community/PostCard";
import { ThreadRow } from "@/components/community/ThreadRow";
import { Avatar } from "@/components/community/Avatar";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/games/$slug")({
  loader: async ({ context, params }) => {
    if (!findGameHub(params.slug)) throw notFound();
    return context.queryClient.ensureQueryData(gameHubQuery(params.slug));
  },
  head: ({ match }) => {
    const loaderData = match.loaderData;
    const hub = findGameHub(match.params.slug);
    if (!hub)
      return seo("Game not found", "This game hub doesn't exist on The Crystal Tavern.", {
        noindex: true,
      });
    const path = `/games/${hub.slug}`;
    return seo(hub.title, hub.description, {
      path,
      jsonLd: [
        {
          "@type": "CollectionPage",
          name: hub.title,
          description: hub.description,
          url: absoluteUrl(path),
          about: { "@type": "VideoGameSeries", name: hub.name },
          mainEntity: {
            "@type": "ItemList",
            itemListElement: (loaderData?.posts ?? []).map((post, index) => ({
              "@type": "ListItem",
              position: index + 1,
              url: absoluteUrl(`/blog/${post.slug}`),
              name: post.title,
            })),
          },
        },
        breadcrumbs([
          { name: "Home", path: "/" },
          { name: hub.name, path },
        ]),
      ],
    });
  },
  component: GameHubPage,
});

function GameHubPage() {
  const { slug } = Route.useParams();
  const hub = findGameHub(slug)!;
  const { data } = useSuspenseQuery(gameHubQuery(slug));
  const others = gameHubs.filter((item) => item.slug !== hub.slug);
  return (
    <>
      <section className="border-b bg-card/30">
        <div className="section-shell py-14 sm:py-16">
          <nav aria-label="Breadcrumb" className="text-xs text-muted-foreground">
            <Link to="/" className="hover:text-primary">
              Home
            </Link>
            <span className="mx-2">/</span>
            <span>{hub.name}</span>
          </nav>
          <h1 className="display-title mt-5 max-w-3xl text-4xl leading-tight sm:text-5xl">
            {hub.heading}
          </h1>
          <div className="mt-6 grid max-w-3xl gap-4 text-base leading-7 text-foreground/85">
            {hub.intro.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>
          <ul className="mt-7 flex flex-wrap gap-2" aria-label={`Popular ${hub.name} topics`}>
            {hub.topics.map((topic) => (
              <li
                key={topic}
                className="rounded-full border border-primary/30 px-3 py-1.5 text-xs text-foreground/85"
              >
                {topic}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="section-shell py-12">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="display-title text-3xl">Latest {hub.shortName} stories</h2>
          <Link
            to="/blog"
            className="inline-flex items-center gap-2 text-xs text-muted-foreground underline underline-offset-4 hover:text-primary"
          >
            All blog posts <ArrowRight className="size-3.5" />
          </Link>
        </div>
        {data.posts.length ? (
          <div className="mt-6 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {data.posts.map((post) => (
              <PostCard key={post.id} post={post} />
            ))}
          </div>
        ) : (
          <p className="panel mt-6 p-8 text-sm text-muted-foreground">
            The first {hub.shortName} stories are being written. Streamers can publish one from the
            creator studio.
          </p>
        )}
      </section>

      <section className="section-shell grid gap-8 pb-16 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="display-title flex items-center gap-2 text-2xl">
              <MessageSquare className="size-5 text-primary" />
              {hub.shortName} discussions
            </h2>
            <Link
              to="/forum"
              className="text-xs text-muted-foreground underline underline-offset-4 hover:text-primary"
            >
              Open the forum
            </Link>
          </div>
          <div className="panel mt-4 px-6">
            {data.threads.length ? (
              data.threads.map((thread) => <ThreadRow key={thread.id} thread={thread} />)
            ) : (
              <p className="py-8 text-sm text-muted-foreground">
                No {hub.shortName} threads yet. Ask a question or share a tip to start one.
              </p>
            )}
          </div>
        </div>
        <aside className="min-w-0 grid h-fit gap-6">
          <div className="panel p-6">
            <h2 className="flex items-center gap-2 font-editorial text-xl font-bold">
              <Radio className="size-5 text-destructive" />
              Live now
            </h2>
            {data.live.length ? (
              <ul className="mt-4 grid gap-3">
                {data.live.map((profile) => (
                  <li key={profile.id} className="flex items-center gap-3">
                    <Avatar author={profile} className="size-9" />
                    <Link
                      to="/members/$username"
                      params={{ username: profile.username }}
                      className="min-w-0 truncate text-sm font-semibold hover:text-primary"
                    >
                      {profile.display_name}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-muted-foreground">Nobody is live right now.</p>
            )}
            <Button asChild variant="outline" size="sm" className="mt-5">
              <Link to="/live">
                See all streams <ArrowRight />
              </Link>
            </Button>
          </div>
          <div className="panel p-6">
            <h2 className="font-editorial text-xl font-bold">More realms</h2>
            <ul className="mt-3 grid gap-2">
              {others.map((item) => (
                <li key={item.slug}>
                  <Link
                    to="/games/$slug"
                    params={{ slug: item.slug }}
                    className="inline-flex items-center gap-2 text-sm hover:text-primary"
                  >
                    <Gem className="size-4 text-crystal" />
                    {item.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </section>
    </>
  );
}
