// Premium plan catalogue. The database decides who may use what
// (drizzle/migrations/0006_premium_entitlements.sql); this file only describes
// the features for the interface. Keep minTermMonths in step with premium_features.

export type PremiumTerm = 1 | 3 | 12;

export const premiumFeatures = {
  profile_stats: { label: "Profile visit statistics", description: "See how many people visit your profile, as numbers or a chart.", minTermMonths: 1 },
  viewer_push: { label: "Live notifications to your viewers", description: "Send a push notification to followers of your tag when you go live.", minTermMonths: 1 },
  custom_tag: { label: "Your own tag with a logo", description: "Viewers can follow your tag and wear it next to their name.", minTermMonths: 1 },
  premium_frame: { label: "Avatar frames for your viewers", description: "Give your avatar frame to your most loyal viewers: up to 10% of your tag's followers at a time.", minTermMonths: 3 },
  frame_effects: { label: "Sparkling frames", description: "Frames you give sparkle in their colour. Sparkles stay on frames given while you had the yearly plan.", minTermMonths: 12 },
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
