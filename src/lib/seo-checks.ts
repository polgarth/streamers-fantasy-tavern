import { findGameHub } from "@/lib/games";

export type SeoCheck = { ok: boolean; label: string; hint: string };

export function seoChecks({
  title,
  excerpt,
  content,
  coverImageUrl,
  categorySlug,
}: {
  title: string;
  excerpt: string;
  content: string;
  coverImageUrl: string;
  categorySlug: string | undefined;
}): SeoCheck[] {
  const hub = categorySlug ? findGameHub(categorySlug) : null;
  const words = content.trim().split(/\s+/).filter(Boolean);
  const opening = words.slice(0, 100).join(" ").toLowerCase();
  const terms = hub ? [hub.name.toLowerCase(), ...hub.keywords] : [];
  const mentions = (text: string) => terms.some((term) => text.toLowerCase().includes(term));
  return [
    {
      ok: title.length >= 30 && title.length <= 60,
      label: `Title length: ${title.length} characters`,
      hint: "Aim for 30–60 characters so Google shows the whole title.",
    },
    {
      ok: !hub || mentions(title),
      label: hub ? `Title names ${hub.name} or a game from it` : "Title names the game",
      hint: 'Players search by game name, e.g. "FF7 Rebirth" or "Tears of the Kingdom".',
    },
    {
      ok: excerpt.length >= 70 && excerpt.length <= 160,
      label: `Introduction: ${excerpt.length} characters`,
      hint: "The introduction becomes the search snippet. 70–160 characters fit best.",
    },
    {
      ok: !hub || mentions(opening),
      label: "Game named in the first 100 words",
      hint: "Say early what the story is about, in the words a player would search for.",
    },
    {
      ok: words.length >= 600,
      label: `${words.length} words`,
      hint:
        words.length < 300
          ? "Very short posts rarely rank. Guides of 600+ words do much better."
          : "Good start. Guides of 600+ words tend to rank better.",
    },
    {
      ok: coverImageUrl.trim().length > 0,
      label: "Cover image added",
      hint: "A cover image appears when the post is shared on Discord, X or Facebook.",
    },
  ];
}
