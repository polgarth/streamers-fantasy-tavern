import { roleLabels, type AppRole } from "@/lib/permissions";

export type AvatarRing = { className: string; label: string };

/**
 * Avatar border by role: admin pulsing red, moderator orange with a gentle pulse,
 * streamer azure and content creator violet (both pulsing like admin while live), member green.
 * Classes live in styles.css (.avatar-ring-*).
 */
export function avatarRing(
  person: { role?: AppRole | null; is_live?: boolean | null } | null | undefined,
): AvatarRing | null {
  const role = person?.role;
  if (!role) return null;
  const live = Boolean(person?.is_live);
  const label = live ? `${roleLabels[role]}, streaming live` : roleLabels[role];
  const className =
    (role === "streamer" || role === "creator") && live
      ? `avatar-ring avatar-ring-${role} avatar-ring-live`
      : `avatar-ring avatar-ring-${role}`;
  return { className, label };
}
