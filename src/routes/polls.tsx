import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { PageIntro } from "@/components/community/PageIntro";
import { PollGrid } from "@/components/community/Polls";
import { pollsQuery } from "@/lib/polls.functions";
import { breadcrumbs, seo } from "@/lib/seo";

export const Route = createFileRoute("/polls")({
  loader: ({ context }) => context.queryClient.ensureQueryData(pollsQuery()),
  head: () =>
    seo(
      "Community Polls",
      "Vote in polls by the streamers and the team of The Crystal Tavern, and see the results of earlier ones.",
      {
        path: "/polls",
        jsonLd: breadcrumbs([
          { name: "Home", path: "/" },
          { name: "Polls", path: "/polls" },
        ]),
      },
    ),
  component: PollsPage,
});

function PollsPage() {
  const { data } = useSuspenseQuery(pollsQuery());
  const open = data.filter((poll) => poll.status === "open");
  const ended = data.filter((poll) => poll.status === "ended");
  return (
    <>
      <PageIntro
        eyebrow="Have your say"
        title="Polls"
        description="Questions from our streamers and the Tavern team. Results open when a poll ends."
      />
      <div className="section-shell grid grid-cols-1 gap-12 py-12">
        <section aria-labelledby="open-polls">
          <h2 id="open-polls" className="font-editorial text-2xl font-bold">
            Open now
          </h2>
          {open.length ? (
            <PollGrid polls={open} />
          ) : (
            <p className="mt-4 text-sm text-muted-foreground">
              No polls are open right now. Check back soon.
            </p>
          )}
        </section>
        {ended.length > 0 && (
          <section aria-labelledby="ended-polls">
            <h2 id="ended-polls" className="font-editorial text-2xl font-bold">
              Ended
            </h2>
            <PollGrid polls={ended} />
          </section>
        )}
      </div>
    </>
  );
}
