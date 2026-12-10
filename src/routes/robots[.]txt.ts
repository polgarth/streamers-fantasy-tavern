import { createFileRoute } from "@tanstack/react-router";
import { siteUrl } from "@/lib/seo";

// Account and staff pages are also marked noindex; blocking them here saves crawl budget.
const privatePaths = [
  "/auth",
  "/reset-password",
  "/profile",
  "/studio",
  "/moderation",
  "/admin",
  "/new-thread",
];

export const Route = createFileRoute("/robots.txt")({
  server: {
    handlers: {
      GET: () => {
        const origin = siteUrl();
        const body = [
          "User-agent: *",
          "Allow: /",
          ...privatePaths.map((path) => `Disallow: ${path}`),
          "",
          `Sitemap: ${origin}/sitemap.xml`,
          "",
        ].join("\n");
        return new Response(body, {
          headers: {
            "content-type": "text/plain; charset=utf-8",
            "cache-control": "public, max-age=86400",
          },
        });
      },
    },
  },
});
