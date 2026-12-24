// Premium plan catalogue. The database decides who may use what
// (drizzle/migrations/0006_premium_entitlements.sql); this file only describes
// the features for the interface. Keep minTermMonths in step with premium_features.

export type PremiumTerm = 1 | 3 | 12;

export const premiumFeatures = {
  profile_stats: {
    label: "Profile visit statistics",
    description: "See how many people visit your profile, as numbers or a chart.",
    minTermMonths: 1,
  },
  viewer_push: {
    label: "Live notifications to your viewers",
    description: "Send a push notification to your followers when you go live.",
    minTermMonths: 1,
  },
  custom_tag: {
    label: "Your own fan badge with a logo",
    description: "Your followers can wear your fan badge next to their name.",
    minTermMonths: 1,
  },
  frame_effects: {
    label: "Rare frame effects",
    description:
      "Your avatar frame and the frames you give your viewers get an effect: sparkles, a film-style glitch, crawling lightning, a shimmering aurora glow or smoke, in the colour you like. Frames themselves are free; the effect stays for good, even after your plan ends.",
    minTermMonths: 3,
  },
  profile_customization: {
    label: "Extended profile customisation",
    description: "More ways to make your public profile your own.",
    minTermMonths: 3,
  },
  polls: {
    label: "Polls",
    description:
      "Ask your viewers on your profile: one or several answers, their own answers, anonymous voting and a time limit.",
    minTermMonths: 3,
  },
  legendary_effects: {
    label: "Legendary frame effects",
    description:
      "A ring of runes turning round your frame, or crystals orbiting your avatar. For your frame and the frames you give, while your yearly plan lasts.",
    minTermMonths: 12,
  },
  more_frame_gifts: {
    label: "Twice as many frames to give",
    description:
      "Give your frame to 20% of your followers (at least 3) instead of 10% (at least 1).",
    minTermMonths: 12,
  },
  legend_badge: {
    label: "Legend badge",
    description:
      "A gold Legend badge next to your name everywhere on the Tavern, while your yearly plan lasts. You can hide it.",
    minTermMonths: 12,
  },
  featured_streamer: {
    label: "Featured on the home page",
    description:
      "Your profile in Featured streamers on the home page, and first among live streams when you're live, while your yearly plan lasts.",
    minTermMonths: 12,
  },
  animated_avatar: {
    label: "Animated avatar",
    description: "An animated avatar everywhere your picture appears.",
    minTermMonths: 12,
  },
} as const satisfies Record<
  string,
  { label: string; description: string; minTermMonths: PremiumTerm }
>;

export type PremiumFeature = keyof typeof premiumFeatures;

export const premiumFeatureKeys = Object.keys(premiumFeatures) as PremiumFeature[];

export const termLabels: Record<PremiumTerm, string> = {
  1: "Monthly",
  3: "3 months",
  12: "Yearly",
};

/** A period's end date, or null for a plan given for good (Postgres 'infinity', which isn't a valid Date). */
export function periodEnd(endsAt: string): string | null {
  return Number.isFinite(Date.parse(endsAt)) ? endsAt : null;
}

/** Features unlocked by an active period bought for the given term. */
export function featuresForTerm(term: PremiumTerm): PremiumFeature[] {
  return premiumFeatureKeys.filter((feature) => premiumFeatures[feature].minTermMonths <= term);
}

export function isPremiumFeature(value: string): value is PremiumFeature {
  return Object.hasOwn(premiumFeatures, value);
}
