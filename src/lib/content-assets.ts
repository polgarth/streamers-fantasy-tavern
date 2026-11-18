import crystalLegacy from "@/assets/blog-crystal-legacy.jpg";
import wildRealms from "@/assets/blog-wild-realms.jpg";
import dragonHunt from "@/assets/blog-dragon-hunt.jpg";

export const editorialImages: Record<string, string> = {
  "crystal-legacy": crystalLegacy,
  "wild-realms": wildRealms,
  "dragon-hunt": dragonHunt,
};

export function coverImage(value: string | null) {
  if (!value) return crystalLegacy;
  return editorialImages[value] ?? value;
}
