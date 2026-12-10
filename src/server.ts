import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { withSecurityHeaders } from "./lib/security-headers";
import { classifyVisit, recordVisit, statsEnv, type NitroRequest } from "./lib/visit-tracking";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

type WorkerContext = { waitUntil?: (promise: Promise<unknown>) => void };

/** Counts the visit for the admin statistics without delaying the response. */
function trackVisit(request: Request, response: Response, env: unknown, ctx: unknown) {
  // Local development shares the production database; keep test traffic out of the statistics.
  if (import.meta.env.DEV) return;
  const kind = classifyVisit(request, response.status, response.headers.get("content-type"));
  if (!kind) return;
  const nitroRequest = request as NitroRequest;
  const work = recordVisit(request, kind, statsEnv(request, env));
  // Without waitUntil a Worker may stop the write as soon as the response is sent.
  const context = (ctx as WorkerContext | undefined)?.waitUntil
    ? (ctx as WorkerContext)
    : nitroRequest;
  if (context.waitUntil) context.waitUntil(work);
  else void work;
}

// Hosting compresses every response at the edge. Never compress a body (gzip, brotli,
// CompressionStream) or set content-encoding here or in a server route: the body gets encoded
// twice and renders garbled.
// The Worker also answers on its workers.dev address. Send visitors and search
// engines there to the public domain, so pages aren't indexed twice. Only the
// production address: version previews keep working. GET/HEAD only.
const oldHosts = new Set(["crystal-tavern.thecrystaltavern.workers.dev"]);
const publicOrigin = "https://thecrystaltavern.com";

function redirectOldHost(request: Request) {
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  const url = new URL(request.url);
  if (!oldHosts.has(url.hostname)) return null;
  return Response.redirect(`${publicOrigin}${url.pathname}${url.search}`, 301);
}

const secure = (response: Response) => withSecurityHeaders(response, { dev: import.meta.env.DEV });

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    const moved = redirectOldHost(request);
    if (moved) return secure(moved);
    try {
      const handler = await getServerEntry();
      const response = await normalizeCatastrophicSsrResponse(
        await handler.fetch(request, env, ctx),
      );
      trackVisit(request, response, env, ctx);
      return secure(response);
    } catch (error) {
      console.error(error);
      return secure(
        new Response(renderErrorPage(), {
          status: 500,
          headers: { "content-type": "text/html; charset=utf-8" },
        }),
      );
    }
  },
};
