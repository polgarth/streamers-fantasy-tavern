import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  featuresForTerm,
  isPremiumFeature,
  periodEnd,
  premiumFeatureKeys,
  premiumFeatures,
} from "@/lib/premium";

describe("Premium plans", () => {
  it("unlock more with longer terms", () => {
    expect(featuresForTerm(1)).toEqual(["profile_stats", "viewer_push", "custom_tag"]);
    expect(featuresForTerm(3)).toEqual([
      "profile_stats",
      "viewer_push",
      "custom_tag",
      "frame_effects",
      "profile_customization",
      "polls",
    ]);
    expect(featuresForTerm(12)).toEqual(premiumFeatureKeys);
  });

  it("recognise only known features", () => {
    expect(isPremiumFeature("profile_stats")).toBe(true);
    expect(isPremiumFeature("toString")).toBe(false);
    expect(isPremiumFeature("admin")).toBe(false);
  });

  it("have no end date when given for good", () => {
    expect(periodEnd("infinity")).toBeNull();
    expect(periodEnd("2027-01-20T12:00:00+00:00")).toBe("2027-01-20T12:00:00+00:00");
  });

  it("match the database's feature list", () => {
    // Features are seeded in 0006; later migrations add, change or remove them, in order.
    const migration = [
      "0006_premium_entitlements",
      "0013_avatar_frames",
      "0014_frames_free",
      "0028_legendary_effects",
      "0029_yearly_more_gifts",
      "0030_legend_badge",
      "0031_featured_streamers",
      "0052_polls",
    ]
      .map((name) =>
        readFileSync(resolve(__dirname, `../../drizzle/migrations/${name}.sql`), "utf8"),
      )
      .join("\n");
    const seeded: Record<string, number> = {};
    for (const match of migration.matchAll(
      /\('([a-z_]+)', (1|3|12)\)|delete from public\.premium_features where feature = '([a-z_]+)'/g,
    )) {
      if (match[3]) delete seeded[match[3]];
      else if (match[1]) seeded[match[1]] = Number(match[2]);
    }
    expect(seeded).toEqual(
      Object.fromEntries(
        premiumFeatureKeys.map((key) => [key, premiumFeatures[key].minTermMonths]),
      ),
    );
  });
});
