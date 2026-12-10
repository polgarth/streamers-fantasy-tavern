import { formatDate } from "@/lib/format";
import type { Sanction } from "@/lib/community-types";

/** Lengths offered for a mute or ban; null is for good (administrators only). */
export const sanctionDays = [1, 3, 7, 14, 30] as const;

export const sanctionNames = { warning: "Warning", mute: "Mute", ban: "Ban" } as const;
export const sanctionHelp = {
  warning: "Recorded on the member's account. Nothing is blocked.",
  mute: "Can still read threads and posts, but can't post, comment, reply or vote.",
  ban: 'Signed out at once and can\'t sign in. Sees a "banned" page instead of the site.',
} as const;

/** "Muted until 7 Dec 2026", "Banned for good", "Warning". */
export function sanctionLabel(sanction: Pick<Sanction, "kind" | "expires_at">) {
  if (sanction.kind === "warning") return "Warning";
  const verb = sanction.kind === "mute" ? "Muted" : "Banned";
  return sanction.expires_at
    ? `${verb} until ${formatDate(sanction.expires_at)}`
    : `${verb} for good`;
}
