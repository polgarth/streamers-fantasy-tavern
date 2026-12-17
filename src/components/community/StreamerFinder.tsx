import { Link, useNavigate } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { searchTagClass } from "@/components/community/SearchTags";
import type { TagCount } from "@/lib/search-tags";

/** Home page: a slim search bar that opens the Streamers page with the results. */
export function StreamerFinder({ tags }: { tags: TagCount[] }) {
  const navigate = useNavigate();
  return (
    <section aria-labelledby="finder-title" className="border-b bg-card/20">
      <div className="section-shell flex flex-col gap-4 py-6 lg:flex-row lg:items-center lg:gap-6">
        <h2 id="finder-title" className="shrink-0 font-editorial text-2xl font-bold">
          Find a streamer
        </h2>
        {/* A plain GET form, so it also works before the page's scripts load. */}
        <form
          action="/streamers"
          role="search"
          className="flex min-w-0 gap-2 lg:w-96 lg:shrink-0"
          onSubmit={(event) => {
            event.preventDefault();
            const q = String(new FormData(event.currentTarget).get("q") ?? "").trim();
            void navigate({ to: "/streamers", search: q ? { q } : {} });
          }}
        >
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Search streamers by game, style or name</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              name="q"
              className="form-field mt-0 pl-9"
              placeholder="Game, style or name"
            />
          </label>
          <Button type="submit" className="h-auto">
            Search
          </Button>
        </form>
        {tags.length > 0 && (
          <ul className="flex min-w-0 flex-wrap gap-2" aria-label="Popular tags">
            {tags.map((tag) => (
              <li key={tag.key} className="min-w-0 max-w-full">
                <Link to="/streamers" search={{ tag: tag.key }} className={searchTagClass}>
                  <span className="truncate">#{tag.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
