// Categorical slots, validated for the dark card surface (#0a1829): all-pairs CVD ΔE ≥ 9.4, contrast ≥ 3:1.
// The same measure keeps the same colour everywhere.
export const seriesColors = { visits: "#3987e5", unique: "#d95926", bots: "#199e70" } as const;

export type DayRow = { day: string } & Record<string, number | string>;
export type TrafficView = "numbers" | "chart";

export const rangeOptions = [7, 14, 30, 90, 365];

export const formatNumber = new Intl.NumberFormat("en-US");

export function sumOf(rows: DayRow[], key: string) {
  return rows.reduce((total, row) => total + Number(row[key] ?? 0), 0);
}
