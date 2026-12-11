import { useEffect, useState } from "react";
import { sanitizeProfileCss } from "@/lib/profile-css";

/** Adds a member's filtered, scoped CSS to the page (browser only). */
export function ProfileCustomStyle({ css }: { css: string | undefined }) {
  const [safe, setSafe] = useState("");
  useEffect(() => setSafe(sanitizeProfileCss(css ?? "")), [css]);
  return safe ? <style data-profile-css>{safe}</style> : null;
}
