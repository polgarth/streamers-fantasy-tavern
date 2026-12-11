// "Connect Twitch" for streamers, and keeping connected channels' live state
// in step with Twitch. See src/lib/twitch.ts and drizzle/migrations/0041_twitch_connect.sql.
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { fail } from "@/lib/community-db";
import { syncTwitchStreams } from "@/lib/twitch-sync";
import type { NitroRequest } from "@/lib/visit-tracking";
import {
  fetchStreams,
  subscribeToChannel,
  twitchAuthorizeUrl,
  twitchConfigured,
  twitchEnv,
  twitchRedirectUri,
  twitchUserFromCode,
  unsubscribe,
  workerDb,
} from "@/lib/twitch";

const notReady = "Connecting Twitch isn't available yet. Please try again later.";

/** Starts "Connect Twitch": returns the Twitch sign-in address to open. */
export const startTwitchConnect = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const request = getRequest();
    const env = twitchEnv(request);
    if (!twitchConfigured(env)) throw new Error(notReady);
    const { data: state, error } = await context.supabase.rpc("create_oauth_state", {
      p_provider: "twitch",
    });
    fail(error);
    return { url: twitchAuthorizeUrl(env.clientId, twitchRedirectUri(request), state as string) };
  });

/** Finishes "Connect Twitch" with the code Twitch sent back. */
export const completeTwitchConnect = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({ code: z.string().min(10).max(200), state: z.string().regex(/^[a-f0-9]{64}$/) }),
  )
  .handler(async ({ context, data }) => {
    const request = getRequest() as NitroRequest;
    const env = twitchEnv(request);
    if (!twitchConfigured(env)) throw new Error(notReady);
    const user = await twitchUserFromCode(env, data.code, twitchRedirectUri(request));
    const db = workerDb();
    const { error } = await db.rpc("twitch_connect", {
      p_key: env.workerKey,
      p_profile_id: context.userId,
      p_state: data.state,
      p_twitch_user_id: user.id,
      p_login: user.login,
      p_display_name: user.display_name,
    });
    fail(error);
    // Following the channel can fail (for example locally, where Twitch can't
    // reach the webhook); the connection itself still counts, and the live
    // state is refreshed while people browse.
    try {
      const ids = await subscribeToChannel(env, user.id);
      const { error: saveError } = await db.rpc("twitch_set_subscriptions", {
        p_key: env.workerKey,
        p_profile_id: context.userId,
        p_ids: ids,
      });
      if (saveError) console.warn(`[twitch] saving subscriptions: ${saveError.message}`);
    } catch (subscribeError) {
      console.warn("[twitch] subscribing failed", subscribeError);
    }
    // Show the stream right away if they're live now, without notifying anyone.
    await syncTwitchStreams(env, await fetchStreams(env, [user.id]).catch(() => []), request, {
      notify: false,
    });
    return { login: user.login, displayName: user.display_name };
  });

export const disconnectTwitch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const env = twitchEnv(getRequest());
    if (!twitchConfigured(env)) throw new Error(notReady);
    const { data: ids, error } = await workerDb().rpc("twitch_disconnect", {
      p_key: env.workerKey,
      p_profile_id: context.userId,
    });
    fail(error);
    await unsubscribe(env, ids ?? []);
    return { disconnected: true };
  });

/** The signed-in streamer's connected Twitch account, if any. */
export const getMyTwitch = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("twitch_connections")
      .select("login,display_name,connected_at")
      .eq("profile_id", context.userId)
      .maybeSingle();
    fail(error);
    return { connection: data, available: twitchConfigured(twitchEnv(getRequest())) };
  });

export const myTwitchQuery = () =>
  queryOptions({ queryKey: ["my-twitch"], queryFn: () => getMyTwitch() });
