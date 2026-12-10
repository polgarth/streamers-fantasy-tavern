import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Plus, Search } from "lucide-react";
import { forumQuery } from "@/lib/content.functions";
import { breadcrumbs, seo } from "@/lib/seo";
import { PageIntro } from "@/components/community/PageIntro";
import { ThreadRow } from "@/components/community/ThreadRow";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/components/auth-provider";

export const Route = createFileRoute("/forum")({
  loader: ({ context }) => context.queryClient.ensureQueryData(forumQuery()),
  head: () =>
    seo(
      "Final Fantasy & Zelda Forum",
      "Ask questions, share Final Fantasy and Zelda tips and lore, find a party or meet fellow streamers in the Crystal Tavern community forum.",
      {
        path: "/forum",
        jsonLd: breadcrumbs([
          { name: "Home", path: "/" },
          { name: "Forum", path: "/forum" },
        ]),
      },
    ),
  component: ForumPage,
});

function ForumPage() {
  const { data } = useSuspenseQuery(forumQuery());
  const [category, setCategory] = useState("all");
  const [search, setSearch] = useState("");
  const { user } = useAuth();
  const threads = data.threads.filter(
    (thread) =>
      (category === "all" || thread.category?.slug === category) &&
      `${thread.title} ${thread.body}`.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <>
      <PageIntro
        eyebrow="The adventurer's tavern"
        title="Pull up a chair"
        description="Trade theories, find your next party and meet the people behind the streams. Every great fellowship starts with a conversation."
        action={
          user ? (
            <Button asChild>
              <Link to="/new-thread">
                <Plus />
                Start a discussion
              </Link>
            </Button>
          ) : (
            <Button asChild>
              <Link to="/auth">Sign in to post</Link>
            </Button>
          )
        }
      />
      <section className="section-shell grid gap-8 py-12 lg:grid-cols-[16rem_1fr] lg:py-16">
        <aside>
          <div className="relative">
            <Search className="absolute left-3 top-3 size-4 text-muted-foreground" />
            <input
              aria-label="Search discussions"
              className="form-field !mt-0 pl-9"
              placeholder="Search discussions…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <div className="mt-6 grid gap-1">
            <button
              type="button"
              onClick={() => setCategory("all")}
              className={`rounded-md px-3 py-2.5 text-left text-sm ${category === "all" ? "bg-primary/10 font-bold text-primary" : "text-muted-foreground hover:bg-muted"}`}
            >
              All discussions
            </button>
            {data.categories.map((item) => (
              <button
                type="button"
                key={item.id}
                onClick={() => setCategory(item.slug)}
                className={`rounded-md px-3 py-2.5 text-left text-sm ${category === item.slug ? "bg-primary/10 font-bold text-primary" : "text-muted-foreground hover:bg-muted"}`}
              >
                {item.name}
                <span className="mt-1 block text-xs font-normal leading-5 text-muted-foreground">
                  {item.description}
                </span>
              </button>
            ))}
          </div>
        </aside>
        <div className="panel px-6">
          <div className="flex items-center justify-between border-b py-4">
            <span className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
              {threads.length} discussions
            </span>
          </div>
          {threads.map((thread) => (
            <ThreadRow key={thread.id} thread={thread} />
          ))}
          {threads.length === 0 && (
            <p className="py-16 text-center text-sm text-muted-foreground">
              No discussions match your search. Start a new one.
            </p>
          )}
        </div>
      </section>
    </>
  );
}
