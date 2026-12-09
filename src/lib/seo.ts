import defaultShareImage from "@/assets/crystal-tavern-kingdom.jpg";

export const siteName = "The Crystal Tavern";

/** The site's public address, used when VITE_SITE_URL isn't set. */
export const defaultSiteUrl = "https://thecrystaltavern.com";

/**
 * Public origin of the site (no trailing slash): VITE_SITE_URL (.env.production),
 * else https://thecrystaltavern.com. Used for canonical and og:url, JSON-LD,
 * sitemap.xml, robots.txt and auth e-mail links, so they never point at the
 * workers.dev address the site also answers on.
 */
export function siteUrl() {
  const value = ((import.meta.env["VITE_SITE_URL"] as string | undefined) ?? "").trim() || defaultSiteUrl;
  return value.replace(/\/+$/, "");
}

/**
 * Where auth e-mails (sign-up confirmation, password reset) and Google sign-in
 * return to: the public site, or the local dev server while developing.
 */
export function authOrigin() {
  return import.meta.env.DEV && typeof window !== "undefined" ? window.location.origin : siteUrl();
}

/** Pages left out of the sitemap and marked noindex: test content that is still visible. */
export const notIndexedPaths: ReadonlySet<string> = new Set(["/forum/testtest"]);

export function isIndexed(path: string) {
  return !notIndexedPaths.has(path);
}

export function absoluteUrl(path: string) {
  if (/^https?:\/\//i.test(path)) return path;
  return `${siteUrl()}${path.startsWith("/") ? path : `/${path}`}`;
}

type JsonLd = Record<string, unknown>;

type SeoOptions = {
  /** Path of the canonical page, e.g. "/blog/my-post". */
  path?: string;
  image?: string | null;
  imageAlt?: string;
  type?: "website" | "article" | "profile";
  noindex?: boolean;
  publishedTime?: string | null;
  modifiedTime?: string | null;
  jsonLd?: JsonLd | JsonLd[];
};

export function seo(title: string, description: string, options: SeoOptions = {}) {
  const fullTitle = title.includes(siteName) ? title : `${title} | ${siteName}`;
  const text = description.length > 160 ? `${description.slice(0, 157).trimEnd()}…` : description;
  const image = absoluteUrl(options.image || defaultShareImage);
  const meta: Record<string, string>[] = [
    { title: fullTitle },
    { name: "description", content: text },
    { property: "og:site_name", content: siteName },
    { property: "og:title", content: fullTitle },
    { property: "og:description", content: text },
    { property: "og:type", content: options.type ?? "website" },
    { property: "og:image", content: image },
    { property: "og:image:alt", content: options.imageAlt ?? title },
    { property: "og:locale", content: "en_US" },
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:title", content: fullTitle },
    { name: "twitter:description", content: text },
    { name: "twitter:image", content: image },
  ];
  if (options.noindex || (options.path !== undefined && !isIndexed(options.path))) meta.push({ name: "robots", content: "noindex, nofollow" });
  if (options.publishedTime) meta.push({ property: "article:published_time", content: options.publishedTime });
  if (options.modifiedTime) meta.push({ property: "article:modified_time", content: options.modifiedTime });

  const links: Record<string, string>[] = [];
  if (options.path !== undefined) {
    const canonical = absoluteUrl(options.path);
    links.push({ rel: "canonical", href: canonical });
    meta.push({ property: "og:url", content: canonical });
  }

  const blocks = options.jsonLd ? (Array.isArray(options.jsonLd) ? options.jsonLd : [options.jsonLd]) : [];
  const scripts = blocks.map((block) => ({ type: "application/ld+json", children: JSON.stringify({ "@context": "https://schema.org", ...block }) }));

  return { meta, links, scripts };
}

/** Pages behind sign-in or utility pages that search engines should skip. */
export function privateSeo(title: string, description: string) {
  return seo(title, description, { noindex: true });
}

export function breadcrumbs(items: { name: string; path: string }[]): JsonLd {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({ "@type": "ListItem", position: index + 1, name: item.name, item: absoluteUrl(item.path) })),
  };
}

export const organizationJsonLd: JsonLd = {
  "@type": "Organization",
  name: siteName,
  url: absoluteUrl("/"),
  logo: absoluteUrl("/favicon.ico"),
};
