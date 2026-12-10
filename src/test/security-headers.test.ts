import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, withSecurityHeaders } from "@/lib/security-headers";

describe("security headers", () => {
  it("adds the headers without changing status or body", async () => {
    const response = withSecurityHeaders(
      new Response("hello", { status: 201, headers: { "content-type": "text/plain" } }),
    );
    expect(response.status).toBe(201);
    expect(await response.text()).toBe("hello");
    expect(response.headers.get("content-type")).toBe("text/plain");
    expect(response.headers.get("x-frame-options")).toBe("DENY");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("strict-transport-security")).toContain("max-age=31536000");
  });

  it("keeps a header a route set itself", () => {
    const response = withSecurityHeaders(
      new Response(null, { headers: { "Referrer-Policy": "no-referrer" } }),
    );
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
  });

  it("works on immutable responses such as redirects", () => {
    const response = withSecurityHeaders(Response.redirect("https://thecrystaltavern.com/", 301));
    expect(response.status).toBe(301);
    expect(response.headers.get("location")).toBe("https://thecrystaltavern.com/");
    expect(response.headers.get("x-frame-options")).toBe("DENY");
  });

  it("forbids framing and plugins, and only talks to our Supabase project", () => {
    const policy = contentSecurityPolicy();
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).toContain("object-src 'none'");
    expect(policy).toMatch(
      /connect-src 'self' https:\/\/\w+\.supabase\.co wss:\/\/\w+\.supabase\.co;/,
    );
    expect(policy).not.toContain("localhost");
  });

  it("allows the local hot-reload connection only in development", () => {
    expect(contentSecurityPolicy({ dev: true })).toContain("ws://localhost:*");
    expect(contentSecurityPolicy({ dev: true })).not.toContain("upgrade-insecure-requests");
  });
});
