import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { classifyVisit, recordVisit } from "./lib/visit-tracking";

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
// Nitro passes Cloudflare bindings on the request: req.waitUntil and req.runtime.cloudflare.env.
type NitroRequest = Request & WorkerContext & { runtime?: { cloudflare?: { env?: unknown } } };

/** Counts the visit for the admin statistics without delaying the response. */
function trackVisit(request: Request, response: Response, env: unknown, ctx: unknown) {
  // Local development shares the production database; keep test traffic out of the statistics.
  if (import.meta.env.DEV) return;
  const kind = classifyVisit(request, response.status, response.headers.get("content-type"));
  if (!kind) return;
  const nitroRequest = request as NitroRequest;
  const vars = (env ?? nitroRequest.runtime?.cloudflare?.env ?? {}) as Record<string, string | undefined>;
  const read = (name: string) => vars[name] ?? (typeof process === "undefined" ? undefined : process.env[name]);
  const work = recordVisit(request, kind, { supabaseUrl: read("SUPABASE_URL"), publishableKey: read("SUPABASE_PUBLISHABLE_KEY"), ingestKey: read("STATS_INGEST_KEY") });
  // Without waitUntil a Worker may stop the write as soon as the response is sent.
  const context = (ctx as WorkerContext | undefined)?.waitUntil ? (ctx as WorkerContext) : nitroRequest;
  if (context.waitUntil) context.waitUntil(work);
  else void work;
}

// Hosting compresses every response at the edge. Never compress a body (gzip, brotli,
// CompressionStream) or set content-encoding here or in a server route: the body gets encoded
// twice and renders garbled.
export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      const handler = await getServerEntry();
      const response = await normalizeCatastrophicSsrResponse(await handler.fetch(request, env, ctx));
      trackVisit(request, response, env, ctx);
      return response;
    } catch (error) {
      console.error(error);
      return new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
  },
};
