# The Crystal Tavern

[![CI](https://github.com/polgarth/streamers-fantasy-tavern/actions/workflows/ci.yml/badge.svg)](https://github.com/polgarth/streamers-fantasy-tavern/actions/workflows/ci.yml)

**A community site for fantasy game streamers and their viewers.** It hosts blogs, forums and live streams for Final Fantasy, Zelda and other fantasy series. It runs in production at **[thecrystaltavern.com](https://thecrystaltavern.com)** with real streamers on it.

![Home page](docs/screenshots/home.png)

I designed and built it on my own with AI coding assistants: first Lovable, then Claude Code. This README describes what the site does, how it is put together, and how I worked with AI so that the result stays safe and maintainable, not just "it runs".

---

## What it does

| Area                 | Features                                                                                                                                                                                                                                                                                                                                                                              |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Content**          | Blog with categories and covers; forum with threads, replies, votes and archiving; a page showing who is live; streaming schedules                                                                                                                                                                                                                                                    |
| **Streamers**        | Public streamer directory, searchable by tags (games, genres, style; spellings like FF8 and Final Fantasy VIII count as one); following, plus wearing a streamer's fan badge on your profile; an application form to become a streamer, reviewed by the admin; push notifications to followers when a streamer goes live (Web Push encrypted with WebCrypto, no third-party push SDK) |
| **Cosmetics**        | Animated avatar frames. Each streamer has their own frame and can gift a simplified version to their followers. Administrators and moderators get role frames automatically; the frames use canvas effects (fire, smoke, sparks, glitch).                                                                                                                                             |
| **Private messages** | One-to-one conversations, unread counter, blocking, reporting a message to moderators                                                                                                                                                                                                                                                                                                 |
| **Moderation**       | Reports, warnings, mutes and bans with expiry dates, a word filter, an admin notification bell                                                                                                                                                                                                                                                                                        |
| **Privacy and GDPR** | Cookie consent, a full personal data export, account deletion that removes everything the person wrote, visit statistics without stored IP addresses (salted daily hashes only), and a privacy policy that is kept up to date with each feature                                                                                                                                       |

<p>
  <img src="docs/screenshots/streamers.png" width="62%" alt="Streamer directory" />
  <img src="docs/screenshots/mobile-streamers.png" width="30%" alt="Streamer directory on a phone" />
</p>

## Stack

- **Front end and server:** [TanStack Start](https://tanstack.com/start) (React 19, file-based routes, server functions, SSR), React Query, Tailwind CSS 4, shadcn/ui.
- **Data:** Supabase (Postgres, Auth, Storage). The schema is managed with SQL migrations in [`drizzle/migrations`](drizzle/migrations); there are 39 of them so far.
- **Hosting:** a Cloudflare Worker. Every push to `main` deploys to production.
- **Quality:**
  - TypeScript in strict mode (`exactOptionalPropertyTypes`), ESLint and Prettier;
  - Vitest unit tests;
  - database permission tests ([`db-tests/`](db-tests));
  - Playwright smoke tests in a desktop and a phone viewport ([`e2e/`](e2e)).

## Architecture

```
Browser ──► Cloudflare Worker (src/server.ts)
              │  security headers (CSP, HSTS, frame-ancestors none…)
              │  privacy-preserving visit counting
              ▼
           TanStack Start: routes (src/routes) + server functions (src/lib/*.functions.ts)
              │  zod validation, then a Supabase client acting AS THE SIGNED-IN MEMBER
              ▼
           Postgres with row level security, triggers and SECURITY DEFINER functions
              = the real permission boundary
```

**The database enforces every rule, not the interface.**

- Server functions call Postgres with the member's own token, so row level security applies to every query.
- Rules that span several rows are triggers or `SECURITY DEFINER` functions with explicit checks. Examples:
  - a streamer can gift frames only to their own followers;
  - a rejected applicant can apply again only after 7 days;
  - a member can send at most 15 messages a minute and start at most 20 new conversations a day.
- The interface only mirrors these rules to give friendly messages. It can be bypassed with DevTools and nothing changes.

Some examples of decisions this led to:

- **Private messages are invisible to administrators.** Only the two participants can read a conversation; the policies are written so that the admin role does not get through them. When someone reports a message, the database stores a snapshot of that message and up to four messages before it. Moderators see only the snapshot, never the whole conversation.
- **Roles live in their own table.** Roles are never stored in editable profile data. Promotions and demotions go through a single function that also keeps role-dependent items in sync. For example, becoming a moderator grants the moderator frame, and losing the role takes the frame off.
- **New tables get no grants by default.** Each migration grants exactly the operations it needs. For example, members may only `insert` an application, and only the administrator's function can change its status.

## How I worked with AI

The code was written with AI assistants; the decisions, reviews and acceptance were mine. The history shows the process:

1. **Prototype in Lovable** (Nov 2026). I generated the first version of the site, the design and the early schema through prompts. The `gpt-engineer-app[bot]` commits at the start of the history come from this phase.
2. **Moving to my own workflow.** I moved the database to my own Supabase project, the hosting to Cloudflare, and the work to Claude Code in my editor. From then on:
   - every change goes on a branch and through a pull request;
   - I review it, and nothing merges without my approval;
   - before each larger feature, I write down the plan and the product decisions. Examples: who may message whom, what moderators may see, how gifted frames behave.
3. **Checks for each feature:**
   - **Migrations are tested before they are applied.** A test script runs the migration inside a transaction, acts as different members (anonymous, member, streamer, moderator, admin), checks what is allowed and what is refused, and then rolls everything back. These checks became the permanent [`db-tests/`](db-tests) suite.
   - Typecheck, lint, unit tests and a production build run before every merge.
   - I check the interface in a real browser on both desktop and phone sizes.
   - Every feature that stores personal data also updates the data export, account deletion and the privacy policy.

What I learned: AI writes code quickly, but it does not decide on its own where the security boundary is, what users may see, or when a feature is finished. Making those decisions explicit and enforcing them in the database is what makes AI-written code trustworthy.

## Running it locally

```sh
npm install
cp .env.example .env.local   # only needed for test:db; the public Supabase settings are in .env
npm run dev
```

| Command            | What it does                                                                            |
| ------------------ | --------------------------------------------------------------------------------------- |
| `npm test`         | Unit tests (Vitest)                                                                     |
| `npm run test:db`  | Database permission tests. Each suite runs in a transaction that is always rolled back. |
| `npm run test:e2e` | Read-only Playwright smoke tests, desktop and phone (starts the dev server itself)      |
| `npm run lint`     | ESLint + Prettier                                                                       |
| `npm run build`    | Production build for Cloudflare Workers                                                 |

## Credits

Built by Artur ([@polgarth](https://github.com/polgarth)) with Lovable and Claude Code. The community started in xpdomplays's Discord. Game names belong to their owners; this is a fan community with no ties to the publishers.
