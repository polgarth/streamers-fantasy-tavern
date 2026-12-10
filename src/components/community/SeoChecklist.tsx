import { CheckCircle2, CircleAlert, Search } from "lucide-react";
import { seoChecks } from "@/lib/seo-checks";
import { slugify } from "@/lib/format";
import { cn } from "@/lib/utils";

export function SeoChecklist(props: {
  title: string;
  excerpt: string;
  content: string;
  coverImageUrl: string;
  categorySlug: string | undefined;
}) {
  const checks = seoChecks(props);
  const passed = checks.filter((check) => check.ok).length;
  const title = props.title.trim() || "Your story title";
  return (
    <div className="panel p-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Search className="size-4 text-primary" />
          <h2 className="font-display text-lg font-semibold">Search preview</h2>
        </div>
        <span className="text-xs font-bold text-muted-foreground">
          {passed}/{checks.length} checks
        </span>
      </div>
      <div className="mt-4 rounded-md border bg-background/50 p-4">
        <p className="truncate text-xs text-muted-foreground">
          thecrystaltavern › blog › {slugify(props.title) || "your-story"}
        </p>
        <p className="mt-1 line-clamp-2 text-base font-semibold leading-snug text-crystal">
          {title.length > 60 ? `${title.slice(0, 57)}…` : title} | The Crystal Tavern
        </p>
        <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground">
          {props.excerpt.trim() || "Your short introduction appears here in search results."}
        </p>
      </div>
      <ul className="mt-4 grid grid-cols-1 gap-3">
        {checks.map((check) => (
          <li key={check.label} className="flex gap-2 text-sm">
            {check.ok ? (
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-label="Done" />
            ) : (
              <CircleAlert
                className="mt-0.5 size-4 shrink-0 text-primary"
                aria-label="To improve"
              />
            )}
            <span>
              <span className={cn("block", check.ok ? "text-foreground/85" : "font-semibold")}>
                {check.label}
              </span>
              {!check.ok && (
                <span className="block text-xs leading-5 text-muted-foreground">{check.hint}</span>
              )}
            </span>
          </li>
        ))}
      </ul>
      <details className="mt-5 border-t pt-4 text-sm">
        <summary className="cursor-pointer font-semibold">How to write posts people find</summary>
        <ul className="mt-3 grid grid-cols-1 list-disc gap-2 pl-5 text-xs leading-5 text-muted-foreground">
          <li>
            Answer one question a player would type into Google: "how to beat…", "best build for…",
            "where to find…".
          </li>
          <li>
            Use the exact game name, and the short form players use (FFXIV, TotK), in the title and
            opening lines.
          </li>
          <li>
            Guides and explainers keep bringing readers for years. News and reactions fade within
            weeks.
          </li>
          <li>Publish guides a few days before a big release or update, using the schedule.</li>
          <li>Link to your own older posts and forum threads on the same game.</li>
          <li>
            Share the post on your stream and socials. Every visit also leads readers to your
            channel.
          </li>
        </ul>
      </details>
    </div>
  );
}
