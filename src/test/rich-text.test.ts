import { describe, expect, it } from "vitest";
import { parseRichText, stripRichText } from "@/lib/rich-text";

describe("rich text", () => {
  it("parses nested tags", () => {
    expect(parseRichText("a [b]bold [i]both[/i][/b] z")).toEqual([
      { type: "text", text: "a " },
      {
        type: "tag",
        tag: "b",
        children: [
          { type: "text", text: "bold " },
          { type: "tag", tag: "i", children: [{ type: "text", text: "both" }] },
        ],
      },
      { type: "text", text: " z" },
    ]);
  });

  it("allows only named colours and three sizes", () => {
    expect(parseRichText("[color=gold]x[/color]")[0]).toMatchObject({
      tag: "color",
      value: "gold",
    });
    expect(parseRichText("[color=red]x[/color]")).toEqual([
      { type: "text", text: "[color=red]x[/color]" },
    ]);
    expect(parseRichText("[size=3]x[/size]")[0]).toMatchObject({ tag: "size", value: "3" });
    expect(stripRichText("[size=9]x[/size]")).toBe("[size=9]x[/size]");
  });

  it("keeps stray closing tags as text and closes open tags at the end", () => {
    expect(stripRichText("a[/b] [u]b")).toBe("a[/b] b");
    expect(parseRichText("[center]hi")[0]).toMatchObject({ tag: "center" });
  });

  it("strips formatting for counts and previews", () => {
    expect(stripRichText("[center][b]Title[/b][/center]\nText")).toBe("Title\nText");
  });
});
