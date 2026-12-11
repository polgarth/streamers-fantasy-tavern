import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useRouterState, type LinkProps } from "@tanstack/react-router";
import { ArrowRight, ChevronDown, Search, Sparkles, X } from "lucide-react";
import { z } from "zod";
import { PageIntro } from "@/components/community/PageIntro";
import { Button } from "@/components/ui/button";
import { helpTopics, searchHelp, tutorial, type HelpLink } from "@/lib/help";
import { breadcrumbs, seo } from "@/lib/seo";

export const Route = createFileRoute("/help")({
  validateSearch: z.object({ q: z.string().max(100).optional().catch(undefined) }),
  head: () =>
    seo(
      "Help and Q&A",
      "First steps on The Crystal Tavern and answers to common questions: cosmetics, following streamers, live notifications, becoming a streamer and more.",
      {
        path: "/help",
        jsonLd: [
          breadcrumbs([
            { name: "Home", path: "/" },
            { name: "Help", path: "/help" },
          ]),
          {
            "@type": "FAQPage",
            mainEntity: helpTopics.flatMap((topic) =>
              topic.entries.map((entry) => ({
                "@type": "Question",
                name: entry.question,
                acceptedAnswer: { "@type": "Answer", text: entry.answer.join(" ") },
              })),
            ),
          },
        ],
      },
    ),
  component: HelpPage,
});

function HelpLinkButton({
  link,
  variant = "outline",
}: {
  link: HelpLink;
  variant?: "outline" | "default";
}) {
  // Help links point at known routes; the data file keeps them as plain strings.
  const props = { to: link.to, search: link.search, hash: link.hash } as LinkProps;
  return (
    <Button asChild size="sm" variant={variant}>
      <Link {...props}>
        {link.label}
        <ArrowRight />
      </Link>
    </Button>
  );
}

function HelpPage() {
  const { q } = Route.useSearch();
  const [query, setQuery] = useState(q ?? "");
  const hash = useRouterState({ select: (state) => state.location.hash });
  const results = useMemo(() => searchHelp(query), [query]);
  const found = results.reduce((total, topic) => total + topic.entries.length, 0);
  const searching = query.trim().length > 0;

  // Opening /help#some-question scrolls to it; the <details> opens itself below.
  useEffect(() => {
    if (hash) document.getElementById(hash)?.scrollIntoView({ block: "start" });
  }, [hash]);

  return (
    <>
      <PageIntro
        eyebrow="Help"
        title="Find your way around the Tavern"
        description="A few first steps, then answers to the questions people ask most. Search by any word, like frame, notifications or streamer."
      />
      <div className="section-shell max-w-4xl pb-16">
        <section aria-labelledby="first-steps" className="mt-10">
          <p className="eyebrow flex items-center gap-2">
            <Sparkles className="size-3.5" />
            Quick tutorial
          </p>
          <h2 id="first-steps" className="display-title mt-3 text-3xl">
            First steps
          </h2>
          <ol className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {tutorial.map((step, index) => (
              <li key={step.title} className="panel flex flex-col p-5">
                <span className="flex size-8 items-center justify-center rounded-full border border-primary/50 font-display text-sm font-semibold text-primary">
                  {index + 1}
                </span>
                <h3 className="mt-3 font-display text-lg font-semibold">{step.title}</h3>
                <p className="mt-2 flex-1 text-sm leading-6 text-muted-foreground">{step.text}</p>
                <div className="mt-4">
                  <HelpLinkButton link={step.link} />
                </div>
              </li>
            ))}
            <li className="panel flex flex-col border-primary/40 bg-primary/5 p-5">
              <span className="eyebrow">Do you stream or make videos?</span>
              <h3 className="mt-3 font-display text-lg font-semibold">
                Become a streamer or creator
              </h3>
              <p className="mt-2 flex-1 text-sm leading-6 text-muted-foreground">
                Send a short application with your channels. With the Streamer or Content creator
                rank you get your own frame, the Streamer panel and live notifications for your
                followers.
              </p>
              <div className="mt-4">
                <HelpLinkButton
                  link={{ label: "Apply", to: "/streamers/apply" }}
                  variant="default"
                />
              </div>
            </li>
          </ol>
        </section>

        <section aria-labelledby="questions" className="mt-14">
          <h2 id="questions" className="display-title text-3xl">
            Questions and answers
          </h2>
          <div className="relative mt-5">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              aria-label="Search the questions"
              className="form-field !mt-0 h-12 pl-10 pr-10 text-base"
              placeholder="Search, e.g. frame, notifications, apply…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              maxLength={100}
            />
            {searching && (
              <button
                type="button"
                aria-label="Clear the search"
                className="absolute right-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
                onClick={() => setQuery("")}
              >
                <X className="size-4" />
              </button>
            )}
          </div>
          <p className="mt-2 text-xs text-muted-foreground" aria-live="polite">
            {searching
              ? found
                ? `${found} ${found === 1 ? "answer" : "answers"} found`
                : "No answers found"
              : "Every word you type must appear in the answer, in any order."}
          </p>

          {searching && !found ? (
            <div className="panel mt-6 p-6 text-sm leading-6 text-muted-foreground">
              Nothing matches "{query.trim()}". Try a shorter or different word, or ask on the{" "}
              <Link to="/forum" className="font-semibold text-primary hover:underline">
                forum
              </Link>
              .
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-1 gap-10">
              {results.map((topic) => (
                <div key={topic.id}>
                  <h3 className="eyebrow">{topic.title}</h3>
                  <div className="mt-3 grid grid-cols-1 gap-2">
                    {topic.entries.map((entry) => (
                      <details
                        key={`${entry.id}-${searching}`}
                        id={entry.id}
                        open={searching || hash === entry.id}
                        className="panel group scroll-mt-24 p-0"
                      >
                        <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 font-semibold [&::-webkit-details-marker]:hidden">
                          <span className="min-w-0">{entry.question}</span>
                          <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
                        </summary>
                        <div className="grid grid-cols-1 gap-3 border-t px-5 py-4 text-sm leading-6 text-foreground/85">
                          {entry.answer.map((paragraph) => (
                            <p key={paragraph}>{paragraph}</p>
                          ))}
                          {entry.links?.length ? (
                            <div className="flex flex-wrap gap-2 pt-1">
                              {entry.links.map((link) => (
                                <HelpLinkButton key={link.label + (link.hash ?? "")} link={link} />
                              ))}
                            </div>
                          ) : null}
                        </div>
                      </details>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
