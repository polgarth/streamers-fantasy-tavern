// Premium plan catalogue. The database decides who may use what
// (drizzle/migrations/0006_premium_entitlements.sql); this file only describes
// the features for the interface. Keep minTermMonths in step with premium_features.

export type PremiumTerm = 1 | 3 | 12;

export const premiumFeatures = {
  profile_stats: { label: "Profile visit statistics", description: "See how many people visit your profile, as numbers or a chart.", minTermMonths: 1 },
  viewer_push: { label: "Live notifications to your viewers", description: "Send a push notification to followers of your tag when you go live.", minTermMonths: 1 },
  custom_tag: { label: "Your own tag with a logo", description: "Viewers can follow your tag and wear it next to their name.", minTermMonths: 1 },
  frame_effects: { label: "Animated avatar frames", description: "Your avatar frame and the frames you give your viewers get the frame's effect: sparkles, a film-style glitch, crawling lightning, a shimmering aurora glow or smoke. Frames themselves are free; the effect stays for good, even after your plan ends.", minTermMonths: 3 },
  profile_customization: { label: "Extended profile customisation", description: "More ways to make your public profile your own.", minTermMonths: 3 },
  animated_avatar: { label: "Animated avatar", description: "An animated avatar everywhere your picture appears.", minTermMonths: 12 },
} as const satisfies Record<string, { label: string; description: string; minTermMonths: PremiumTerm }>;

export type PremiumFeature = keyof typeof premiumFeatures;

export const premiumFeatureKeys = Object.keys(premiumFeatures) as PremiumFeature[];

export const termLabels: Record<PremiumTerm, string> = { 1: "Monthly", 3: "3 months", 12: "Yearly" };

/** Features unlocked by an active period bought for the given term. */
export function featuresForTerm(term: PremiumTerm): PremiumFeature[] {
  return premiumFeatureKeys.filter((feature) => premiumFeatures[feature].minTermMonths <= term);
}

export function isPremiumFeature(value: string): value is PremiumFeature {
  return Object.hasOwn(premiumFeatures, value);
}
