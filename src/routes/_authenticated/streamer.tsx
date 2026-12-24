import type { ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import {
  BarChart3,
  BellRing,
  CalendarClock,
  Check,
  Crown,
  ExternalLink,
  Frame,
  Lock,
  PenLine,
  Radio,
  Sparkles,
  UserRound,
  Users,
  Share2,
  Vote,
} from "lucide-react";
import { PollManager } from "@/components/community/PollManager";
import { ShareContent } from "@/components/community/ShareContent";
import { useAuth } from "@/components/auth-provider";
import { Avatar } from "@/components/community/Avatar";
import { FlaggedAvatar } from "@/components/community/TitleFlag";
import { GoLiveButton } from "@/components/community/GoLiveButton";
import { ProfileSettings, StreamChannels } from "@/components/community/ProfileEditor";
import { SearchTagsEditor } from "@/components/community/SearchTags";
import { ProfileStats } from "@/components/stats/ProfileStats";
import { ScheduleEditor } from "@/components/community/StreamSchedule";
import { FrameGiving } from "@/components/community/Frames";
import { LivePushStatus, TagEditor, TagFollowers } from "@/components/community/Tags";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { myPlanQuery, type MyPlan } from "@/lib/account.functions";
import { formatDate } from "@/lib/format";
import { can } from "@/lib/permissions";
import {
  premiumFeatureKeys,
  premiumFeatures,
  termLabels,
  type PremiumFeature,
  type PremiumTerm,
} from "@/lib/premium";
import { privateSeo } from "@/lib/seo";

const tabs = [
  "profile",
  "share",
  "schedule",
  "polls",
  "followers",
  "stats",
  "notifications",
  "frames",
  "subscription",
] as const;
type Tab = (typeof tabs)[number];

export const Route = createFileRoute("/_authenticated/streamer")({
  validateSearch: z.object({ tab: z.enum(tabs).optional().catch(undefined) }),
  head: () =>
    privateSeo(
      "Streamer Panel",
      "Manage your streamer profile, statistics, notifications and subscription on The Crystal Tavern.",
    ),
  component: StreamerPanel,
});

const freeFeatures = [
  "Go live button and a place in the Live directory",
  "Stream schedule shown in each viewer's time zone",
  "Your own avatar frame, to give to your most loyal viewers",
  "Blog with drafts and scheduled posts",
  'Public profile with "About you"',
  "Links to all your streaming channels",
];

function StreamerPanel() {
  const { profile, role } = useAuth();
  const tab: Tab = Route.useSearch().tab ?? "profile";
  const navigate = Route.useNavigate();
  const allowed = can(role, "stream_live");
  const { data: plan } = useQuery({ ...myPlanQuery(), enabled: allowed });
  const setTab = (value: string) =>
    void navigate({
      search: { tab: value === "profile" ? undefined : (value as Tab) },
      replace: true,
    });

  if (!profile)
    return (
      <div className="section-shell py-20 text-center text-muted-foreground">
        Opening your panel…
      </div>
    );
  if (!allowed)
    return (
      <div className="section-shell py-20">
        <div className="panel mx-auto max-w-lg p-8 text-center">
          <Radio className="mx-auto size-8 text-primary" />
          <h1 className="display-title mt-5 text-3xl">The streamer panel is for streamers</h1>
          <p className="mt-4 text-sm leading-6 text-muted-foreground">
            An administrator can upgrade your account to streamer. You'll then be able to go live,
            publish stories and manage your streamer profile here.
          </p>
          <Button asChild className="mt-6">
            <Link to="/profile">Back to my profile</Link>
          </Button>
        </div>
      </div>
    );

  return (
    <div className="section-shell py-10 sm:py-14">
      <header className="panel flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:p-8">
        <FlaggedAvatar author={profile} sparkle className="size-20 text-xl" />
        <div className="min-w-0 flex-1">
          <p className="eyebrow">Streamer panel</p>
          <h1 className="display-title mt-2 truncate text-3xl">{profile.display_name}</h1>
          <div className="mt-2">
            <PlanBadge plan={plan} />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <GoLiveButton compact />
          <Button asChild variant="outline" size="sm">
            <Link to="/members/$username" params={{ username: profile.username }}>
              Public profile <ExternalLink />
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link to="/studio">
              <PenLine />
              Creator studio
            </Link>
          </Button>
        </div>
      </header>

      <Tabs value={tab} onValueChange={setTab} className="mt-8">
        <div className="-mx-4 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
          <TabsList className="h-auto w-max">
            <TabsTrigger value="profile" className="gap-1.5 px-3 py-1.5">
              <UserRound className="size-4" />
              Profile
            </TabsTrigger>
            <TabsTrigger value="share" className="gap-1.5 px-3 py-1.5">
              <Share2 className="size-4" />
              Share
            </TabsTrigger>
            <TabsTrigger value="schedule" className="gap-1.5 px-3 py-1.5">
              <CalendarClock className="size-4" />
              Schedule
            </TabsTrigger>
            <TabsTrigger value="polls" className="gap-1.5 px-3 py-1.5">
              <Vote className="size-4" />
              Polls
              <PremiumMark />
            </TabsTrigger>
            <TabsTrigger value="followers" className="gap-1.5 px-3 py-1.5">
              <Users className="size-4" />
              Followers
            </TabsTrigger>
            <TabsTrigger value="stats" className="gap-1.5 px-3 py-1.5">
              <BarChart3 className="size-4" />
              Statistics
              <PremiumMark />
            </TabsTrigger>
            <TabsTrigger value="notifications" className="gap-1.5 px-3 py-1.5">
              <BellRing className="size-4" />
              Notifications
              <PremiumMark />
            </TabsTrigger>
            <TabsTrigger value="frames" className="gap-1.5 px-3 py-1.5">
              <Frame className="size-4" />
              Frames
            </TabsTrigger>
            <TabsTrigger value="subscription" className="gap-1.5 px-3 py-1.5">
              <Crown className="size-4" />
              Subscription
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="profile" className="mt-6 grid grid-cols-1 gap-8">
          <ProfileSettings />
          <SearchTagsEditor />
          <StreamChannels />
        </TabsContent>
        <TabsContent value="share" className="mt-6">
          <ShareContent />
        </TabsContent>
        <TabsContent value="schedule" className="mt-6">
          <ScheduleEditor />
        </TabsContent>
        <TabsContent value="polls" className="mt-6">
          {plan?.features.includes("polls") ? (
            <PollManager staff={can(role, "moderate")} />
          ) : (
            <PremiumTab
              plan={plan}
              features={["polls"]}
              title="Polls"
              note="Polls come with the 3-month plan and longer. Polls you already started keep running if your plan ends."
              onSeePlans={() => setTab("subscription")}
            >
              Ask your viewers what to play next. Choose one or several answers, let them add their
              own, make it anonymous and set when it ends. The result opens for everyone at the end.
            </PremiumTab>
          )}
        </TabsContent>
        <TabsContent value="followers" className="mt-6">
          <TagFollowers />
        </TabsContent>
        <TabsContent value="frames" className="mt-6">
          <FrameGiving onSeePlans={() => setTab("subscription")} />
        </TabsContent>
        <TabsContent value="stats" className="mt-6">
          {plan?.features.includes("profile_stats") ? (
            <section className="panel p-6 sm:p-8">
              <div className="flex items-center gap-2">
                <Sparkles className="size-4 text-primary" />
                <p className="eyebrow">Included in your plan</p>
              </div>
              <h2 className="display-title mt-3 text-2xl">Profile statistics</h2>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
                How many people visit your public profile each day. A visitor is counted once a day,
                however many times they look.
              </p>
              <div className="mt-6">
                <ProfileStats />
              </div>
            </section>
          ) : (
            <PremiumTab
              plan={plan}
              features={["profile_stats"]}
              title="Profile statistics"
              note="Your profile visits are already being counted. Premium shows you the numbers, including the days before you upgrade."
              onSeePlans={() => setTab("subscription")}
            >
              How many people visit your profile each day, unique visitors and the trend over 7 to
              365 days, as numbers or a chart. Bots and your own visits aren't counted.
            </PremiumTab>
          )}
        </TabsContent>
        <TabsContent value="notifications" className="mt-6">
          <div className="grid grid-cols-1 gap-8">
            <section className="panel p-6 sm:p-8">
              <div className="flex items-center gap-2">
                <BellRing className="size-4 text-primary" />
                <p className="eyebrow">Sent when you go live</p>
              </div>
              <h2 className="display-title mt-3 text-2xl">Live notifications</h2>
              <div className="mt-3 max-w-2xl">
                <LivePushStatus />
              </div>
            </section>
            {plan?.features.includes("custom_tag") ? (
              <section className="panel p-6 sm:p-8">
                <div className="flex items-center gap-2">
                  <Sparkles className="size-4 text-primary" />
                  <p className="eyebrow">Included in your plan</p>
                </div>
                <h2 className="display-title mt-3 text-2xl">Your fan badge</h2>
                <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
                  Your followers can wear your fan badge next to their name across the Tavern.
                </p>
                <div className="mt-6">
                  <TagEditor />
                </div>
              </section>
            ) : (
              <PremiumTab
                plan={plan}
                features={["custom_tag"]}
                title="Your fan badge"
                onSeePlans={() => setTab("subscription")}
              >
                Your followers wear your fan badge next to their name across the Tavern.
              </PremiumTab>
            )}
          </div>
        </TabsContent>
        <TabsContent value="subscription" className="mt-6">
          <Subscription plan={plan} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function PremiumMark() {
  return <Sparkles className="size-3.5 text-primary" aria-label="Premium" />;
}

function PlanBadge({ plan }: { plan: MyPlan | undefined }) {
  if (!plan) return <span className="text-sm text-muted-foreground">Checking your plan…</span>;
  if (plan.period)
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
        <Crown className="size-3.5" />
        Premium · {termLabels[plan.period.term]} ·{" "}
        {plan.period.endsAt ? `until ${formatDate(plan.period.endsAt)}` : "for good"}
      </span>
    );
  if (plan.features.length)
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
        <Crown className="size-3.5" />
        All features (administrator)
      </span>
    );
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold text-muted-foreground">
      Free plan
    </span>
  );
}

function PremiumTab({
  plan,
  features,
  title,
  children,
  note,
  onSeePlans,
}: {
  plan: MyPlan | undefined;
  features: PremiumFeature[];
  title: string;
  children: ReactNode;
  /** What to know before upgrading; without it the feature is announced as coming soon. */
  note?: string;
  onSeePlans: () => void;
}) {
  const unlocked = !!plan && features.every((feature) => plan.features.includes(feature));
  return (
    <section className="panel p-6 sm:p-8">
      <div className="flex items-center gap-2">
        {unlocked ? (
          <Sparkles className="size-4 text-primary" />
        ) : (
          <Lock className="size-4 text-muted-foreground" />
        )}
        <p className="eyebrow">{unlocked ? "Included in your plan" : "Premium"}</p>
      </div>
      <h2 className="display-title mt-3 text-2xl">{title}</h2>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">{children}</p>
      <p className="mt-5 rounded-md border border-dashed p-4 text-sm text-muted-foreground">
        {note ??
          `We're building this now. It will appear here as soon as it's ready${unlocked ? "." : ", for streamers with Premium."}`}
      </p>
      {!unlocked && (
        <Button variant="outline" className="mt-5" onClick={onSeePlans}>
          <Crown />
          See Premium plans
        </Button>
      )}
    </section>
  );
}

const terms: PremiumTerm[] = [1, 3, 12];

function Subscription({ plan }: { plan: MyPlan | undefined }) {
  return (
    <div className="grid grid-cols-1 gap-8">
      <section className="panel p-6 sm:p-8">
        <p className="eyebrow">Your plan</p>
        <div className="mt-3">
          <PlanBadge plan={plan} />
        </div>
        <p className="mt-4 max-w-2xl text-sm leading-6 text-muted-foreground">
          {plan?.period
            ? plan.period.endsAt
              ? `Your Premium period ends on ${formatDate(plan.period.endsAt)}. If it ends, premium features are switched off but your settings are kept and come back when you renew.`
              : "Your Premium plan was given to you for good. It has no end date."
            : "Everything a streamer needs is free. Premium adds statistics, notifications for your viewers and ways to stand out."}
        </p>
        <p className="mt-4 text-sm font-semibold text-foreground/85">
          Payments aren't open yet. Plans and prices will be announced here.
        </p>
      </section>

      <section className="panel p-6 sm:p-8">
        <h2 className="display-title text-2xl">What each plan includes</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The 3-month and yearly extras come with a period bought for that length.
        </p>
        <div className="mt-6 overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[36rem] text-left text-sm">
            <thead className="bg-muted/50 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th scope="col" className="px-4 py-3">
                  Feature
                </th>
                <th scope="col" className="px-3 py-3 text-center">
                  Free
                </th>
                {terms.map((term) => (
                  <th key={term} scope="col" className="px-3 py-3 text-center">
                    {termLabels[term]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {freeFeatures.map((feature) => (
                <tr key={feature} className="border-t">
                  <td className="px-4 py-2.5">{feature}</td>
                  <Yes />
                  <Yes />
                  <Yes />
                  <Yes />
                </tr>
              ))}
              {premiumFeatureKeys.map((key) => {
                const feature = premiumFeatures[key];
                return (
                  <tr key={key} className="border-t align-top">
                    <td className="px-4 py-2.5">
                      <span className="font-medium">{feature.label}</span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        {feature.description}
                      </span>
                    </td>
                    <No />
                    {terms.map((term) =>
                      feature.minTermMonths <= term ? <Yes key={term} /> : <No key={term} />,
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

const Yes = () => (
  <td className="px-3 py-2.5 text-center">
    <Check className="mx-auto size-4 text-primary" aria-label="Included" />
  </td>
);
const No = () => (
  <td className="px-3 py-2.5 text-center text-muted-foreground">
    <span aria-label="Not included">–</span>
  </td>
);
