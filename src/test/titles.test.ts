import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The titles and thresholds agreed for the site, as seeded by 0016_titles_items.
const expected = [
  ["Novice Adventurer", "forum", 10],
  ["Party Member", "forum", 50],
  ["Guild Veteran", "forum", 100],
  ["Crystal Keeper", "forum", 200],
  ["Tavern Legend", "forum", 500],
  ["Bard", "blog", 3],
  ["Storyteller", "blog", 10],
  ["Sage", "blog", 20],
  ["Keeper of Tales", "blog", 40],
];

describe("titles", () => {
  it("seeds every title with its threshold", () => {
    const sql = readFileSync("drizzle/migrations/0016_titles_items.sql", "utf8");
    const seeded = [...sql.matchAll(/\('[a-z_]+', '([^']+)', '(forum|blog)', (\d+)\)/g)].map(
      (match) => [match[1], match[2], Number(match[3])],
    );
    expect(seeded).toEqual(expected);
  });
});
