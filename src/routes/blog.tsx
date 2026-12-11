import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { PenLine } from "lucide-react";
import { blogQuery } from "@/lib/content.functions";
import { absoluteUrl, breadcrumbs, organizationJsonLd, seo } from "@/lib/seo";
import { PostCard } from "@/components/community/PostCard";
import { PageIntro } from "@/components/community/PageIntro";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/blog")({
  loader: ({ context }) => context.queryClient.ensureQueryData(blogQuery()),
  head: () =>
    seo(
      "Final Fantasy & Zelda Blog: Guides, Lore and Stories",
      "Final Fantasy and Zelda guides, lore deep dives and stories written by the streamers who play them. New posts every week.",
      {
        path: "/blog",
        jsonLd: [
          {
            "@type": "Blog",
            name: "The Crystal Tavern chronicle",
            url: absoluteUrl("/blog"),
            publisher: organizationJsonLd,
          },
          breadcrumbs([
            { name: "Home", path: "/" },
            { name: "Blog", path: "/blog" },
          ]),
        ],
      },
    ),
  component: BlogPage,
});

function BlogPage() {
  const { data } = useSuspenseQuery(blogQuery());
  const [category, setCategory] = useState("all");
  const { role } = useAuth();
  const posts =
    category === "all" ? data.posts : data.posts.filter((post) => post.category?.slug === category);
  return (
    <>
      <PageIntro
        eyebrow="The Crystal Tavern chronicle"
        title="Stories from every realm"
        description="Deep dives, fond memories and field notes from fantasy adventures. Written by streamers and the people who journey with them."
        action={
          role === "streamer" || role === "creator" || role === "admin" ? (
            <Button asChild>
              <Link to="/studio">
                <PenLine />
                Write a story
              </Link>
            </Button>
          ) : undefined
        }
      />
      <section className="section-shell py-12 sm:py-16">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setCategory("all")}
            className={`rounded-full border px-4 py-2 text-xs font-bold uppercase tracking-wider ${category === "all" ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
          >
            All stories
          </button>
          {data.categories.map((item) => (
            <button
              type="button"
              key={item.id}
              onClick={() => setCategory(item.slug)}
              className={`rounded-full border px-4 py-2 text-xs font-bold uppercase tracking-wider ${category === item.slug ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              {item.name}
            </button>
          ))}
        </div>
        {posts.at(0) && (
          <div className="mt-10">
            <PostCard post={posts.at(0)!} featured />
          </div>
        )}
        <div className="mt-6 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {posts.slice(1).map((post) => (
            <PostCard key={post.id} post={post} />
          ))}
        </div>
        {posts.length === 0 && (
          <div className="panel mt-10 p-12 text-center text-muted-foreground">
            No stories in this archive yet.
          </div>
        )}
      </section>
    </>
  );
}
