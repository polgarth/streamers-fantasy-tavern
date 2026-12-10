// Masks banned words with asterisks. Matches whole words only (so "Scunthorpe"
// or "class" stay intact), tolerates common letter swaps like "@" for "a",
// spacing inside phrases and simple English suffixes ("-s", "-ing", "-ers").

const lookalikes: Record<string, string> = {
  a: "[a@4]",
  e: "[e3]",
  i: "[i1!|]",
  l: "[l1|]",
  o: "[o0]",
  s: "[s$5]",
  t: "[t7+]",
};

function wordPattern(word: string) {
  return word
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .map((part) =>
      [...part]
        .map((char) => lookalikes[char] ?? char.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
        .join(""),
    )
    .join("[\\s_-]*");
}

export type Censor = (text: string) => string;

export function createCensor(words: readonly string[]): Censor {
  const patterns = [...new Set(words.map((word) => word.trim().toLowerCase()).filter(Boolean))]
    .sort((a, b) => b.length - a.length)
    .map(wordPattern);
  if (!patterns.length) return (text) => text;
  const matcher = new RegExp(
    `(?<![\\p{L}\\p{N}])(?:${patterns.join("|")})(?:s|es|ed|er|ers|ing|in|y)?(?![\\p{L}\\p{N}])`,
    "giu",
  );
  return (text) => text.replace(matcher, (match) => match.replace(/\S/g, "*"));
}
