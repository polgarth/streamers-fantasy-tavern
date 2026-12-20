import { useState, type CSSProperties, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Radio } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  calendarWeek,
  formatClock,
  formatDay,
  offsetLabel,
  offsetMinutes,
  scheduleAccents,
  weekdayNames,
  type CalendarDay,
  type Occurrence,
  type ScheduleLook,
  type StreamSchedule,
} from "@/lib/schedule";
import { cn } from "@/lib/utils";

/** How many weeks ahead visitors can page through. */
const weeksAhead = 3;

const monthFormat = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" });
const monthName = (day: CalendarDay) =>
  monthFormat.format(new Date(Date.UTC(day.year, day.month - 1, day.day)));

function weekLabel(days: CalendarDay[]) {
  const first = days[0]!;
  const last = days[6]!;
  return first.month === last.month
    ? `${first.day}–${last.day} ${monthName(last)}`
    : `${first.day} ${monthName(first)} – ${last.day} ${monthName(last)}`;
}

/**
 * A week of streams as a planner: seven day columns with dates and times
 * (a list of days on phones). Its frame and paper are see-through shades of
 * black or white, so on any background they become a darker or lighter
 * version of that colour; the accent colour marks today and the times.
 */
export function ScheduleCalendar({
  schedule,
  look,
  now,
  viewerZone,
  actions,
}: {
  schedule: StreamSchedule;
  look: ScheduleLook;
  /** Null while the page is rendered on the server. */
  now: Date | null;
  viewerZone: string | null;
  /** Extra buttons on each stream (the Streamer panel uses this to skip dates). */
  actions?: (item: Occurrence) => ReactNode;
}) {
  const [week, setWeek] = useState(0);
  const zone = viewerZone ?? schedule.timezone ?? "UTC";
  const days = now ? calendarWeek(schedule, now, zone, week) : [];
  const style = {
    "--cal-accent": scheduleAccents[look.accent],
    "--cal-ink": look.tone === "light" ? "white" : "black",
  } as CSSProperties;
  const streamerZone = schedule.timezone ?? zone;
  const sameZone = !now || offsetMinutes(now, zone) === offsetMinutes(now, streamerZone);

  return (
    <section
      className={cn("schedule-cal pc-schedule", look.tone === "light" && "is-light")}
      style={style}
      aria-label="Stream schedule"
    >
      <div className="schedule-cal-sheet">
        <header className="flex flex-col items-center gap-3 px-4 pt-6 text-center sm:px-8">
          <p className="schedule-cal-title">
            <span aria-hidden="true" />
            Stream schedule
            <span aria-hidden="true" />
          </p>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8"
              aria-label="Previous week"
              disabled={week === 0}
              onClick={() => setWeek(week - 1)}
            >
              <ChevronLeft />
            </Button>
            <p
              className="min-w-40 font-display text-sm font-semibold tabular-nums"
              aria-live="polite"
            >
              {days.length ? weekLabel(days) : " "}
              {week === 0 && <span className="schedule-cal-muted ml-2 text-xs">this week</span>}
            </p>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8"
              aria-label="Next week"
              disabled={week === weeksAhead}
              onClick={() => setWeek(week + 1)}
            >
              <ChevronRight />
            </Button>
          </div>
          <p className="schedule-cal-muted text-xs">
            {viewerZone ? "In your time" : "In the streamer's time"} ({zone.replaceAll("_", " ")}
            {now ? `, ${offsetLabel(offsetMinutes(now, zone))}` : ""})
            {!sameZone && (
              <>
                . The streamer plans in {streamerZone.replaceAll("_", " ")}
                {now ? ` (${offsetLabel(offsetMinutes(now, streamerZone))})` : ""}
              </>
            )}
            .
          </p>
        </header>
        <ol className="schedule-cal-grid">
          {(days.length
            ? days
            : weekdayNames.map(
                (_, index) => ({ key: String(index), weekday: index + 1 }) as CalendarDay,
              )
          ).map((day) => (
            <li key={day.key} className={cn("schedule-cal-day", day.today && "is-today")}>
              <div className="schedule-cal-date">
                <span className="schedule-cal-weekday">
                  <span className="lg:hidden">{weekdayNames[day.weekday - 1]!.slice(0, 3)}</span>
                  <span className="hidden lg:inline">{weekdayNames[day.weekday - 1]}</span>
                </span>
                {day.day ? (
                  <span className="schedule-cal-number" aria-label={`${day.day} ${monthName(day)}`}>
                    {day.day}
                  </span>
                ) : null}
              </div>
              <div className="schedule-cal-items">
                {day.items?.length ? (
                  <ul className="grid gap-2">
                    {day.items.map((item) => {
                      const live = !item.skipped && now && item.start <= now && item.end > now;
                      const past = now && item.end <= now;
                      return (
                        <li
                          key={item.key}
                          className={cn(
                            "schedule-cal-stream",
                            item.skipped && "is-skipped",
                            past && !live && "is-past",
                            live && "is-live",
                          )}
                        >
                          <p className="schedule-cal-time">
                            {formatClock(item.start, zone)}–{formatClock(item.end, zone)}
                          </p>
                          {item.title && <p className="schedule-cal-what">{item.title}</p>}
                          <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.65rem] font-semibold uppercase tracking-wider">
                            {live && (
                              <span className="inline-flex items-center gap-1 text-destructive">
                                <Radio className="size-3 animate-pulse" />
                                On now
                              </span>
                            )}
                            {item.skipped && <span className="schedule-cal-muted">Skipped</span>}
                            {!item.slotId && <span className="schedule-cal-accent">Special</span>}
                          </p>
                          {!sameZone && (
                            <p className="schedule-cal-muted text-[0.65rem] tabular-nums">
                              Streamer: {formatDay(item.start, streamerZone, false)}{" "}
                              {formatClock(item.start, streamerZone)}
                            </p>
                          )}
                          {actions?.(item)}
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="schedule-cal-muted text-xs lg:sr-only">No stream</p>
                )}
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
