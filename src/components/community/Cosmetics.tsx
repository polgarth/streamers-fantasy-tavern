import { Award, Frame, Gem, Tag } from "lucide-react";
import { MyFrames } from "@/components/community/Frames";
import { FollowedTags } from "@/components/community/Tags";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

/** My profile: how the member appears across the Tavern: frames, tags and titles. */
export function Cosmetics() {
  return <section className="panel p-6 sm:p-8">
    <div className="flex items-center gap-2"><Gem className="size-4 text-primary" /><p className="eyebrow">Cosmetics</p></div>
    <h2 className="display-title mt-3 text-2xl">How you appear</h2>
    <p className="mt-2 text-sm text-muted-foreground">What others see around your avatar and next to your name everywhere on the Tavern.</p>
    <Tabs defaultValue="frames" className="mt-6">
      <TabsList className="h-auto">
        <TabsTrigger value="frames" className="gap-1.5 px-3 py-1.5"><Frame className="size-4" />Frames</TabsTrigger>
        <TabsTrigger value="tags" className="gap-1.5 px-3 py-1.5"><Tag className="size-4" />Tags</TabsTrigger>
        <TabsTrigger value="titles" className="gap-1.5 px-3 py-1.5"><Award className="size-4" />Titles</TabsTrigger>
      </TabsList>
      <TabsContent value="frames" className="mt-6"><MyFrames /></TabsContent>
      <TabsContent value="tags" className="mt-6"><FollowedTags /></TabsContent>
      <TabsContent value="titles" className="mt-6">
        <p className="rounded-md border border-dashed p-4 text-sm leading-6 text-muted-foreground">Titles are coming soon. You'll earn them by writing on the forum and choose one to show next to your name.</p>
      </TabsContent>
    </Tabs>
  </section>;
}
