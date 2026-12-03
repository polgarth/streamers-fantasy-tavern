import { useQuery } from "@tanstack/react-query";
import { Award, Frame, Gem, Tag } from "lucide-react";
import { MyFrames } from "@/components/community/Frames";
import { FollowedTags } from "@/components/community/Tags";
import { MyTitles } from "@/components/community/Titles";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { myNewItemsQuery } from "@/lib/frames.functions";

/** My profile: how the member appears across the Tavern: frames, titles and tags. */
export function Cosmetics() {
  const { data: fresh, isLoading } = useQuery(myNewItemsQuery());
  // Opens on the tab with something new, if there is anything.
  const initial = fresh?.titles ? "titles" : "frames";
  return <section id="cosmetics" className="panel scroll-mt-24 p-6 sm:p-8">
    <div className="flex items-center gap-2"><Gem className="size-4 text-primary" /><p className="eyebrow">Cosmetics</p></div>
    <h2 className="display-title mt-3 text-2xl">How you appear</h2>
    <p className="mt-2 text-sm text-muted-foreground">What others see around your avatar and next to your name everywhere on the Tavern.</p>
    {isLoading ? <p className="mt-6 text-sm text-muted-foreground">Loading…</p> : <Tabs defaultValue={initial} className="mt-6">
      <TabsList className="h-auto">
        <TabsTrigger value="frames" className="gap-1.5 px-3 py-1.5"><Frame className="size-4" />Frames{fresh?.frames ? <span className="new-dot ml-0.5" aria-label="New" /> : null}</TabsTrigger>
        <TabsTrigger value="titles" className="gap-1.5 px-3 py-1.5"><Award className="size-4" />Titles{fresh?.titles ? <span className="new-dot ml-0.5" aria-label="New" /> : null}</TabsTrigger>
        <TabsTrigger value="tags" className="gap-1.5 px-3 py-1.5"><Tag className="size-4" />Tags</TabsTrigger>
      </TabsList>
      <TabsContent value="frames" className="mt-6"><MyFrames /></TabsContent>
      <TabsContent value="titles" className="mt-6"><MyTitles /></TabsContent>
      <TabsContent value="tags" className="mt-6"><FollowedTags /></TabsContent>
    </Tabs>}
  </section>;
}
