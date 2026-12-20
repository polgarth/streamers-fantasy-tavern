/**
 * Custom profile CSS, made safe to show. Runs in the browser only: the CSS is
 * parsed by the browser itself (CSSStyleSheet), then rebuilt from an allow-list:
 *
 * - every selector is scoped to the styled parts of the profile (`.pc-scope`), so it
 *   can't touch the site header, footer, menus, other pages or the Follow and
 *   Message bar; on those parts themselves only looks (colours, backgrounds,
 *   fonts, borders, variables) are allowed;
 * - no @import, @font-face or other at-rules except @media, @supports and
 *   @keyframes (keyframe names are prefixed so they can't replace the site's own);
 * - no `position: fixed` or `sticky`, and the box clips anything drawn outside it;
 * - images only over https from a few trusted hosts, so a profile can't load
 *   trackers that see visitors' IP addresses;
 * - no old script-like values (expression(), javascript:, behavior, -moz-binding).
 */

export const customCssMaxLength = 10_000;
/** The styled parts of the profile (top area and body). Follow and Message sit between them, outside. */
export const profileCssScope = ".pc-scope";

/** On the styled parts themselves only looks are allowed, never size, position or visibility. */
const rootProperty =
  /^(--[\w-]+|color|background(-[a-z-]+)?|font(-[a-z-]+)?|letter-spacing|line-height|text-[a-z-]+|border(-[a-z-]+)?|accent-color|caret-color)$/i;

/** Hosts a profile may load images from. */
export const allowedImageHosts = [
  "i.imgur.com",
  "media.tenor.com",
  "media.giphy.com",
  "i.ibb.co",
  "rugemymjkobxdtacvbke.supabase.co",
  "thecrystaltavern.com",
];

const blockedValue =
  /expression\s*\(|javascript:|vbscript:|image-set\s*\(|(^|[^-\w])src\s*\(|@import/i;
const blockedProperties = new Set(["behavior", "-moz-binding"]);

function allowedUrl(raw: string) {
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && allowedImageHosts.includes(url.hostname);
  } catch {
    return false;
  }
}

function safeValue(property: string, value: string) {
  if (blockedProperties.has(property)) return false;
  if (blockedValue.test(value)) return false;
  if (property === "position" && /fixed|sticky/i.test(value)) return false;
  const urls = [...value.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\s*\)/gi)];
  if (/url\s*\(/i.test(value) && !urls.length) return false;
  return urls.every((match) => allowedUrl((match[1] ?? match[2] ?? match[3] ?? "").trim()));
}

/** Splits a selector list into scoped descendants and whether it also targets the styled parts themselves. */
function scopeSelector(selectorText: string) {
  let root = false;
  const inner: string[] = [];
  for (const part of selectorText.split(/,(?![^(]*\))/)) {
    const rest = part
      .trim()
      .replace(/^(:root|html|body|#profile-custom|\.pc-scope)(?![\w-])/i, "")
      .trim();
    if (rest) inner.push(`${profileCssScope} ${rest}`);
    else root = true;
  }
  return { root, inner: inner.join(", ") };
}

function declarations(style: CSSStyleDeclaration, keyframeNames: Set<string>, onlyRoot = false) {
  const out: string[] = [];
  for (let i = 0; i < style.length; i++) {
    const property = style.item(i);
    let value = style.getPropertyValue(property).trim();
    if (!value || !safeValue(property.toLowerCase(), value)) continue;
    if (onlyRoot && !rootProperty.test(property)) continue;
    if (/^animation(-name)?$/i.test(property))
      value = value.replace(/[A-Za-z_][\w-]*/g, (word) =>
        keyframeNames.has(word) ? `pc-${word}` : word,
      );
    const priority = style.getPropertyPriority(property) ? " !important" : "";
    out.push(`${property}: ${value}${priority};`);
  }
  return out.join(" ");
}

function rebuild(rules: CSSRuleList, keyframeNames: Set<string>): string[] {
  const out: string[] = [];
  for (const rule of Array.from(rules)) {
    if (rule instanceof CSSStyleRule) {
      const { root, inner } = scopeSelector(rule.selectorText);
      const body = declarations(rule.style, keyframeNames);
      if (inner && body) out.push(`${inner} { ${body} }`);
      const rootBody = root ? declarations(rule.style, keyframeNames, true) : "";
      if (rootBody) out.push(`${profileCssScope} { ${rootBody} }`);
    } else if (rule instanceof CSSMediaRule) {
      const inner = rebuild(rule.cssRules, keyframeNames);
      if (inner.length) out.push(`@media ${rule.conditionText} { ${inner.join(" ")} }`);
    } else if (rule instanceof CSSSupportsRule) {
      const inner = rebuild(rule.cssRules, keyframeNames);
      if (inner.length) out.push(`@supports ${rule.conditionText} { ${inner.join(" ")} }`);
    } else if (rule instanceof CSSKeyframesRule) {
      const frames = Array.from(rule.cssRules)
        .filter((frame): frame is CSSKeyframeRule => frame instanceof CSSKeyframeRule)
        .map((frame) => `${frame.keyText} { ${declarations(frame.style, keyframeNames)} }`);
      out.push(`@keyframes pc-${rule.name} { ${frames.join(" ")} }`);
    }
  }
  return out;
}

/** The member's CSS, filtered and scoped; empty when nothing is left. Browser only. */
export function sanitizeProfileCss(source: string): string {
  if (!source.trim() || typeof CSSStyleSheet === "undefined") return "";
  const sheet = new CSSStyleSheet();
  try {
    sheet.replaceSync(source.slice(0, customCssMaxLength));
  } catch {
    return "";
  }
  const keyframeNames = new Set(
    Array.from(sheet.cssRules)
      .filter((rule): rule is CSSKeyframesRule => rule instanceof CSSKeyframesRule)
      .map((rule) => rule.name),
  );
  return rebuild(sheet.cssRules, keyframeNames).join("\n");
}

/** Class names on the public profile that custom CSS can style. */
export const profileCssHooks: { selector: string; what: string }[] = [
  { selector: ".pc-hero", what: "the top area with your avatar and name" },
  { selector: ".pc-avatar", what: "your avatar and frame" },
  { selector: ".pc-name", what: "your display name" },
  { selector: ".pc-handle", what: "your @username" },
  { selector: ".pc-bio", what: "your bio" },
  { selector: ".pc-actions", what: "the Follow and Message buttons" },
  { selector: ".pc-tags", what: "your search tags" },
  { selector: ".pc-meta", what: "join date and channel links" },
  { selector: ".pc-body", what: "everything below the top area" },
  {
    selector: ".pc-schedule",
    what: "your stream calendar; set --schedule-accent on #profile-custom for its colour",
  },
  { selector: ".pc-section", what: "each section below (schedule, clips, stories, forum)" },
  { selector: ".pc-title", what: "section titles" },
];

export const profileCssExample = `/* Colours for your whole profile */
#profile-custom {
  --primary: #b48cff;
}

.pc-hero {
  background: linear-gradient(135deg, #2a1846, #0b1424);
}

.pc-name {
  color: #e8c36a;
  text-shadow: 0 0 12px #e8c36a88;
}

.pc-bio {
  font-style: italic;
}`;
