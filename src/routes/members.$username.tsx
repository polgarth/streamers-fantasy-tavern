import { useEffect } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { CalendarDays, ExternalLink, Mail, Radio, BadgeCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { profileQuery } from "@/lib/content.functions";
import { recordProfileView } from "@/lib/stats.functions";
import { useAuth } from "@/components/auth-provider";
import { FollowStreamerButton } from "@/components/community/Tags";
import { SearchTagLinks } from "@/components/community/SearchTags";
import { TagBadge } from "@/components/community/TagBadge";
import { LegendBadge } from "@/components/community/LegendBadge";
import { platformLabels, isVerifiedLink } from "@/lib/streaming";
import { absoluteUrl, seo } from "@/lib/seo";
import { formatDate } from "@/lib/format";
import { Avatar } from "@/components/community/Avatar";
import { FlaggedAvatar } from "@/components/community/TitleFlag";
import { PostCard } from "@/components/community/PostCard";
import { ThreadRow } from "@/components/community/ThreadRow";
import { ProfilePolls } from "@/components/community/Polls";
import { LatestContent } from "@/components/community/SharedContent";
import { ScheduleView } from "@/components/community/StreamSchedule";
import { ProfileCustomStyle } from "@/components/community/ProfileCustomStyle";
import { scheduleLookOf } from "@/lib/schedule";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/members/$username")({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(profileQuery(params.username)),
  head: ({ match }) => {
    const data = match.loaderData;
    if (!data)
      return seo("Member unavailable", "This Crystal Tavern member couldn't be found.", {
        noindex: true,
      });
    const { profile } = data;
    const path = `/members/${profile.username}`;
    const isStreamer = (profile.stream_links?.length ?? 0) > 0;
    const title = isStreamer ? `${profile.display_name}: Fantasy Streamer` : profile.display_name;
    const fallback = isStreamer
      ? `Watch ${profile.display_name} stream fantasy games and read their Final Fantasy and Zelda stories on The Crystal Tavern.`
      : `Meet ${profile.display_name}, a member of the Crystal Tavern Final Fantasy and Zelda community.`;
    return seo(title, profile.bio || fallback, {
      path,
      type: "profile",
      image: profile.avatar_url,
      imageAlt: profile.display_name,
      // Members with nothing public yet would only add thin pages to search results.
      noindex: !isStreamer && data.posts.length === 0 && data.threads.length === 0,
      jsonLd: {
        "@type": "ProfilePage",
        dateCreated: profile.created_at,
        mainEntity: {
          "@type": "Person",
          name: profile.display_name,
          alternateName: profile.username,
          description: profile.bio || undefined,
          image: profile.avatar_url || undefined,
          url: absoluteUrl(path),
          sameAs: profile.stream_links?.map((link) => link.url) ?? [],
        },
      },
    });
  },
  component: PublicProfilePage,
});

// Profiles this tab counted recently, so going back and forth doesn't add a view each time.
// Kept in memory only: nothing is stored on the visitor's device.
const recentlyCounted = new Map<string, number>();

/** Counts a view for the streamer's profile statistics. Owners and plain members are skipped. */
function useProfileView(profile: { id: string; username: string; role?: string | null }) {
  const { user, loading } = useAuth();
  const ownProfile = user?.id === profile.id;
  useEffect(() => {
    if (loading || ownProfile || profile.role === "user") return;
    const last = recentlyCounted.get(profile.username) ?? 0;
    if (Date.now() - last < 30 * 60_000) return;
    recentlyCounted.set(profile.username, Date.now());
    recordProfileView({ data: { username: profile.username } }).catch(() => undefined);
  }, [loading, ownProfile, profile.username, profile.role]);
}

function PublicProfilePage() {
  const { data } = useSuspenseQuery(profileQuery(Route.useParams().username));
  useProfileView(data.profile);
  const { user } = useAuth();
  const isStreamer =
    data.profile.role === "streamer" ||
    data.profile.role === "creator" ||
    data.profile.role === "admin";
  const canMessage = user?.id !== data.profile.id;
  const styled = !!data.profile.custom_css;
  // With custom CSS, Follow and Message sit in their own bar outside the styled parts, so a profile
  // can never hide or cover them.
  const scope = cn("pc-scope", styled && "relative isolate overflow-clip [contain:paint]");
  const heroScope = cn(scope, styled && "max-h-[48rem]");
  const actions = (className: string) =>
    (isStreamer || canMessage) && (
      <div className={cn("flex flex-wrap items-center gap-3", className)}>
        {isStreamer && (
          <>
            {data.profile.tag && (
              <>
                <span className="text-xs text-muted-foreground">Fan badge</span>
                <TagBadge tag={data.profile.tag} className="text-xs" />
              </>
            )}
            <FollowStreamerButton streamer={data.profile} />
          </>
        )}
        {canMessage && (
          <Button asChild variant="outline" size="sm">
            <Link to="/messages" search={{ with: data.profile.username }}>
              <Mail />
              Message
            </Link>
          </Button>
        )}
      </div>
    );
  return (
    <div id="profile-custom">
      <ProfileCustomStyle css={data.profile.custom_css} />
      <div className={heroScope}>
        <section className="pc-hero border-b bg-card/30">
          <div className="section-shell py-14">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
              <FlaggedAvatar
                author={data.profile}
                sparkle
                className="size-24 text-2xl"
                wrapperClassName="pc-avatar self-start sm:self-center"
              />
              <div>
                <div className="flex flex-wrap items-center gap-3">
                  <h1 className="pc-name display-title text-4xl">{data.profile.display_name}</h1>
                  <TagBadge tag={data.profile.shown_tag} />
                  <LegendBadge on={data.profile?.legend} />
                  {data.profile.is_live && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-destructive/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-destructive">
                      <Radio className="size-3.5" />
                      Live now
                    </span>
                  )}
                </div>
                <p className="pc-handle mt-2 text-sm text-muted-foreground">
                  @{data.profile.username}
                </p>
                <p className="pc-bio mt-4 max-w-2xl text-sm leading-7 text-foreground/80">
                  {data.profile.bio || "This adventurer is still writing their legend."}
                </p>
                {isStreamer && (
                  <SearchTagLinks tags={data.profile.search_tags} className="pc-tags mt-4" />
                )}
                {!styled && actions("pc-actions mt-5")}
                <div className="pc-meta mt-4 flex flex-wrap gap-5 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarDays className="size-3.5 text-primary" />
                    Joined {formatDate(data.profile.created_at)}
                  </span>
                  {data.profile.stream_links?.map((link) => (
                    <a
                      key={link.id}
                      href={link.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 font-bold text-primary"
                    >
                      {platformLabels[link.platform]}
                      {isVerifiedLink(link.url, data.profile.twitch) && (
                        <BadgeCheck
                          className="size-3.5 text-crystal"
                          aria-label="Verified: connected to this Tavern account"
                        />
                      )}
                      {data.profile.is_live && data.profile.stream_url === link.url && " · live"}{" "}
                      <ExternalLink className="size-3.5" />
                    </a>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
      {styled && (isStreamer || canMessage) && (
        <div className="relative z-10 border-b bg-background">{actions("section-shell py-4")}</div>
      )}
      <div className={scope}>
        <section className="pc-body section-shell py-12">
          {data.schedule && (
            <div className="pc-section mb-14">
              <ScheduleView schedule={data.schedule} look={scheduleLookOf(data.profile)} />
            </div>
          )}
          {isStreamer && (
            <div id="polls" className="pc-section mb-14 scroll-mt-28 empty:hidden">
              <ProfilePolls authorId={data.profile.id} />
            </div>
          )}
          {isStreamer && (
            <div className="pc-section mb-14 empty:hidden">
              <LatestContent profileId={data.profile.id} title="Latest clips and videos" />
            </div>
          )}
          <div className="pc-section">
            <p className="pc-title eyebrow">Published stories</p>
            {data.posts.length ? (
              <div className="mt-6 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {data.posts.map((post) => (
                  <PostCard key={post.id} post={post} />
                ))}
              </div>
            ) : (
              <p className="mt-4 text-sm text-muted-foreground">No published stories yet.</p>
            )}
          </div>
          <div className="pc-section mt-14">
            <p className="pc-title eyebrow">Forum discussions</p>
            <div className="panel mt-6 px-6">
              {data.threads.length ? (
                data.threads.map((thread) => <ThreadRow key={thread.id} thread={thread} />)
              ) : (
                <p className="py-8 text-sm text-muted-foreground">No public discussions yet.</p>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
