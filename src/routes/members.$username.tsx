import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { CalendarDays, ExternalLink, Radio } from "lucide-react";
import { profileQuery } from "@/lib/community.functions";
import { platformLabels } from "@/lib/streaming";
import { seo } from "@/lib/seo";
import { formatDate } from "@/lib/format";
import { Avatar } from "@/components/community/Avatar";
import { PostCard } from "@/components/community/PostCard";
import { ThreadRow } from "@/components/community/ThreadRow";

export const Route = createFileRoute("/members/$username")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(profileQuery(params.username)),
  head: ({ match }) => seo(match.loaderData?.profile.display_name ?? "Member unavailable", match.loaderData?.profile.bio || "Meet this member of the Streemo fantasy community."),
  component: PublicProfilePage,
});

function PublicProfilePage() {
  const { data } = useSuspenseQuery(profileQuery(Route.useParams().username));
  return <><section className="border-b bg-card/30"><div className="section-shell py-14"><div className="flex flex-col gap-6 sm:flex-row sm:items-center"><Avatar author={data.profile} className="size-24 text-2xl" /><div><div className="flex flex-wrap items-center gap-3"><h1 className="display-title text-4xl">{data.profile.display_name}</h1>{data.profile.is_live && <span className="inline-flex items-center gap-1.5 rounded-full bg-destructive/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-destructive"><Radio className="size-3.5" />Live now</span>}</div><p className="mt-2 text-sm text-muted-foreground">@{data.profile.username}</p><p className="mt-4 max-w-2xl text-sm leading-7 text-foreground/80">{data.profile.bio || "This adventurer is still writing their legend."}</p><div className="mt-4 flex flex-wrap gap-5 text-xs text-muted-foreground"><span className="inline-flex items-center gap-1.5"><CalendarDays className="size-3.5 text-primary" />Joined {formatDate(data.profile.created_at)}</span>{data.profile.stream_links?.map((link) => <a key={link.id} href={link.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-bold text-primary">{platformLabels[link.platform]}{data.profile.is_live && data.profile.stream_url === link.url && " · live"} <ExternalLink className="size-3.5" /></a>)}</div></div></div></div></section>
    <section className="section-shell py-12"><p className="eyebrow">Published stories</p>{data.posts.length ? <div className="mt-6 grid gap-6 md:grid-cols-2 lg:grid-cols-3">{data.posts.map((post) => <PostCard key={post.id} post={post} />)}</div> : <p className="mt-4 text-sm text-muted-foreground">No published stories yet.</p>}<div className="mt-14"><p className="eyebrow">Forum discussions</p><div className="panel mt-6 px-6">{data.threads.length ? data.threads.map((thread) => <ThreadRow key={thread.id} thread={thread} />) : <p className="py-8 text-sm text-muted-foreground">No public discussions yet.</p>}</div></div></section></>;
}
