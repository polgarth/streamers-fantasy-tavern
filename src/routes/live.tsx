import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowRight, PlayCircle, Radio } from "lucide-react";
import heroImage from "@/assets/crystal-tavern-kingdom.jpg";
import { liveQuery } from "@/lib/content.functions";
import { upcomingStreamsQuery } from "@/lib/schedule.functions";
import { UpcomingStreams } from "@/components/community/StreamSchedule";
import { breadcrumbs, seo } from "@/lib/seo";
import { can } from "@/lib/permissions";
import { detectPlatform, platformLabels, streamThumbnail } from "@/lib/streaming";
import type { Profile } from "@/lib/community-types";
import { useAuth } from "@/components/auth-provider";
import { Avatar } from "@/components/community/Avatar";
import { GoLiveButton } from "@/components/community/GoLiveButton";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/live")({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(liveQuery()),
      context.queryClient.ensureQueryData(upcomingStreamsQuery()),
    ]),
  head: () =>
    seo(
      "Final Fantasy & Zelda Streams Live Now",
      "Watch Final Fantasy, Zelda and fantasy RPG streamers live right now on Twitch, YouTube, TikTok and Kick.",
      {
        path: "/live",
        jsonLd: breadcrumbs([
          { name: "Home", path: "/" },
          { name: "Live", path: "/live" },
        ]),
      },
    ),
  component: LivePage,
});

function LivePage() {
  const { data } = useSuspenseQuery(liveQuery());
  const { data: upcoming } = useSuspenseQuery(upcomingStreamsQuery());
  const { user, role } = useAuth();
  return (
    <div className="section-shell py-12 sm:py-16">
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow">Live now</p>
          <h1 className="display-title mt-4 text-4xl">Streams in the realm</h1>
          <p className="mt-3 text-sm text-muted-foreground">
            {data.live.length
              ? `${data.live.length} ${data.live.length === 1 ? "creator is" : "creators are"} live right now.`
              : "Nobody is live at the moment."}
          </p>
        </div>
        {can(role, "stream_live") ? (
          <GoLiveButton className="h-11 px-6 text-base" />
        ) : (
          !user && (
            <Button asChild variant="outline">
              <Link to="/auth" search={{ mode: "signin" }}>
                Streamer? Sign in <ArrowRight />
              </Link>
            </Button>
          )
        )}
      </div>

      {data.live.length > 0 ? (
        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {data.live.map((profile) => (
            <LiveCard key={profile.id} profile={profile} />
          ))}
        </div>
      ) : (
        <div className="panel mt-10 flex flex-col items-center gap-4 p-10 text-center">
          <Radio className="size-8 text-crystal" />
          <p className="max-w-sm text-sm text-muted-foreground">
            When a guild member goes live, their stream appears here with a preview.
          </p>
        </div>
      )}

      <UpcomingStreams entries={upcoming} />
    </div>
  );
}

function LiveCard({ profile }: { profile: Profile }) {
  const url = profile.stream_url ?? undefined;
  const platform = url ? platformLabels[detectPlatform(url)] : null;
  const thumbnail = url ? streamThumbnail(url) : null;
  return (
    <article className="overflow-hidden rounded-md border bg-card/40">
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        className="group relative block aspect-video overflow-hidden bg-secondary"
      >
        {thumbnail ? (
          <img
            src={thumbnail}
            alt={`${profile.display_name}'s stream preview`}
            loading="lazy"
            className="size-full object-cover transition group-hover:scale-105"
            onError={(event) => {
              event.currentTarget.src = heroImage;
            }}
          />
        ) : (
          <span className="relative grid size-full place-items-center">
            <img
              src={heroImage}
              alt=""
              loading="lazy"
              className="absolute inset-0 size-full object-cover opacity-40"
            />
            <Avatar author={profile} className="relative size-20 text-xl" />
          </span>
        )}
        <span className="absolute left-2 top-2 rounded-sm bg-destructive px-2 py-1 text-[0.65rem] font-bold text-destructive-foreground">
          LIVE
        </span>
        {platform && (
          <span className="absolute right-2 top-2 rounded-sm bg-background/85 px-2 py-1 text-[0.65rem] font-bold">
            {platform}
          </span>
        )}
        <PlayCircle className="absolute bottom-3 right-3 size-8 text-foreground opacity-0 transition group-hover:opacity-100" />
      </a>
      <div className="flex items-center gap-3 p-4">
        <Avatar author={profile} className="size-10" />
        <div className="min-w-0 flex-1">
          <Link
            to="/members/$username"
            params={{ username: profile.username }}
            className="block truncate font-semibold hover:text-primary"
          >
            {profile.display_name}
          </Link>
          {profile.bio && <p className="truncate text-xs text-muted-foreground">{profile.bio}</p>}
        </div>
        {url && (
          <Button asChild size="sm" variant="outline">
            <a href={url} target="_blank" rel="noreferrer">
              Watch
            </a>
          </Button>
        )}
      </div>
    </article>
  );
}
