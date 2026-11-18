export function seo(title: string, description: string) {
  return {
    meta: [
      { title: `${title} | Streemo` },
      { name: "description", content: description },
      { property: "og:title", content: `${title} | Streemo` },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  };
}
