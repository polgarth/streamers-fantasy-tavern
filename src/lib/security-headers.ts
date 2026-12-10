// Security headers added to every response by the Worker (src/server.ts).
//
// Content Security Policy notes:
// - script-src needs 'unsafe-inline': TanStack Start streams the router state
//   and hydration data as inline <script> tags.
// - style-src needs 'unsafe-inline': React style={…} attributes (frame sizes,
//   colours, masks) are inline styles.
// - img-src allows any https: image because members link their own avatar
//   pictures, and stream previews come from Twitch and YouTube.
// - connect-src is limited to our own origin and the Supabase project
//   (REST, auth, storage and realtime over WebSocket).
// - frame-ancestors 'none' stops other sites from framing the Tavern (clickjacking).

const supabaseOrigin = "https://rugemymjkobxdtacvbke.supabase.co";

export function contentSecurityPolicy(options: { dev?: boolean } = {}) {
  const connect = ["'self'", supabaseOrigin, supabaseOrigin.replace("https://", "wss://")];
  // Vite's dev server talks to the page over a local WebSocket for hot reload.
  if (options.dev) connect.push("ws://localhost:*", "http://localhost:*");
  return [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    `connect-src ${connect.join(" ")}`,
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(options.dev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}

export function securityHeaders(options: { dev?: boolean } = {}): Record<string, string> {
  return {
    "Content-Security-Policy": contentSecurityPolicy(options),
    "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy":
      "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
    "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
  };
}

/** A copy of the response with the security headers set (responses can be immutable). */
export function withSecurityHeaders(response: Response, options: { dev?: boolean } = {}) {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(securityHeaders(options))) {
    if (!headers.has(name)) headers.set(name, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
