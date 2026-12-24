<!-- LOVABLE:BEGIN -->

> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.

<!-- LOVABLE:END -->

## Working rules (learned the hard way)

- Branch, PR, green CI, then squash-merge. Never push straight to `main` and never rewrite published history.
- Bundle small related changes into one PR; keep database rules and payments in their own PRs.
- Database changes: test the migration in a rolled-back transaction first, apply it with `npx drizzle-kit migrate`, and add or extend a suite in `db-tests/` (`npm run test:db`). Every rule that protects data lives in the database (RLS, SECURITY DEFINER functions, triggers), never only in the browser.
- Before saying a feature works, follow the whole user flow end to end (sign in, act, check the side effect such as a push, row or notification), not just its parts. Check the UI at phone width (375 px) and desktop.
- Put controls where users look for them (for example account linking inside "Where you stream").
- Before changing user-facing text, grep `e2e/` and `src/test/` for it.
- Temporary preview routes (`src/routes/dev-preview.tsx`) are for local checks only and must never be committed.
- Secrets live only in Cloudflare Worker secrets and `.env.local`; public values in `.env` and `wrangler.jsonc` vars.

## Database

- The app now runs on its own Supabase project (`rugemymjkobxdtacvbke`), not Lovable Cloud; this overrides the "Database" rule in the Lovable block above. Add schema changes as new files in `drizzle/migrations/` with a `meta/_journal.json` entry and apply them with `npx drizzle-kit migrate` using `DATABASE_URL` from `.env.local` (never commit it).
- Visit statistics are recorded by `src/server.ts` in production only. The Worker needs the secret `STATS_INGEST_KEY` (Cloudflare → crystal-tavern → Settings → Variables and Secrets); its SHA-256 hash lives in `site_stats_ingest_keys`. To rotate it, insert the new hash there, update the secret, then delete the old hash.
- Live notifications (Web Push) are sent from `setMyLiveStatus` through `notifyLiveFollowers` in `src/lib/push.functions.ts`, using `src/lib/web-push.ts` (WebCrypto, RFC 8291 + VAPID). The public key is `VITE_VAPID_PUBLIC_KEY` in `.env`; the Worker needs the secret `VAPID_PRIVATE_KEY` (the pair must match). Who may send is decided by `may_send_live_push()` in the database (admins and streamers); the daily limit by `live_push_daily_limit()`.
- Two different things are called tags in the code: `streamer_tags` / `tag_follows` is the **fan badge** followers wear (and following itself); `profiles.search_tags` holds the keywords shown as **tags** and searched on `/streamers` (`src/lib/search-tags.ts` merges spellings).
- Twitch: streamers connect their channel with plain OAuth (no scopes) via `src/lib/twitch.functions.ts` and `/auth/twitch/callback`. `TWITCH_CLIENT_ID` is a public var in `wrangler.jsonc`; the Worker needs the secret `TWITCH_CLIENT_SECRET`, and calls the database with `STATS_INGEST_KEY` through SECURITY DEFINER functions that check `is_worker_key()` (see `drizzle/migrations/0041_twitch_connect.sql`). Twitch EventSub posts `stream.online/offline` to `/api/twitch/eventsub` (HMAC-verified). As a fallback, page loads refresh live channels from Helix at most every 2 minutes (`scheduleTwitchRefresh` in `src/lib/twitch-sync.ts`). Locally, add `TWITCH_CLIENT_SECRET` to `.env.local`; EventSub only reaches production.
- Polls (`drizzle/migrations/0052_polls.sql`, `src/lib/polls.ts`): created, voted on and ended only through SECURITY DEFINER functions. Results and voters come out only after the end, and voters never for anonymous polls; keep it that way when adding queries. Staff polls are `official` (home page), streamers' polls need the `polls` feature (3 months) and show on their profile.
- Premium features are decided by the database: `premium_periods` (written only by the payment webhook as service_role) and `premium_features` (which term unlocks what); check them on the server with `has_entitlement(user, feature)`. `src/lib/premium.ts` only describes features for the interface and must match the seeded list (a test checks this).

## Architecture

- Anchor the pointer-inert crystal to the homepage hero image's floating-island coordinates using container-relative sizing; let it overlap the header and account for the mobile header in Live scrolling.
- Keep the homepage's compact story cards as a presentation variant of the shared PostCard; reuse live profiles and forum data without fabricating broadcast activity.
- The Crystal Tavern uses TanStack Start route modules for pages, server functions in `src/lib/*.functions.ts` grouped by area (content, account, tags, moderation, stats, votes, schedule, frames; shared helpers and permission checks in `src/lib/community-db.ts`) for all community data operations, and Supabase tables with RLS as the permission boundary so role checks cannot be bypassed by the browser.
- Public profile, blog, and forum reads use public server functions; mutations and staff dashboards require authenticated server functions, with moderator/admin checks repeated inside privileged handlers.
- Account roles live separately from profiles and are reduced to the highest role for navigation; never store permissions in editable profile metadata.
