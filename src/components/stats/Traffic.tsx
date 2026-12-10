// Building blocks for daily traffic statistics: tiles, numbers/chart toggle,
// table, line chart and the range picker. Used by the admin site traffic panel
// and by profile statistics.
import type { ReactNode } from "react";
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { ChartLine, Table2 } from "lucide-react";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { formatNumber, rangeOptions, type DayRow, type TrafficView } from "@/lib/traffic";

const shortDate = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
const longDate = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

export function StatTile({
  icon,
  label,
  today,
  total,
  days,
}: {
  icon: ReactNode;
  label: string;
  today: number;
  total: number;
  days: number;
}) {
  return (
    <div className="rounded-lg border bg-background/40 p-4">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {icon}
        {label}
      </div>
      <p className="mt-3 font-display text-3xl font-bold tabular-nums">
        {formatNumber.format(today)}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">
        today ·{" "}
        <span className="tabular-nums text-foreground/85">{formatNumber.format(total)}</span> in the
        last {days} days
      </p>
    </div>
  );
}

export function ViewToggle({
  value,
  onChange,
}: {
  value: TrafficView;
  onChange: (view: TrafficView) => void;
}) {
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      size="sm"
      value={value}
      onValueChange={(next) => {
        if (next) onChange(next as TrafficView);
      }}
      aria-label="Display"
    >
      <ToggleGroupItem value="numbers" aria-label="Show numbers" className="gap-1.5 px-3">
        <Table2 className="size-4" />
        Numbers
      </ToggleGroupItem>
      <ToggleGroupItem value="chart" aria-label="Show chart" className="gap-1.5 px-3">
        <ChartLine className="size-4" />
        Chart
      </ToggleGroupItem>
    </ToggleGroup>
  );
}

export function RangeSelect({
  days,
  onChange,
}: {
  days: number;
  onChange: (days: number) => void;
}) {
  return (
    <label className="flex items-center gap-3 text-sm text-muted-foreground">
      Show the last
      <select
        value={days}
        onChange={(event) => onChange(Number(event.target.value))}
        className="form-field mt-0 w-auto py-1.5 pr-8"
      >
        {rangeOptions.map((option) => (
          <option key={option} value={option}>
            {option} days
          </option>
        ))}
      </select>
    </label>
  );
}

/** Newest day first. Series order follows the chart config. */
export function TrafficTable({ rows, config }: { rows: DayRow[]; config: ChartConfig }) {
  const keys = Object.keys(config);
  return (
    <div className="max-h-96 overflow-auto rounded-lg border [color-scheme:dark]">
      <table className="w-full min-w-[24rem] text-left text-sm">
        <thead className="sticky top-0 bg-card text-xs uppercase tracking-wider text-muted-foreground">
          <tr>
            <th scope="col" className="px-4 py-3">
              Day
            </th>
            {keys.map((key) => (
              <th key={key} scope="col" className="px-4 py-3 text-right">
                {config[key]?.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[...rows].reverse().map((row) => (
            <tr key={row.day} className="border-t">
              <td className="px-4 py-2.5">{longDate(row.day)}</td>
              {keys.map((key) => (
                <td key={key} className="px-4 py-2.5 text-right tabular-nums">
                  {formatNumber.format(Number(row[key] ?? 0))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function TrafficChart({ rows, config }: { rows: DayRow[]; config: ChartConfig }) {
  return (
    <ChartContainer config={config} className="aspect-auto h-72 w-full">
      <LineChart
        data={rows}
        margin={{ top: 8, right: 12, bottom: 0, left: -12 }}
        accessibilityLayer
      >
        <CartesianGrid vertical={false} strokeOpacity={0.25} />
        <XAxis
          dataKey="day"
          tickFormatter={shortDate}
          tickLine={false}
          axisLine={false}
          minTickGap={24}
          tickMargin={8}
        />
        <YAxis
          allowDecimals={false}
          tickLine={false}
          axisLine={false}
          width={44}
          tickFormatter={(value: number) => formatNumber.format(value)}
        />
        <ChartTooltip
          cursor={{ strokeOpacity: 0.4 }}
          content={
            <ChartTooltipContent
              className="min-w-48 gap-2"
              indicator="line"
              labelFormatter={(_, payload) => {
                const day = payload[0]?.payload?.day as string | undefined;
                return day ? longDate(day) : "";
              }}
            />
          }
        />
        <ChartLegend content={<ChartLegendContent />} />
        {Object.keys(config).map((key) => (
          <Line
            key={key}
            dataKey={key}
            type="monotone"
            stroke={`var(--color-${key})`}
            strokeWidth={2}
            dot={rows.length <= 31 ? { r: 3, strokeWidth: 0, fill: `var(--color-${key})` } : false}
            activeDot={{ r: 5, strokeWidth: 2, stroke: "var(--card)" }}
            isAnimationActive={false}
          />
        ))}
      </LineChart>
    </ChartContainer>
  );
}
