export type AppRole = "user" | "streamer" | "moderator" | "admin";

export type Capability =
  | "participate"
  | "publish"
  | "stream_live"
  | "moderate"
  | "manage_roles"
  | "manage_categories";

const roleCapabilities: Record<AppRole, readonly Capability[]> = {
  user: ["participate"],
  streamer: ["participate", "publish", "stream_live"],
  moderator: ["participate", "moderate"],
  admin: ["participate", "publish", "stream_live", "moderate", "manage_roles", "manage_categories"],
};

export function can(role: AppRole | null | undefined, capability: Capability) {
  return role ? roleCapabilities[role].includes(capability) : false;
}

export function highestRole(roles: string[]): AppRole | null {
  if (roles.includes("admin")) return "admin";
  if (roles.includes("moderator")) return "moderator";
  if (roles.includes("streamer")) return "streamer";
  if (roles.includes("user")) return "user";
  return null;
}

export const roleLabels: Record<AppRole, string> = {
  user: "Adventurer",
  streamer: "Streamer",
  moderator: "Moderator",
  admin: "Administrator",
};
