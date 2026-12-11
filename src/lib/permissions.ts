export type AppRole = "user" | "streamer" | "creator" | "moderator" | "admin";

export type Capability =
  | "participate"
  | "publish"
  | "stream_live"
  | "moderate"
  | "manage_roles"
  | "manage_categories"
  | "see_presence";

const roleCapabilities: Record<AppRole, readonly Capability[]> = {
  user: ["participate"],
  streamer: ["participate", "publish", "stream_live", "see_presence"],
  // Content creators have everything a streamer has; only the rank differs.
  creator: ["participate", "publish", "stream_live", "see_presence"],
  moderator: ["participate", "moderate", "see_presence"],
  admin: [
    "participate",
    "publish",
    "stream_live",
    "moderate",
    "manage_roles",
    "manage_categories",
    "see_presence",
  ],
};

export function can(role: AppRole | null | undefined, capability: Capability) {
  return role ? roleCapabilities[role].includes(capability) : false;
}

export function highestRole(roles: string[]): AppRole | null {
  if (roles.includes("admin")) return "admin";
  if (roles.includes("moderator")) return "moderator";
  if (roles.includes("streamer")) return "streamer";
  if (roles.includes("creator")) return "creator";
  if (roles.includes("user")) return "user";
  return null;
}

export const roleLabels: Record<AppRole, string> = {
  user: "Adventurer",
  streamer: "Streamer",
  creator: "Content creator",
  moderator: "Moderator",
  admin: "Administrator",
};
