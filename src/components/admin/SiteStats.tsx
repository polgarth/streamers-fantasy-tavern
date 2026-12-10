import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Activity, Bot, UserRound } from "lucide-react";
import { siteStatsQuery } from "@/lib/stats.functions";
import type { ChartConfig } from "@/components/ui/chart";
import {
  RangeSelect,
  StatTile,
  TrafficChart,
  TrafficTable,
  ViewToggle,
} from "@/components/stats/Traffic";
import { formatNumber, seriesColors, sumOf, type TrafficView } from "@/lib/traffic";

const chartConfig = {
  unique: { label: "Unique visitors", color: seriesColors.unique },
  visits: { label: "Visits", color: seriesColors.visits },
  bots: { label: "Bot visits", color: seriesColors.bots },
} satisfies ChartConfig;

export function SiteStats() {
  const [days, setDays] = useState(30);
  const [view, setView] = useState<TrafficView>("numbers");
  const { data, isLoading, isError, dataUpdatedAt } = useQuery(siteStatsQuery(days));

  const rows = data?.days ?? [];
  const today = rows.at(-1) ?? { visits: 0, unique: 0, bots: 0 };

  return (
    <section className="panel mt-8 p-6" aria-labelledby="site-stats-title">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="site-stats-title" className="font-display text-xl font-semibold">
            Site traffic
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Live · refreshes every 30 seconds
            {dataUpdatedAt
              ? `, last at ${new Date(dataUpdatedAt).toLocaleTimeString("en-GB")}`
              : ""}{" "}
            · days in Polish time
          </p>
        </div>
        <ViewToggle value={view} onChange={setView} />
      </div>

      {isError && !data ? (
        <p className="mt-6 text-sm text-destructive">
          Couldn't load traffic statistics. Try again in a moment.
        </p>
      ) : isLoading && !data ? (
        <p className="mt-6 text-sm text-muted-foreground">Counting travellers…</p>
      ) : (
        <>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <StatTile
              icon={<UserRound className="size-4" />}
              label="Unique visitors"
              today={today.unique}
              total={sumOf(rows, "unique")}
              days={days}
            />
            <StatTile
              icon={<Activity className="size-4" />}
              label="Visits"
              today={today.visits}
              total={sumOf(rows, "visits")}
              days={days}
            />
            <StatTile
              icon={<Bot className="size-4" />}
              label="Bot visits"
              today={today.bots}
              total={sumOf(rows, "bots")}
              days={days}
            />
          </div>

          <div className="mt-5">
            {view === "numbers" ? (
              <TrafficTable rows={rows} config={chartConfig} />
            ) : (
              <TrafficChart rows={rows} config={chartConfig} />
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
            <RangeSelect days={days} onChange={setDays} />
            <p className="text-xs text-muted-foreground">
              A visit is a page load. Moving between pages inside the site isn't counted again.
            </p>
          </div>

          {data && data.bots.length > 0 && (
            <div className="mt-6 border-t pt-5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Crawlers in the last {days} days
              </h3>
              <ul className="mt-3 flex flex-wrap gap-2">
                {data.bots.map((bot) => (
                  <li key={bot.bot} className="rounded-md border px-3 py-1.5 text-sm">
                    <span>{bot.bot}</span>{" "}
                    <span className="ml-1 tabular-nums text-muted-foreground">
                      {formatNumber.format(bot.views)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}
