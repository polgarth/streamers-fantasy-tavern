import { describe, expect, it } from "vitest";
import { seoChecks } from "@/lib/seo-checks";
import { breadcrumbs, seo } from "@/lib/seo";

const words = (count: number, opening: string) => `${opening} ${Array.from({ length: count }, () => "adventure").join(" ")}`;

describe("Blog SEO checklist", () => {
  it("passes a well-prepared Zelda guide", () => {
    const checks = seoChecks({
      title: "Tears of the Kingdom: every shrine on the sky islands",
      excerpt: "A complete route through the sky island shrines in Tears of the Kingdom, with puzzle tips for each one.",
      content: words(650, "In Tears of the Kingdom the sky islands hide some of the trickiest shrines."),
      coverImageUrl: "https://example.com/cover.jpg",
      categorySlug: "zelda",
    });
    expect(checks.every((check) => check.ok)).toBe(true);
  });

  it("flags a short post that never names the game", () => {
    const checks = seoChecks({ title: "My thoughts", excerpt: "Some thoughts.", content: words(50, "Today I played a bit."), coverImageUrl: "", categorySlug: "final-fantasy" });
    expect(checks.filter((check) => !check.ok)).toHaveLength(6);
  });
});

describe("Public address", () => {
  it("uses the public domain for canonical links and leaves test pages out", () => {
    const head = seo("Welcome", "Hello", { path: "/forum/welcome" });
    expect(head.links).toContainEqual({ rel: "canonical", href: "https://thecrystaltavern.com/forum/welcome" });
    expect(head.meta).not.toContainEqual({ name: "robots", content: "noindex, nofollow" });
    const test = seo("Testtest", "Test", { path: "/forum/testtest" });
    expect(test.meta).toContainEqual({ name: "robots", content: "noindex, nofollow" });
  });
});

describe("Page metadata", () => {
  it("marks private pages noindex and trims long descriptions", () => {
    const head = seo("Creator Studio", "x".repeat(200), { noindex: true });
    expect(head.meta).toContainEqual({ name: "robots", content: "noindex, nofollow" });
    const description = head.meta.find((item) => item["name"] === "description")?.["content"];
    expect(description?.length).toBeLessThanOrEqual(160);
  });

  it("adds JSON-LD with the schema.org context", () => {
    const head = seo("Forum", "Talk about games.", { jsonLd: breadcrumbs([{ name: "Home", path: "/" }]) });
    const json = JSON.parse(head.scripts[0]!.children);
    expect(json["@context"]).toBe("https://schema.org");
    expect(json["@type"]).toBe("BreadcrumbList");
  });
});
