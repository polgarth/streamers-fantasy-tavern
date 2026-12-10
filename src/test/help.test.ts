import { describe, expect, it } from "vitest";
import { helpTopics, normalise, searchHelp } from "@/lib/help";

const ids = (query: string) =>
  searchHelp(query).flatMap((topic) => topic.entries.map((entry) => entry.id));

describe("help search", () => {
  it("returns everything for an empty query", () => {
    expect(searchHelp("  ")).toEqual(helpTopics);
  });

  it("finds answers by words from the text and keywords", () => {
    expect(ids("frame")).toContain("wear-frame");
    expect(ids("become streamer")).toContain("apply");
    expect(ids("redmi")).toEqual(["notifications-not-arriving"]);
  });

  it("needs every word, in any order", () => {
    expect(ids("streamer become")).toContain("apply");
    expect(ids("frame zzzz")).toEqual([]);
  });

  it("ignores case and accents", () => {
    expect(normalise("Zażółć GĘŚLĄ")).toBe("zazolc gesla");
    expect(ids("FRAME")).toEqual(ids("frame"));
  });

  it("ranks matches in the question first", () => {
    const [first] = searchHelp("notifications").flatMap((topic) => topic.entries);
    expect(first?.question.toLowerCase()).toContain("notif");
  });

  it("has unique anchors", () => {
    const all = helpTopics.flatMap((topic) => topic.entries.map((entry) => entry.id));
    expect(new Set(all).size).toBe(all.length);
  });
});
