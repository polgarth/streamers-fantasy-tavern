import { describe, expect, it } from "vitest";
import { countTags, findPeople, tagKey, tagLabel, tagMatches, uniqueTags } from "@/lib/search-tags";

const person = (username: string, search_tags: string[], bio = "") => ({
  username,
  display_name: username,
  bio,
  search_tags,
});

describe("search tags", () => {
  it("treats spellings of one game as the same tag", () => {
    for (const spelling of ["FF8", "ffviii", "Final Fantasy VIII", "#final fantasy 8", "FF VIII"])
      expect(tagLabel(spelling)).toBe("FFVIII");
    expect(tagKey("Final Fantasy VIII")).toBe("ffviii");
    expect(tagLabel("ff7 remake")).toBe("FFVII Remake");
    expect(tagLabel("final fantasy x-2")).toBe("FFX-2");
    expect(tagLabel("wiedźmin 3")).toBe("The Witcher 3");
    expect(tagLabel("dungeons & dragons")).toBe("D&D");
  });

  it("gives the same label when it's applied twice", () => {
    for (const tag of ["FF8", "ff7 remake", "ffx2", "Cosy games", "Elden Ring", "bg3", "dnd"])
      expect(tagLabel(tagLabel(tag))).toBe(tagLabel(tag));
  });

  it("keeps other tags as typed and drops repeats", () => {
    expect(uniqueTags(["Elden  Ring", "elden ring", "FF8", "FFVIII", " "])).toEqual([
      "Elden Ring",
      "FFVIII",
    ]);
  });

  it("finds a tag by any of its spellings", () => {
    expect(tagMatches("FFVIII", "final fantasy")).toBe(true);
    expect(tagMatches("FFVIII", "final fantasy 8")).toBe(true);
    expect(tagMatches("The Witcher", "wiedź")).toBe(true);
    expect(tagMatches("Cozy", "zelda")).toBe(false);
  });

  it("counts tags, most used first", () => {
    expect(countTags([person("a", ["FF8", "Cozy"]), person("b", ["FFVIII"])])).toEqual([
      { key: "ffviii", label: "FFVIII", count: 2 },
      { key: "cozy", label: "Cozy", count: 1 },
    ]);
  });

  it("finds people by tags, names and descriptions", () => {
    const people = [
      person("anna", ["FFVII", "Cozy"]),
      person("bob", ["FFVIII", "Cozy"]),
      person("celes", [], "I play Zelda"),
    ];
    const names = (query: string, keys: string[] = []) =>
      findPeople(people, query, keys).map((item) => item.username);
    expect(names("")).toEqual(["anna", "bob", "celes"]);
    expect(names("ff7")).toEqual(["anna"]);
    expect(names("final fantasy vii")).toEqual(["anna"]);
    expect(names("final fantasy")).toEqual(["anna", "bob"]);
    expect(names("zelda")).toEqual(["celes"]);
    expect(names("bob")).toEqual(["bob"]);
    expect(names("", ["cozy"])).toEqual(["anna", "bob"]);
    expect(names("", ["cozy", "ffviii"])).toEqual(["bob"]);
    expect(names("nobody")).toEqual([]);
  });
});
