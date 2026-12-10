import { Fragment, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight } from "lucide-react";
import { profileStatsRankingQuery } from "@/lib/stats.functions";
import { ProfileStats } from "@/components/stats/ProfileStats";
import { RangeSelect } from "@/components/stats/Traffic";
import { formatNumber } from "@/lib/traffic";

/** Administrators: which streamer profiles get visited, with each profile's chart on demand. */
export function ProfileStatsRanking() {
  const [days, setDays] = useState(30);
  const [open, setOpen] = useState<string | null>(null);
  const { data, isLoading, isError } = useQuery(profileStatsRankingQuery(days));

  return (
    <section className="panel mt-8 p-6" aria-labelledby="profile-stats-title">
      <h2 id="profile-stats-title" className="font-display text-xl font-semibold">
        Streamer profile visits
      </h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Views of streamers' public profiles. Streamers see their own numbers with Premium.
      </p>

      {isError && !data ? (
        <p className="mt-6 text-sm text-destructive">Couldn't load profile statistics.</p>
      ) : isLoading && !data ? (
        <p className="mt-6 text-sm text-muted-foreground">Counting visitors…</p>
      ) : !data?.length ? (
        <p className="mt-6 rounded-md border border-dashed p-4 text-sm text-muted-foreground">
          No profile visits in the last {days} days.
        </p>
      ) : (
        <div className="mt-5 overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[28rem] text-left text-sm">
            <thead className="bg-muted/50 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th scope="col" className="px-4 py-3">
                  Streamer
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  Unique visitors
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  Profile views
                </th>
              </tr>
            </thead>
            <tbody>
              {data.map((row) => {
                const expanded = open === row.profileId;
                return (
                  <Fragment key={row.profileId}>
                    <tr className="border-t">
                      <td className="px-4 py-2.5">
                        <button
                          type="button"
                          onClick={() => setOpen(expanded ? null : row.profileId)}
                          aria-expanded={expanded}
                          className="inline-flex items-center gap-1.5 font-semibold hover:text-primary"
                        >
                          {expanded ? (
                            <ChevronDown className="size-4" />
                          ) : (
                            <ChevronRight className="size-4" />
                          )}
                          {row.displayName}
                        </button>
                        <Link
                          to="/members/$username"
                          params={{ username: row.username }}
                          className="ml-2 text-xs text-muted-foreground hover:text-primary"
                        >
                          @{row.username}
                        </Link>
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {formatNumber.format(row.unique)}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {formatNumber.format(row.visits)}
                      </td>
                    </tr>
                    {expanded && (
                      <tr className="border-t bg-background/40">
                        <td colSpan={3} className="p-4">
                          <ProfileStats profileId={row.profileId} initialDays={days} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="mt-4">
        <RangeSelect days={days} onChange={setDays} />
      </div>
    </section>
  );
}
