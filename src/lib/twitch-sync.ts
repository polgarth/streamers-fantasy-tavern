// Server only: keeping connected Twitch channels' live state in step with
// Twitch. Used inside server function handlers and the EventSub route.
import { getRequest } from "@tanstack/react-start/server";
import { notifyLiveFollowersAsWorker } from "@/lib/push.functions";
import type { NitroRequest } from "@/lib/visit-tracking";
import {
  fetchStreams,
  twitchConfigured,
  twitchEnv,
  unsubscribe,
  workerDb,
  type ReadyTwitchEnv,
  type TwitchStream,
} from "@/lib/twitch";

/**
 * Saves what Twitch says about channels and sends live notifications for the
 * ones that have just gone live. Never throws.
 */
export async function syncTwitchStreams(
  env: ReadyTwitchEnv,
  streams: TwitchStream[],
  request: NitroRequest,
  { notify = true } = {},
) {
  if (!streams.length) return;
  try {
    const db = workerDb();
    const { data, error } = await db.rpc("twitch_sync_streams", {
      p_key: env.workerKey,
      p_streams: streams,
    });
    if (error) return console.warn(`[twitch] sync: ${error.message}`);
    if (!notify) return;
    await Promise.all(
      (data ?? []).map((started) =>
        notifyLiveFollowersAsWorker(
          db,
          env.workerKey,
          started.profile_id,
          started.stream_url,
          request,
        ),
      ),
    );
  } catch (error) {
    console.error("[twitch] sync failed", error);
  }
}

/** Asks Twitch about connected channels, at most every 2 minutes across all visitors. */
async function refreshTwitchStreams(request: NitroRequest) {
  const env = twitchEnv(request);
  if (!twitchConfigured(env)) return;
  try {
    const { data: due, error } = await workerDb().rpc("twitch_refresh_due", {
      p_key: env.workerKey,
    });
    if (error) return console.warn(`[twitch] refresh: ${error.message}`);
    if (!due?.length) return;
    await syncTwitchStreams(env, await fetchStreams(env, due), request);
  } catch (error) {
    console.error("[twitch] refresh failed", error);
  }
}

/**
 * Called by the pages that show live streams: refreshes titles, viewer counts
 * and live state after the response is sent, so the page isn't slowed down.
 */
export function scheduleTwitchRefresh() {
  const request = getRequest() as NitroRequest;
  const work = refreshTwitchStreams(request);
  if (request.waitUntil) request.waitUntil(work);
  else void work;
}

/** Disconnects a member's Twitch channel and its webhooks, e.g. before the account is deleted. Never throws. */
export async function releaseTwitch(profileId: string) {
  try {
    const env = twitchEnv(getRequest() as unknown as NitroRequest);
    if (!twitchConfigured(env)) return;
    const { data, error } = await workerDb().rpc("twitch_disconnect", {
      p_key: env.workerKey,
      p_profile_id: profileId,
    });
    if (error) throw error;
    await unsubscribe(env, data ?? []);
  } catch (error) {
    console.error("Twitch disconnect failed", error);
  }
}
