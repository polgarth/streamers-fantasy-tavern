import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowRight, BookOpen, MessagesSquare, Play, Radio, Sparkles, Users } from "lucide-react";
import heroImage from "@/assets/streemo-hero.jpg";
import { homeQuery } from "@/lib/community.functions";
import { seo } from "@/lib/seo";
import { PostCard } from "@/components/community/PostCard";
import { ThreadRow } from "@/components/community/ThreadRow";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(homeQuery()),
  head: () => seo("Where Fantasy Legends Gather", "Join Streemo for fantasy gaming stories, streamer adventures and lively Final Fantasy and Zelda forum discussions."),
  component: Index,
});

function Index() {
  const { data } = useSuspenseQuery(homeQuery());
  return <>
    <section className="relative isolate flex min-h-[calc(100svh-4.75rem)] items-center overflow-hidden border-b">
      <img src={heroImage} alt="An adventurer overlooking a moonlit fantasy kingdom" width={1920} height={1088} className="absolute inset-0 -z-20 size-full object-cover object-center" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-background via-background/85 to-background/10" />
      <div className="absolute inset-x-0 bottom-0 -z-10 h-48 bg-gradient-to-t from-background to-transparent" />
      <div className="section-shell py-24">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-background/45 px-4 py-2 text-[0.65rem] font-bold uppercase tracking-[0.2em] text-primary backdrop-blur"><Sparkles className="size-3.5" />Your party has been waiting</div>
          <h1 className="display-title mt-7 text-5xl leading-[1.04] sm:text-6xl lg:text-[5.2rem]">Every legend<br />is better <span className="gold-text">shared.</span></h1>
          <p className="mt-7 max-w-xl text-base leading-7 text-foreground/75 sm:text-lg sm:leading-8">Stories, streams and fellowship for those who still believe in crystals, ancient kingdoms and one more adventure.</p>
          <div className="mt-9 flex flex-wrap gap-3"><Button asChild size="lg" className="h-12 px-6 font-bold"><Link to="/auth" search={{ mode: "signup" }}>Join the fellowship <ArrowRight /></Link></Button><Button asChild size="lg" variant="outline" className="h-12 border-foreground/20 bg-background/35 px-6 backdrop-blur"><Link to="/forum"><MessagesSquare />Enter the tavern</Link></Button></div>
          <div className="mt-12 flex flex-wrap gap-x-8 gap-y-3 text-xs text-muted-foreground"><span className="flex items-center gap-2"><BookOpen className="size-4 text-primary" />Original stories</span><span className="flex items-center gap-2"><Radio className="size-4 text-primary" />Streamer haven</span><span className="flex items-center gap-2"><Users className="size-4 text-primary" />A welcoming party</span></div>
        </div>
      </div>
    </section>

    <section className="section-shell py-20 sm:py-24">
      <div className="flex items-end justify-between gap-6"><div><p className="eyebrow">From the archives</p><h2 className="display-title mt-3 text-3xl sm:text-4xl">Tales worth telling</h2></div><Link to="/blog" className="hidden items-center gap-2 text-xs font-bold uppercase tracking-widest text-primary sm:flex">All stories <ArrowRight className="size-4" /></Link></div>
      <div className="mt-10 grid gap-6 lg:grid-cols-3">{data.posts.map((post) => <PostCard key={post.id} post={post} />)}</div>
      <Button asChild variant="outline" className="mt-8 w-full sm:hidden"><Link to="/blog">All stories</Link></Button>
    </section>

    <section className="border-y bg-card/25">
      <div className="section-shell grid gap-10 py-20 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
        <div><p className="eyebrow">Around the fire</p><h2 className="display-title mt-3 text-3xl sm:text-4xl">The tavern is open</h2><p className="mt-5 text-sm leading-7 text-muted-foreground">Find a party, trade hard-won wisdom, or share the moment that made chat erupt. No legendary status required.</p><Button asChild variant="outline" className="mt-7"><Link to="/forum">Browse all discussions <ArrowRight /></Link></Button></div>
        <div className="panel px-6">{data.threads.map((thread) => <ThreadRow key={thread.id} thread={thread} />)}</div>
      </div>
    </section>

    <section className="section-shell py-20 sm:py-24">
      <div className="panel relative overflow-hidden px-6 py-12 text-center sm:px-12 sm:py-16">
        <div className="absolute left-1/2 top-0 size-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent/15 blur-3xl" />
        {data.live.length > 0 ? <><p className="eyebrow relative">Live now</p><h2 className="display-title relative mt-4 text-3xl">Adventures happening now</h2><div className="relative mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{data.live.map((profile) => <a key={profile.id} href={profile.stream_url ?? undefined} target="_blank" rel="noreferrer" className="rounded-lg border bg-background/50 p-5 transition hover:border-primary/50"><span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-destructive"><span className="size-2 rounded-full bg-destructive" />Live</span><h3 className="mt-3 font-display text-lg">{profile.display_name}</h3><span className="mt-2 inline-flex items-center gap-1 text-xs text-primary"><Play className="size-3" />Watch stream</span></a>)}</div></> : <><Radio className="relative mx-auto size-8 text-primary" /><p className="eyebrow relative mt-5">The streamer's sanctuary</p><h2 className="display-title relative mt-4 text-3xl sm:text-4xl">Your next adventure starts here.</h2><p className="relative mx-auto mt-5 max-w-xl text-sm leading-7 text-muted-foreground">Share your channel, publish your stories and turn a quiet stream into a fellowship. The next live legend could be yours.</p><Button asChild className="relative mt-7"><Link to="/auth" search={{ mode: "signup" }}>Start your story <ArrowRight /></Link></Button></>}
      </div>
    </section>
  </>;
}
