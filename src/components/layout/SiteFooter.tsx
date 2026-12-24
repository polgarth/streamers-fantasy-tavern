import { Link } from "@tanstack/react-router";
import { openCookieSettings } from "@/lib/consent";
import { Gem, MessagesSquare, Radio, ScrollText } from "lucide-react";
import { gameHubs } from "@/lib/games";
import { setSnow, useSnow } from "@/lib/snow";
import { origin } from "@/lib/story";
import { DiscordIcon } from "@/components/community/DiscordIcon";

export function SiteFooter() {
  const snow = useSnow();
  return (
    <footer className="border-t bg-card/30">
      <div className="section-shell grid gap-10 py-12 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <div className="flex items-center gap-3">
            <Gem className="text-primary" />
            <span className="font-display text-lg font-bold tracking-[0.16em]">
              THE CRYSTAL TAVERN
            </span>
          </div>
          <p className="mt-4 max-w-sm text-sm leading-6 text-muted-foreground">
            A gathering place for Final Fantasy, Zelda and fantasy RPG streamers and the adventurers
            who follow them. Every legend is better shared.
          </p>
          <p className="mt-5 max-w-sm text-sm leading-6 text-muted-foreground">
            The Crystal Tavern was born in{" "}
            <strong className="text-foreground">{origin.creator}</strong>'s Discord community,{" "}
            {origin.server}.{" "}
            <Link to="/about" className="text-primary hover:underline">
              Our story
            </Link>
          </p>
          <a
            href={origin.discordUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex items-center gap-2 rounded-md border border-primary/40 px-3 py-2 text-sm font-semibold text-primary transition hover:bg-primary/10"
          >
            <DiscordIcon />
            Join {origin.server}
          </a>
        </div>
        <div>
          <p className="eyebrow">Explore</p>
          <div className="mt-4 grid gap-3 text-sm text-muted-foreground">
            {gameHubs.map((hub) => (
              <Link
                key={hub.slug}
                to="/games/$slug"
                params={{ slug: hub.slug }}
                className="hover:text-primary"
              >
                {hub.name} guides
              </Link>
            ))}
            <Link to="/blog" className="hover:text-primary">
              Latest stories
            </Link>
            <Link to="/live" className="hover:text-primary">
              Live streams
            </Link>
            <Link to="/streamers" className="hover:text-primary">
              All streamers
            </Link>
            <Link to="/forum" className="hover:text-primary">
              Community forum
            </Link>
            <Link to="/polls" className="hover:text-primary">
              Polls
            </Link>
            <Link to="/auth" search={{ mode: "signup" }} className="hover:text-primary">
              Become a member
            </Link>
          </div>
        </div>
        <div>
          <p className="eyebrow">Community code</p>
          <div className="mt-4 grid gap-3 text-sm text-muted-foreground">
            <span className="flex items-center gap-2">
              <ScrollText className="size-4 text-primary" />
              Spoilers need warnings
            </span>
            <span className="flex items-center gap-2">
              <MessagesSquare className="size-4 text-primary" />
              Respect every adventurer
            </span>
            <span className="flex items-center gap-2">
              <Radio className="size-4 text-primary" />
              Create, don't just consume
            </span>
          </div>
        </div>
      </div>
      <div className="border-t py-5 text-xs tracking-wide text-muted-foreground">
        <div className="section-shell flex flex-col items-center justify-between gap-3 sm:flex-row">
          <span>© 2026 The Crystal Tavern. Made for adventurers, by adventurers.</span>
          <span className="flex flex-wrap justify-center gap-x-5 gap-y-2">
            <Link to="/help" className="hover:text-primary">
              Help
            </Link>
            <Link to="/about" className="hover:text-primary">
              Our story
            </Link>
            <Link to="/terms" className="hover:text-primary">
              Terms
            </Link>
            <Link to="/privacy" className="hover:text-primary">
              Privacy
            </Link>
            <button type="button" onClick={openCookieSettings} className="hover:text-primary">
              Cookie settings
            </button>
            {snow !== "none" && (
              <button
                type="button"
                onClick={() => setSnow(snow === "off")}
                className="hover:text-primary"
              >
                {snow === "on" ? "Turn snow off" : "Let it snow"}
              </button>
            )}
          </span>
        </div>
      </div>
    </footer>
  );
}
