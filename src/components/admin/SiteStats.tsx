import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { Activity, Bot, ChartLine, Table2, UserRound } from "lucide-react";
import { siteStatsQuery } from "@/lib/community.functions";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

// Categorical slots 1–3, validated for the dark card surface (#0a1829): all-pairs CVD ΔE ≥ 9.4, contrast ≥ 3:1.
const chartConfig = {
  visits: { label: "Visits", color: "#3987e5" },
  unique: { label: "Unique visitors", color: "#d95926" },
  bots: { label: "Bot visits", color: "#199e70" },
} satisfies ChartConfig;

const rangeOptions = [7, 14, 30, 90, 365];

const number = new Intl.NumberFormat("en-US");
const shortDate = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const longDate = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function Tile({ icon, label, today, total, days }: { icon: React.ReactNode; label: string; today: number; total: number; days: number }) {
  return <div className="rounded-lg border bg-background/40 p-4">
    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{icon}{label}</div>
    <p className="mt-3 font-display text-3xl font-bold tabular-nums">{number.format(today)}</p>
    <p className="mt-1 text-xs text-muted-foreground">today · <span className="tabular-nums text-foreground/85">{number.format(total)}</span> in the last {days} days</p>
  </div>;
}

export function SiteStats() {
  const [days, setDays] = useState(30);
  const [view, setView] = useState<"numbers" | "chart">("numbers");
  const { data, isLoading, isError, dataUpdatedAt } = useQuery(siteStatsQuery(days));

  const rows = data?.days ?? [];
  const today = rows.at(-1) ?? { visits: 0, unique: 0, bots: 0 };
  const sum = (key: "visits" | "unique" | "bots") => rows.reduce((total, row) => total + row[key], 0);

  return <section className="panel mt-8 p-6" aria-labelledby="site-stats-title">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h2 id="site-stats-title" className="font-display text-xl font-semibold">Site traffic</h2>
        <p className="mt-1 text-xs text-muted-foreground">Live · refreshes every 30 seconds{dataUpdatedAt ? `, last at ${new Date(dataUpdatedAt).toLocaleTimeString("en-GB")}` : ""} · days in Polish time</p>
      </div>
      <ToggleGroup type="single" variant="outline" size="sm" value={view} onValueChange={(value) => { if (value) setView(value as "numbers" | "chart"); }} aria-label="Display">
        <ToggleGroupItem value="numbers" aria-label="Show numbers" className="gap-1.5 px-3"><Table2 className="size-4" />Numbers</ToggleGroupItem>
        <ToggleGroupItem value="chart" aria-label="Show chart" className="gap-1.5 px-3"><ChartLine className="size-4" />Chart</ToggleGroupItem>
      </ToggleGroup>
    </div>

    {isError && !data ? <p className="mt-6 text-sm text-destructive">Couldn't load traffic statistics. Try again in a moment.</p> : isLoading && !data ? <p className="mt-6 text-sm text-muted-foreground">Counting travellers…</p> : <>
      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        <Tile icon={<UserRound className="size-4" />} label="Unique visitors" today={today.unique} total={sum("unique")} days={days} />
        <Tile icon={<Activity className="size-4" />} label="Visits" today={today.visits} total={sum("visits")} days={days} />
        <Tile icon={<Bot className="size-4" />} label="Bot visits" today={today.bots} total={sum("bots")} days={days} />
      </div>

      {view === "numbers" ? <div className="mt-5 max-h-96 overflow-auto rounded-lg border [color-scheme:dark]">
        <table className="w-full min-w-[28rem] text-left text-sm">
          <thead className="sticky top-0 bg-card text-xs uppercase tracking-wider text-muted-foreground"><tr><th scope="col" className="px-4 py-3">Day</th><th scope="col" className="px-4 py-3 text-right">Unique visitors</th><th scope="col" className="px-4 py-3 text-right">Visits</th><th scope="col" className="px-4 py-3 text-right">Bot visits</th></tr></thead>
          <tbody>{[...rows].reverse().map((row) => <tr key={row.day} className="border-t">
            <td className="px-4 py-2.5">{longDate(row.day)}</td>
            <td className="px-4 py-2.5 text-right tabular-nums">{number.format(row.unique)}</td>
            <td className="px-4 py-2.5 text-right tabular-nums">{number.format(row.visits)}</td>
            <td className="px-4 py-2.5 text-right tabular-nums">{number.format(row.bots)}</td>
          </tr>)}</tbody>
        </table>
      </div> : <ChartContainer config={chartConfig} className="mt-5 aspect-auto h-72 w-full">
        <LineChart data={rows} margin={{ top: 8, right: 12, bottom: 0, left: -12 }} accessibilityLayer>
          <CartesianGrid vertical={false} strokeOpacity={0.25} />
          <XAxis dataKey="day" tickFormatter={shortDate} tickLine={false} axisLine={false} minTickGap={24} tickMargin={8} />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={44} tickFormatter={(value: number) => number.format(value)} />
          <ChartTooltip cursor={{ strokeOpacity: 0.4 }} content={<ChartTooltipContent className="min-w-48 gap-2" indicator="line" labelFormatter={(_, payload) => { const day = payload[0]?.payload?.day as string | undefined; return day ? longDate(day) : ""; }} />} />
          <ChartLegend content={<ChartLegendContent />} />
          {(["visits", "unique", "bots"] as const).map((key) => <Line key={key} dataKey={key} type="monotone" stroke={`var(--color-${key})`} strokeWidth={2} dot={rows.length <= 31 ? { r: 3, strokeWidth: 0, fill: `var(--color-${key})` } : false} activeDot={{ r: 5, strokeWidth: 2, stroke: "var(--card)" }} isAnimationActive={false} />)}
        </LineChart>
      </ChartContainer>}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
        <label className="flex items-center gap-3 text-sm text-muted-foreground">Show the last
          <select value={days} onChange={(event) => setDays(Number(event.target.value))} className="form-field mt-0 w-auto py-1.5 pr-8">
            {rangeOptions.map((option) => <option key={option} value={option}>{option} days</option>)}
          </select>
        </label>
        <p className="text-xs text-muted-foreground">A visit is a page load. Moving between pages inside the site isn't counted again.</p>
      </div>

      {data && data.bots.length > 0 && <div className="mt-6 border-t pt-5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Crawlers in the last {days} days</h3>
        <ul className="mt-3 flex flex-wrap gap-2">{data.bots.map((bot) => <li key={bot.bot} className="rounded-md border px-3 py-1.5 text-sm"><span>{bot.bot}</span> <span className="ml-1 tabular-nums text-muted-foreground">{number.format(bot.views)}</span></li>)}</ul>
      </div>}
    </>}
  </section>;
}
