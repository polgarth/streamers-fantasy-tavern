import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Heart, UserRound } from "lucide-react";
import { Avatar } from "@/components/community/Avatar";
import { DiscordIcon } from "@/components/community/DiscordIcon";
import { PageIntro } from "@/components/community/PageIntro";
import { Button } from "@/components/ui/button";
import { breadcrumbs, seo } from "@/lib/seo";
import { origin, supporters } from "@/lib/story";

export const Route = createFileRoute("/about")({
  head: () =>
    seo(
      "Our story",
      `How The Crystal Tavern began in ${origin.server}, the Discord community of ${origin.creator}, and the people who helped build it.`,
      {
        path: "/about",
        jsonLd: breadcrumbs([
          { name: "Home", path: "/" },
          { name: "Our story", path: "/about" },
        ]),
      },
    ),
  component: AboutPage,
});

function AboutPage() {
  return (
    <>
      <PageIntro
        eyebrow="Our story"
        title="Where the Tavern began"
        description={`The Crystal Tavern was born in ${origin.server}, the Discord community of ${origin.creator}. This page is our thank-you to the people who made it happen.`}
      />
      <div className="section-shell max-w-3xl pb-16">
        <section aria-labelledby="origin-title" className="panel mt-10 p-6 sm:p-8">
          <p className="eyebrow flex items-center gap-2">
            <Heart className="size-3.5 fill-current" />
            Where it started
          </p>
          <div className="mt-5 flex items-center gap-4">
            <Avatar
              author={{
                display_name: origin.creator,
                username: origin.creatorUsername,
                avatar_url: null,
                role: "streamer",
              }}
              className="size-16"
            />
            <div className="min-w-0">
              <h2 id="origin-title" className="font-editorial text-3xl font-bold">
                {origin.creator}
              </h2>
              <p className="text-sm text-muted-foreground">Creator of {origin.server}</p>
            </div>
          </div>
          <div className="mt-6 space-y-4 text-base leading-7 text-foreground/85">
            {origin.thanks.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>
          <div className="mt-7 flex flex-wrap gap-3">
            <Button asChild size="lg" className="font-editorial">
              <a href={origin.discordUrl} target="_blank" rel="noopener noreferrer">
                <DiscordIcon className="size-5" />
                Join {origin.server}
                <ArrowRight />
              </a>
            </Button>
            <Button asChild size="lg" variant="outline" className="bg-transparent">
              <Link to="/members/$username" params={{ username: origin.creatorUsername }}>
                <UserRound />
                Profile in the Tavern
              </Link>
            </Button>
          </div>
        </section>

        {supporters.length > 0 && (
          <section aria-labelledby="supporters-title" className="mt-12">
            <h2 id="supporters-title" className="font-editorial text-2xl font-bold">
              The people who pushed us
            </h2>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              {supporters.map((person) => (
                <article key={person.name} className="rounded-lg border bg-card/40 p-5">
                  <div className="flex items-center gap-3">
                    <Avatar
                      author={{
                        display_name: person.name,
                        username: person.username ?? person.name,
                        avatar_url: null,
                      }}
                      className="size-10"
                    />
                    <h3 className="font-editorial text-lg font-bold">
                      {person.username ? (
                        <Link
                          to="/members/$username"
                          params={{ username: person.username }}
                          className="hover:text-primary"
                        >
                          {person.name}
                        </Link>
                      ) : (
                        person.name
                      )}
                    </h3>
                  </div>
                  <p className="mt-3 text-sm leading-6 text-foreground/85">{person.description}</p>
                  {person.link && (
                    <a
                      href={person.link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
                    >
                      {person.link.label}
                      <ArrowRight className="size-3.5" />
                    </a>
                  )}
                </article>
              ))}
            </div>
          </section>
        )}
      </div>
    </>
  );
}
