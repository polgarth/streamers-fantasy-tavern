import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Hash, Plus, Save, X } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/format";
import { can } from "@/lib/permissions";
import {
  maxSearchTags,
  searchTagMaxLength,
  searchTagPattern,
  starterTags,
  tagKey,
  tagMatches,
  uniqueTags,
} from "@/lib/search-tags";
import { saveMySearchTags, tagCountsQuery } from "@/lib/search-tags.functions";
import { cn } from "@/lib/utils";

export const searchTagClass =
  "inline-flex max-w-full items-center gap-1 rounded-full border border-primary/30 bg-primary/5 px-2.5 py-1 text-xs font-semibold leading-4 text-foreground/85 transition-colors hover:border-primary hover:text-primary";

/** A streamer's search tags; each one opens everyone who shares it. */
export function SearchTagLinks({
  tags,
  className,
}: {
  tags: string[] | null | undefined;
  className?: string;
}) {
  if (!tags?.length) return null;
  return (
    <ul className={cn("flex min-w-0 flex-wrap gap-1.5", className)} aria-label="Tags">
      {tags.map((tag) => (
        <li key={tag} className="min-w-0 max-w-full">
          <Link
            to="/streamers"
            search={{ tag: tagKey(tag) }}
            className={searchTagClass}
            title={`Find streamers tagged ${tag}`}
          >
            <span className="truncate">#{tag}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** My profile and the Streamer panel: the keywords viewers can find you by. */
export function SearchTagsEditor() {
  const { profile, role, refresh } = useAuth();
  const queryClient = useQueryClient();
  const allowed = can(role, "stream_live");
  const { data: used } = useQuery({ ...tagCountsQuery(), enabled: allowed });
  const saved = profile?.search_tags;
  const [tags, setTags] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => setTags(saved ?? []), [saved]);
  if (!profile || !allowed) return null;

  const full = tags.length >= maxSearchTags;
  const own = new Set(tags.map(tagKey));
  const suggestions = uniqueTags([...(used ?? []).map((tag) => tag.label), ...starterTags])
    .filter((tag) => !own.has(tagKey(tag)) && tagMatches(tag, text))
    .slice(0, 8);

  /** Adds what was typed (several tags with commas). Returns the new list, or null if something is wrong. */
  function add(value: string) {
    const typed = value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
    const next = uniqueTags([...tags, ...typed]);
    if (next.some((tag) => !searchTagPattern.test(tag))) {
      toast.error(`Use 2 to ${searchTagMaxLength} letters, numbers or spaces for each tag`);
      return null;
    }
    if (next.length > maxSearchTags) {
      toast.error(`You can add up to ${maxSearchTags} tags`);
      return null;
    }
    setTags(next);
    setText("");
    return next;
  }

  async function save() {
    const next = add(text);
    if (!next) return;
    setBusy(true);
    try {
      await saveMySearchTags({ data: { tags: next } });
      await refresh();
      await Promise.all(
        [["search-tags"], ["streamers"], ["community-home"], ["public-profile"]].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      );
      toast.success("Tags saved");
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel p-6 sm:p-8">
      <div className="flex items-center gap-2">
        <Hash className="size-4 text-primary" />
        <p className="eyebrow">Get found</p>
      </div>
      <h2 className="display-title mt-3 text-2xl">Your tags</h2>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        Games you play, genres, your style. Viewers search for these words on the Streamers page.
        Add up to {maxSearchTags}, for example FFVIII, Fantasy, Cozy.
      </p>
      <form
        className="mt-6 grid grid-cols-1 gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (text.trim()) add(text);
          else void save();
        }}
      >
        {tags.length > 0 && (
          <ul className="flex min-w-0 flex-wrap gap-2" aria-label="Tags you've added">
            {tags.map((tag) => (
              <li key={tag} className="min-w-0 max-w-full">
                <button
                  type="button"
                  className={cn(searchTagClass, "min-h-8 cursor-pointer")}
                  aria-label={`Remove ${tag}`}
                  onClick={() => setTags(tags.filter((item) => item !== tag))}
                >
                  <span className="truncate">#{tag}</span>
                  <X className="size-3.5 shrink-0" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-end gap-2">
          <label className="form-label min-w-0 flex-1">
            Add a tag
            <input
              className="form-field"
              value={text}
              maxLength={120}
              disabled={full}
              onChange={(event) => setText(event.target.value)}
              placeholder={full ? "Remove a tag to add another" : "e.g. FFVIII"}
            />
          </label>
          <Button type="submit" variant="outline" disabled={full || !text.trim()}>
            <Plus />
            Add
          </Button>
        </div>
        {!full && suggestions.length > 0 && (
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground">Suggestions</span>
            {suggestions.map((tag) => (
              <button
                key={tag}
                type="button"
                className={cn(searchTagClass, "min-h-8 cursor-pointer border-dashed")}
                onClick={() => add(tag)}
              >
                <Plus className="size-3 shrink-0" />
                <span className="truncate">{tag}</span>
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" disabled={busy} onClick={() => void save()}>
            <Save />
            {busy ? "Saving…" : "Save tags"}
          </Button>
          <span className="text-xs tabular-nums text-muted-foreground">
            {tags.length} of {maxSearchTags}
          </span>
          {!!saved?.length && (
            <Button asChild variant="ghost" size="sm">
              <Link to="/streamers" search={{ tag: tagKey(saved[0]!) }}>
                See who shares #{saved[0]} <ExternalLink />
              </Link>
            </Button>
          )}
        </div>
      </form>
    </section>
  );
}
