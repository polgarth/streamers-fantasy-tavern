import { describe, expect, it } from "vitest";
import { createCensor } from "@/lib/censor";

const censor = createCensor(["shit", "ass", "fuck", "son of a bitch"]);

describe("Banned word censor", () => {
  it("masks banned words with asterisks of the same length", () => {
    expect(censor("Well, shit happens.")).toBe("Well, **** happens.");
  });

  it("ignores case, look-alike characters and common suffixes", () => {
    expect(censor("SHIT, sh!t and $hit")).toBe("****, **** and ****");
    expect(censor("stop fucking around")).toBe("stop ******* around");
  });

  it("leaves words that merely contain a banned word", () => {
    expect(censor("A classic assassin passes the class")).toBe(
      "A classic assassin passes the class",
    );
  });

  it("masks multi-word phrases", () => {
    expect(censor("you son of a bitch")).toBe("you *** ** * *****");
  });

  it("returns text unchanged when the dictionary is empty", () => {
    expect(createCensor([])("anything goes")).toBe("anything goes");
  });
});
