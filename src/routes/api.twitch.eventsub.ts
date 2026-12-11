import { createFileRoute } from "@tanstack/react-router";
import { getRequest } from "@tanstack/react-start/server";
import { syncTwitchStreams } from "@/lib/twitch-sync";
import {
  eventSubSecret,
  fetchStreams,
  twitchConfigured,
  twitchEnv,
  verifyEventSub,
  type TwitchStream,
} from "@/lib/twitch";
import type { NitroRequest } from "@/lib/visit-tracking";

type EventSubMessage = {
  challenge?: string;
  subscription?: { type?: string; status?: string };
  event?: { broadcaster_user_id?: string; started_at?: string };
};

// Twitch EventSub webhook: stream.online / stream.offline for connected
// channels. Every message is signed with a secret derived from the client
// secret; unsigned or old messages are rejected.
export const Route = createFileRoute("/api/twitch/eventsub")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        // The request as Nitro sees it carries the Worker bindings and waitUntil.
        const nitro = getRequest() as NitroRequest;
        const env = twitchEnv(nitro);
        if (!twitchConfigured(env)) return new Response("Not configured", { status: 503 });
        const body = await request.text();
        if (body.length > 64_000) return new Response("Too large", { status: 413 });
        if (!(await verifyEventSub(request.headers, body, await eventSubSecret(env.clientSecret))))
          return new Response("Invalid signature", { status: 403 });

        let message: EventSubMessage;
        try {
          message = JSON.parse(body) as EventSubMessage;
        } catch {
          return new Response("Bad request", { status: 400 });
        }
        const kind = request.headers.get("twitch-eventsub-message-type");

        // Twitch checks the address when the subscription is created.
        if (kind === "webhook_callback_verification" && message.challenge)
          return new Response(message.challenge, {
            headers: { "content-type": "text/plain; charset=utf-8" },
          });
        if (kind !== "notification") return new Response(null, { status: 204 });

        const id = message.event?.broadcaster_user_id;
        const type = message.subscription?.type;
        if (!id || !/^[0-9]{1,20}$/.test(id)) return new Response(null, { status: 204 });

        const work = (async () => {
          let streams: TwitchStream[];
          if (type === "stream.online") {
            // Twitch's stream details can lag a few seconds behind the event:
            // if they're not there yet, go live anyway and fill them in later.
            const [found] = await fetchStreams(env, [id]).catch(() => []);
            streams = [
              found?.live
                ? found
                : {
                    twitch_user_id: id,
                    live: true,
                    ...(message.event?.started_at ? { started_at: message.event.started_at } : {}),
                  },
            ];
          } else if (type === "stream.offline") {
            streams = [{ twitch_user_id: id, live: false }];
          } else return;
          await syncTwitchStreams(env, streams, nitro);
        })();
        // Answer Twitch at once (it retries slow responses); finish in the background.
        if (nitro.waitUntil) nitro.waitUntil(work);
        else await work;
        return new Response(null, { status: 204 });
      },
    },
  },
});
