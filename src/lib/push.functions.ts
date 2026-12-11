// Live notifications (Web Push): devices that receive them, and the message
// sent to followers when a streamer presses Go live.
import { createServerFn } from "@tanstack/react-start";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { detectPlatform, platformLabels } from "@/lib/streaming";
import { sendPush, type PushResult, type VapidKeys } from "@/lib/web-push";
import { privacyEmail } from "@/lib/legal";
import type { NitroRequest } from "@/lib/visit-tracking";
import { fail, type AuthedClient } from "@/lib/community-db";

function vapidKeys(request: NitroRequest): VapidKeys | null {
  const bindings = (request.runtime?.cloudflare?.env ?? {}) as Record<string, string | undefined>;
  const privateKey =
    bindings["VAPID_PRIVATE_KEY"] ??
    (typeof process === "undefined" ? undefined : process.env["VAPID_PRIVATE_KEY"]);
  const publicKey = import.meta.env["VITE_VAPID_PUBLIC_KEY"] as string | undefined;
  return privateKey && publicKey
    ? { privateKey, publicKey, subject: `mailto:${privacyEmail}` }
    : null;
}

type Device = { send_id: string; endpoint: string; p256dh: string; auth: string };
type RpcError = { code?: string; message: string } | null;
type FinishArgs = {
  p_send_id: string;
  p_delivered: number;
  p_delivered_endpoints: string[];
  p_gone_endpoints: string[];
};
type Sender = {
  claim: () => PromiseLike<{ data: Device[] | null; error: RpcError }>;
  finish: (args: FinishArgs) => PromiseLike<{ error: RpcError }>;
};

/**
 * Sends "<name> is streaming" to followers who asked for it. Never throws:
 * going live must not fail because of it. `sender` claims the devices and
 * records the result, either as the streamer or as the Worker.
 */
async function sendLiveNotifications(
  db: Pick<AuthedClient, "from">,
  userId: string,
  url: string,
  request: NitroRequest,
  sender: Sender,
) {
  try {
    const vapid = vapidKeys(request);
    if (!vapid) {
      console.warn("[push] VAPID_PRIVATE_KEY is not set; live notifications are off");
      return;
    }
    const { data: devices, error } = await sender.claim();
    if (error) {
      // 42501: not allowed to send; P0001: daily limit reached. Both are expected.
      if (error.code !== "42501" && error.code !== "P0001") console.warn(`[push] ${error.message}`);
      return;
    }
    if (!devices?.length) return;
    const { data: me } = await db
      .from("profiles")
      .select("display_name,username")
      .eq("id", userId)
      .single();
    const name = me?.display_name ?? "A streamer";
    const message = {
      title: `${name} is streaming`,
      body: `Live now on ${platformLabels[detectPlatform(url)]}. Tap to watch.`,
      url,
      tag: `live-${me?.username ?? userId}`,
    };
    const topic = `live${userId.replace(/-/g, "").slice(0, 28)}`;
    const results: PushResult[] = [];
    for (let index = 0; index < devices.length; index += 25) {
      results.push(
        ...(await Promise.all(
          devices
            .slice(index, index + 25)
            .map((device) => sendPush(device, message, vapid, { topic })),
        )),
      );
    }
    const delivered = results.filter((result) => result.ok);
    const { error: finishError } = await sender.finish({
      p_send_id: devices[0]!.send_id,
      p_delivered: delivered.length,
      p_delivered_endpoints: delivered.map((result) => result.endpoint),
      p_gone_endpoints: results.filter((result) => result.gone).map((result) => result.endpoint),
    });
    if (finishError) console.warn(`[push] ${finishError.message}`);
  } catch (error) {
    console.error("[push] live notification failed", error);
  }
}

/** The streamer pressed Go live. */
export function notifyLiveFollowers(
  db: AuthedClient,
  userId: string,
  url: string,
  request: NitroRequest,
) {
  return sendLiveNotifications(db, userId, url, request, {
    claim: () => db.rpc("claim_live_push"),
    finish: (args) => db.rpc("finish_live_push", args),
  });
}

/** The Worker noticed the stream started (Twitch told us). `db` is the Worker's client. */
export function notifyLiveFollowersAsWorker(
  db: AuthedClient,
  workerKey: string,
  userId: string,
  url: string,
  request: NitroRequest,
) {
  return sendLiveNotifications(db, userId, url, request, {
    claim: () => db.rpc("claim_live_push_for", { p_key: workerKey, p_streamer: userId }),
    finish: (args) =>
      db.rpc("finish_live_push_for", { p_key: workerKey, p_streamer: userId, ...args }),
  });
}

const pushSubscriptionInput = z.object({
  endpoint: z.string().url().max(1000).startsWith("https://"),
  p256dh: z.string().regex(/^[A-Za-z0-9_-]{80,100}$/),
  auth: z.string().regex(/^[A-Za-z0-9_-]{16,32}$/),
});

/** Saves this device for live notifications, after the member allowed them in their browser. */
export const savePushSubscription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(pushSubscriptionInput)
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase.rpc("save_push_subscription", {
      p_endpoint: data.endpoint,
      p_p256dh: data.p256dh,
      p_auth: data.auth,
    });
    fail(error);
    return { saved: true };
  });

export const removePushSubscription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ endpoint: z.string().max(1000).nullable() }))
  .handler(async ({ context, data }) => {
    let query = context.supabase.from("push_subscriptions").delete().eq("user_id", context.userId);
    if (data.endpoint) query = query.eq("endpoint", data.endpoint);
    const { error } = await query;
    fail(error);
    return { removed: true };
  });

/** Devices the signed-in member gets notifications on, and (for streamers) their sending allowance. */
export const getMyPushStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [devices, status] = await Promise.all([
      context.supabase.from("push_subscriptions").select("endpoint").eq("user_id", context.userId),
      context.supabase.rpc("my_live_push_status"),
    ]);
    fail(devices.error);
    fail(status.error);
    const row = status.data?.[0];
    return {
      endpoints: (devices.data ?? []).map((device) => device.endpoint),
      maySend: row?.may_send ?? false,
      sentLast24h: row?.sent_last_24h ?? 0,
      dailyLimit: row?.daily_limit ?? 3,
      reachableDevices: row?.reachable_devices ?? 0,
    };
  });

export const myPushStatusQuery = () =>
  queryOptions({ queryKey: ["my-push"], queryFn: () => getMyPushStatus() });
