import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import { Award, Crown, Frame, Gem, Tag } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { LegendSetting, MyFrames, Wardrobe } from "@/components/community/Frames";
import { FollowedTags } from "@/components/community/Tags";
import { MyTitles } from "@/components/community/Titles";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { myNewItemsQuery } from "@/lib/frames.functions";
import { myPlanQuery } from "@/lib/account.functions";

/**
 * My profile: how the member appears across the Tavern: frames (and their
 * effect), titles and tags. Administrators also get the Wardrobe: everything
 * on the Tavern to wear with no limits.
 */
export function Cosmetics() {
  const { role } = useAuth();
  const admin = role === "admin";
  const { data: fresh, isLoading } = useQuery(myNewItemsQuery());
  const { data: plan } = useQuery(myPlanQuery());
  // Opens on the tab with something new, if there is anything; the menu's
  // "Wardrobe" link (#wardrobe) opens the Wardrobe, and the help page links
  // straight to a tab with #cosmetics-frames, #cosmetics-titles or #cosmetics-tags.
  const hash = useRouterState({ select: (state) => state.location.hash });
  const [tab, setTab] = useState<string | null>(null);
  useEffect(() => {
    if (hash === "wardrobe" && admin) setTab("wardrobe");
    const linked = hash.startsWith("cosmetics-") ? hash.slice("cosmetics-".length) : null;
    if (linked === "frames" || linked === "titles" || linked === "tags") setTab(linked);
  }, [hash, admin]);
  const initial = fresh?.titles ? "titles" : "frames";
  return (
    <section id="cosmetics" className="panel scroll-mt-24 p-6 sm:p-8">
      <span id="wardrobe" className="block scroll-mt-24" aria-hidden="true" />
      {["frames", "titles", "tags"].map((name) => (
        <span
          key={name}
          id={`cosmetics-${name}`}
          className="block scroll-mt-24"
          aria-hidden="true"
        />
      ))}
      <div className="flex items-center gap-2">
        <Gem className="size-4 text-primary" />
        <p className="eyebrow">Cosmetics</p>
      </div>
      <h2 className="display-title mt-3 text-2xl">How you appear</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        What others see around your avatar and next to your name everywhere on the Tavern.
      </p>
      {!admin && plan?.features.includes("legend_badge") && (
        <div className="mt-6">
          <LegendSetting />
        </div>
      )}
      {isLoading ? (
        <p className="mt-6 text-sm text-muted-foreground">Loading…</p>
      ) : (
        <Tabs value={tab ?? initial} onValueChange={setTab} className="mt-6">
          <TabsList className="h-auto flex-wrap">
            {admin && (
              <TabsTrigger value="wardrobe" className="gap-1.5 px-3 py-1.5">
                <Crown className="size-4" />
                Wardrobe
              </TabsTrigger>
            )}
            <TabsTrigger value="frames" className="gap-1.5 px-3 py-1.5">
              <Frame className="size-4" />
              Frames{fresh?.frames ? <span className="new-dot ml-0.5" aria-label="New" /> : null}
            </TabsTrigger>
            <TabsTrigger value="titles" className="gap-1.5 px-3 py-1.5">
              <Award className="size-4" />
              Titles{fresh?.titles ? <span className="new-dot ml-0.5" aria-label="New" /> : null}
            </TabsTrigger>
            <TabsTrigger value="tags" className="gap-1.5 px-3 py-1.5">
              <Tag className="size-4" />
              Fan badges
            </TabsTrigger>
          </TabsList>
          {admin && (
            <TabsContent value="wardrobe" className="mt-6">
              <Wardrobe />
            </TabsContent>
          )}
          <TabsContent value="frames" className="mt-6">
            <MyFrames />
          </TabsContent>
          <TabsContent value="titles" className="mt-6">
            <MyTitles />
          </TabsContent>
          <TabsContent value="tags" className="mt-6">
            <FollowedTags />
          </TabsContent>
        </Tabs>
      )}
    </section>
  );
}
