// Twitch on the server: sign-in for "Connect Twitch", the Helix API and
// EventSub webhooks. Uses fetch and WebCrypto only, so it runs in the Worker.
//
// Settings: TWITCH_CLIENT_ID (public, wrangler.jsonc vars) and the secret
// TWITCH_CLIENT_SECRET. The EventSub signing secret is derived from the client
// secret, so there is nothing else to configure.
import { client } from "@/lib/community-db";
import type { NitroRequest } from "@/lib/visit-tracking";

export const twitchCallbackPath = "/auth/twitch/callback";
export const twitchEventSubPath = "/api/twitch/eventsub";
const publicOrigin = "https://thecrystaltavern.com";

export type TwitchEnv = {
  clientId: string | undefined;
  clientSecret: string | undefined;
  workerKey: string | undefined;
};

/** All settings present. */
export type ReadyTwitchEnv = { [K in keyof TwitchEnv]: string };

/** Worker bindings first, then process.env (local development). */
export function twitchEnv(request: Request): TwitchEnv {
  const vars = ((request as NitroRequest).runtime?.cloudflare?.env ?? {}) as Record<
    string,
    string | undefined
  >;
  const read = (name: string) =>
    vars[name] ?? (typeof process === "undefined" ? undefined : process.env[name]);
  return {
    clientId: read("TWITCH_CLIENT_ID"),
    clientSecret: read("TWITCH_CLIENT_SECRET"),
    workerKey: read("STATS_INGEST_KEY"),
  };
}

export function twitchConfigured(env: TwitchEnv): env is ReadyTwitchEnv {
  return Boolean(env.clientId && env.clientSecret && env.workerKey);
}

/**
 * A database client for the Worker's own calls: anonymous, and the functions
 * it calls check the Worker's key.
 */
export function workerDb() {
  return client();
}

/** Where Twitch sends the member back: this site in development, the public domain otherwise. */
export function twitchRedirectUri(request: Request) {
  const origin = new URL(request.url).origin;
  return `${origin.startsWith("http://localhost") ? origin : publicOrigin}${twitchCallbackPath}`;
}

export function twitchAuthorizeUrl(clientId: string, redirectUri: string, state: string) {
  const url = new URL("https://id.twitch.tv/oauth2/authorize");
  url.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    // No scopes: signing in is enough to prove who owns the channel.
    scope: "",
    state,
    force_verify: "true",
  }).toString();
  return url.toString();
}

const encoder = new TextEncoder();

async function hmacHex(secret: string, message: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(message)));
  return [...signature].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** The secret Twitch signs webhook messages with (10–100 characters). */
export async function eventSubSecret(clientSecret: string) {
  return (await hmacHex(clientSecret, "crystal-tavern-eventsub")).slice(0, 64);
}

function timingSafeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index++)
    difference |= a.charCodeAt(index) ^ b.charCodeAt(index);
  return difference === 0;
}

/**
 * Checks a webhook message really comes from Twitch: the HMAC over id +
 * timestamp + body, and a timestamp no older than 10 minutes (replays).
 */
export async function verifyEventSub(
  headers: Headers,
  body: string,
  secret: string,
  now = Date.now(),
) {
  const id = headers.get("twitch-eventsub-message-id");
  const timestamp = headers.get("twitch-eventsub-message-timestamp");
  const signature = headers.get("twitch-eventsub-message-signature");
  if (!id || !timestamp || !signature) return false;
  const sent = Date.parse(timestamp);
  if (!Number.isFinite(sent) || Math.abs(now - sent) > 10 * 60 * 1000) return false;
  const expected = `sha256=${await hmacHex(secret, id + timestamp + body)}`;
  return timingSafeEqual(expected, signature);
}

async function twitchJson<T>(response: Response, what: string): Promise<T> {
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Twitch ${what} failed (${response.status}) ${detail.slice(0, 200)}`);
  }
  return (await response.json()) as T;
}

/** Exchanges the code from the sign-in for the member's token and returns who they are on Twitch. */
export async function twitchUserFromCode(env: ReadyTwitchEnv, code: string, redirectUri: string) {
  const token = await twitchJson<{ access_token: string }>(
    await fetch("https://id.twitch.tv/oauth2/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: env.clientId,
        client_secret: env.clientSecret,
        code,
        grant_type: "authorization_code",
        redirect_uri: redirectUri,
      }),
    }),
    "sign-in",
  );
  const users = await twitchJson<{ data: { id: string; login: string; display_name: string }[] }>(
    await fetch("https://api.twitch.tv/helix/users", {
      headers: { "client-id": env.clientId, authorization: `Bearer ${token.access_token}` },
    }),
    "user lookup",
  );
  // The member's token isn't needed any more: revoke it rather than keep it.
  void fetch("https://id.twitch.tv/oauth2/revoke", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: env.clientId, token: token.access_token }),
  }).catch(() => {});
  const user = users.data[0];
  if (!user) throw new Error("Twitch didn't say who you are. Please try again.");
  return user;
}

// The app's own token (client credentials), kept while the Worker instance lives.
let appToken: { value: string; expires: number } | null = null;

async function appAccessToken(env: ReadyTwitchEnv) {
  if (appToken && appToken.expires > Date.now() + 60_000) return appToken.value;
  const token = await twitchJson<{ access_token: string; expires_in: number }>(
    await fetch("https://id.twitch.tv/oauth2/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: env.clientId,
        client_secret: env.clientSecret,
        grant_type: "client_credentials",
      }),
    }),
    "app token",
  );
  appToken = { value: token.access_token, expires: Date.now() + token.expires_in * 1000 };
  return appToken.value;
}

async function helix(env: ReadyTwitchEnv, path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("client-id", env.clientId);
  headers.set("authorization", `Bearer ${await appAccessToken(env)}`);
  return fetch(`https://api.twitch.tv/helix/${path}`, { ...init, headers });
}

/** Asks Twitch to tell us when the channel starts and stops streaming. Returns the subscription ids. */
export async function subscribeToChannel(env: ReadyTwitchEnv, twitchUserId: string) {
  const secret = await eventSubSecret(env.clientSecret);
  const ids: string[] = [];
  for (const type of ["stream.online", "stream.offline"]) {
    const response = await helix(env, "eventsub/subscriptions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        type,
        version: "1",
        condition: { broadcaster_user_id: twitchUserId },
        transport: { method: "webhook", callback: `${publicOrigin}${twitchEventSubPath}`, secret },
      }),
    });
    // 409: already subscribed (for example after reconnecting); nothing to do.
    if (response.status === 409) continue;
    const created = await twitchJson<{ data: { id: string }[] }>(
      response,
      `subscribing to ${type}`,
    );
    if (created.data[0]) ids.push(created.data[0].id);
  }
  return ids;
}

export async function unsubscribe(env: ReadyTwitchEnv, ids: string[]) {
  await Promise.all(
    ids.map((id) =>
      helix(env, `eventsub/subscriptions?id=${encodeURIComponent(id)}`, { method: "DELETE" }).catch(
        () => undefined,
      ),
    ),
  );
}

export type TwitchStream = {
  twitch_user_id: string;
  live: boolean;
  title?: string;
  game?: string;
  viewers?: number;
  thumbnail_url?: string;
  started_at?: string;
};

type HelixStream = {
  user_id: string;
  type: string;
  title: string;
  game_name: string;
  viewer_count: number;
  thumbnail_url: string;
  started_at: string;
};

/** Live state of up to 100 channels; channels not streaming come back with live: false. */
export async function fetchStreams(env: ReadyTwitchEnv, twitchUserIds: string[]) {
  if (!twitchUserIds.length) return [];
  const query = twitchUserIds
    .slice(0, 100)
    .map((id) => `user_id=${encodeURIComponent(id)}`)
    .join("&");
  const { data } = await twitchJson<{ data: HelixStream[] }>(
    await helix(env, `streams?first=100&${query}`),
    "stream lookup",
  );
  const live = new Map(data.filter((stream) => stream.type === "live").map((s) => [s.user_id, s]));
  return twitchUserIds.map((id): TwitchStream => {
    const stream = live.get(id);
    if (!stream) return { twitch_user_id: id, live: false };
    return {
      twitch_user_id: id,
      live: true,
      title: stream.title,
      game: stream.game_name,
      viewers: stream.viewer_count,
      thumbnail_url: stream.thumbnail_url.replace("{width}", "640").replace("{height}", "360"),
      started_at: stream.started_at,
    };
  });
}
