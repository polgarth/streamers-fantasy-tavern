import { usePresence } from "@/components/presence-provider";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/** Live visitor count for staff and streamers. Visibility is decided by the caller. */
export function OnlineIndicator() {
  const { online, members, guests, pages } = usePresence();
  const label = `${online} ${online === 1 ? "person" : "people"} on the site right now`;
  return (
    <Popover>
      <PopoverTrigger
        className="inline-flex h-9 items-center gap-2 rounded-md border border-border px-2.5 text-xs font-semibold tabular-nums text-foreground/90 transition hover:border-primary/50"
        aria-label={label}
      >
        <span className="relative flex size-2">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-crystal/60 motion-reduce:animate-none" />
          <span className="relative inline-flex size-2 rounded-full bg-crystal" />
        </span>
        {online}
        <span className="hidden text-muted-foreground sm:inline">online</span>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64">
        <p className="text-sm font-semibold">{label}</p>
        <dl className="mt-3 grid grid-cols-2 gap-2 text-center">
          <div className="rounded-md bg-muted px-2 py-2">
            <dt className="text-[0.65rem] uppercase tracking-widest text-muted-foreground">
              Members
            </dt>
            <dd className="mt-1 text-lg font-bold tabular-nums">{members}</dd>
          </div>
          <div className="rounded-md bg-muted px-2 py-2">
            <dt className="text-[0.65rem] uppercase tracking-widest text-muted-foreground">
              Guests
            </dt>
            <dd className="mt-1 text-lg font-bold tabular-nums">{guests}</dd>
          </div>
        </dl>
        {pages.length > 0 && (
          <>
            <p className="mt-4 text-[0.65rem] uppercase tracking-widest text-muted-foreground">
              Busiest pages
            </p>
            <ul className="mt-2 grid grid-cols-1 gap-1.5 text-sm">
              {pages.map((page) => (
                <li key={page.path} className="flex items-center justify-between gap-3">
                  <span className="truncate font-mono text-xs text-foreground/85">{page.path}</span>
                  <span className="tabular-nums text-muted-foreground">{page.count}</span>
                </li>
              ))}
            </ul>
          </>
        )}
        <p className="mt-4 text-xs leading-5 text-muted-foreground">
          Counts browsers with the site open. Several tabs count once.
        </p>
      </PopoverContent>
    </Popover>
  );
}
