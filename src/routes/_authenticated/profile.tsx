import { createFileRoute, Link } from "@tanstack/react-router";
import { ExternalLink, LayoutDashboard } from "lucide-react";
import { privateSeo } from "@/lib/seo";
import { useAuth } from "@/components/auth-provider";
import { Avatar } from "@/components/community/Avatar";
import { FlaggedAvatar } from "@/components/community/TitleFlag";
import { GoLiveButton } from "@/components/community/GoLiveButton";
import { RoleBadge } from "@/components/community/RoleBadge";
import { ProfileSettings, StreamChannels } from "@/components/community/ProfileEditor";
import { YourData } from "@/components/community/YourData";
import { Cosmetics } from "@/components/community/Cosmetics";
import { SearchTagsEditor } from "@/components/community/SearchTags";
import { TagBadge } from "@/components/community/TagBadge";
import { LegendBadge } from "@/components/community/LegendBadge";
import { Button } from "@/components/ui/button";
import { can } from "@/lib/permissions";
import { ProfileLook } from "@/components/community/ProfileLook";

export const Route = createFileRoute("/_authenticated/profile")({
  head: () =>
    privateSeo("My Profile", "Manage your Crystal Tavern identity, bio and streaming channels."),
  component: ProfilePage,
});

function ProfilePage() {
  const { profile, role } = useAuth();
  if (!profile)
    return (
      <div className="section-shell py-20 text-center text-muted-foreground">
        Loading your profile…
      </div>
    );
  return (
    <div className="section-shell py-12 sm:py-16">
      <div className="grid gap-8 lg:grid-cols-[19rem_1fr]">
        <aside className="panel h-fit p-6 text-center">
          <FlaggedAvatar
            author={profile}
            sparkle
            className="size-24 text-2xl"
            wrapperClassName="mx-auto"
          />
          <h1 className="display-title mt-5 text-2xl">{profile.display_name}</h1>
          <p className="mt-1 text-sm text-muted-foreground">@{profile.username}</p>
          {(profile.shown_tag || profile.legend) && (
            <div className="mt-3 flex flex-wrap justify-center gap-1.5">
              <TagBadge tag={profile.shown_tag} />
              <LegendBadge on={profile.legend} />
            </div>
          )}
          {role && <RoleBadge role={role} className="mt-4" />}
          <p className="mt-5 text-sm leading-6 text-muted-foreground">
            {profile.bio || "Your legend is waiting to be written."}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link to="/members/$username" params={{ username: profile.username }}>
                View public profile <ExternalLink />
              </Link>
            </Button>
            {can(role, "stream_live") && (
              <>
                <GoLiveButton compact />
                <Button asChild variant="outline" size="sm">
                  <Link to="/streamer">
                    <LayoutDashboard />
                    Streamer panel
                  </Link>
                </Button>
              </>
            )}
          </div>
        </aside>
        <div className="grid gap-8">
          <ProfileSettings />
          <SearchTagsEditor />
          <StreamChannels />
          <ProfileLook />
          <Cosmetics />
          <YourData />
        </div>
      </div>
    </div>
  );
}
