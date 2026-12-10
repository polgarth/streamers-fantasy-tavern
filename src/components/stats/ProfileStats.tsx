import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Activity, UserRound } from "lucide-react";
import { profileStatsQuery } from "@/lib/stats.functions";
import type { ChartConfig } from "@/components/ui/chart";
import {
  RangeSelect,
  StatTile,
  TrafficChart,
  TrafficTable,
  ViewToggle,
} from "@/components/stats/Traffic";
import { seriesColors, sumOf, type TrafficView } from "@/lib/traffic";

const chartConfig = {
  unique: { label: "Unique visitors", color: seriesColors.unique },
  visits: { label: "Profile views", color: seriesColors.visits },
} satisfies ChartConfig;

/** Visits to a streamer's profile. Without profileId: the signed-in member's own profile. */
export function ProfileStats({
  profileId,
  initialDays = 30,
}: {
  profileId?: string;
  initialDays?: number;
}) {
  const [days, setDays] = useState(initialDays);
  const [view, setView] = useState<TrafficView>("numbers");
  const { data, isLoading, isError, error } = useQuery(profileStatsQuery(days, profileId));
  const rows = data?.days ?? [];
  const today = rows.at(-1) ?? { visits: 0, unique: 0 };

  if (isError && !data)
    return (
      <p className="text-sm text-destructive">
        {error instanceof Error ? error.message : "Couldn't load profile statistics."}
      </p>
    );
  if (isLoading && !data)
    return <p className="text-sm text-muted-foreground">Counting visitors…</p>;

  return (
    <div>
      <div className="grid gap-3 sm:grid-cols-2">
        <StatTile
          icon={<UserRound className="size-4" />}
          label="Unique visitors"
          today={today.unique}
          total={sumOf(rows, "unique")}
          days={days}
        />
        <StatTile
          icon={<Activity className="size-4" />}
          label="Profile views"
          today={today.visits}
          total={sumOf(rows, "visits")}
          days={days}
        />
      </div>
      <div className="mt-5 flex justify-end">
        <ViewToggle value={view} onChange={setView} />
      </div>
      <div className="mt-3">
        {view === "numbers" ? (
          <TrafficTable rows={rows} config={chartConfig} />
        ) : (
          <TrafficChart rows={rows} config={chartConfig} />
        )}
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
        <RangeSelect days={days} onChange={setDays} />
        <p className="text-xs text-muted-foreground">
          Bots and your own visits aren't counted. Days in Polish time.
        </p>
      </div>
    </div>
  );
}
