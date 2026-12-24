import { createFileRoute } from "@tanstack/react-router";
import { getSitemapData } from "@/lib/content.functions";
import { gameHubs } from "@/lib/games";
import { siteUrl } from "@/lib/seo";

type Entry = { path: string; lastmod?: string | null; changefreq?: string; priority?: string };

const escape = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async () => {
        const origin = siteUrl();
        const data = await getSitemapData();
        const entries: Entry[] = [
          { path: "/", changefreq: "daily", priority: "1.0" },
          { path: "/blog", changefreq: "daily", priority: "0.9" },
          { path: "/forum", changefreq: "daily", priority: "0.8" },
          { path: "/live", changefreq: "hourly", priority: "0.7" },
          { path: "/privacy", changefreq: "yearly", priority: "0.2" },
          { path: "/terms", changefreq: "yearly", priority: "0.2" },
          { path: "/about", changefreq: "monthly", priority: "0.4" },
          { path: "/help", changefreq: "monthly", priority: "0.5" },
          { path: "/polls", changefreq: "daily", priority: "0.5" },
          { path: "/streamers", changefreq: "daily", priority: "0.8" },
          { path: "/streamers/apply", changefreq: "monthly", priority: "0.5" },
          ...gameHubs.map((hub) => ({
            path: `/games/${hub.slug}`,
            changefreq: "daily",
            priority: "0.9",
          })),
          ...data.posts.map((post) => ({
            path: `/blog/${post.slug}`,
            lastmod: post.lastmod,
            changefreq: "weekly",
            priority: "0.8",
          })),
          ...data.threads.map((thread) => ({
            path: `/forum/${thread.slug}`,
            lastmod: thread.lastmod,
            changefreq: "weekly",
            priority: "0.6",
          })),
          ...data.members.map((member) => ({
            path: `/members/${member.username}`,
            lastmod: member.lastmod,
            changefreq: "weekly",
            priority: "0.5",
          })),
        ];
        const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries
          .map((entry) =>
            [
              "  <url>",
              `    <loc>${escape(origin + entry.path)}</loc>`,
              entry.lastmod
                ? `    <lastmod>${new Date(entry.lastmod).toISOString()}</lastmod>`
                : "",
              entry.changefreq ? `    <changefreq>${entry.changefreq}</changefreq>` : "",
              entry.priority ? `    <priority>${entry.priority}</priority>` : "",
              "  </url>",
            ]
              .filter(Boolean)
              .join("\n"),
          )
          .join("\n")}\n</urlset>\n`;
        return new Response(body, {
          headers: {
            "content-type": "application/xml; charset=utf-8",
            "cache-control": "public, max-age=3600",
          },
        });
      },
    },
  },
});
