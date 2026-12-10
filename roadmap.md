# The Crystal Tavern — build roadmap

- [x] Align crystal with the floating island, remove hero Blog/Forum buttons, and replace hamburger with right-aligned sign-in/register

- [x] Extend the hero crystal into the header; expose login, registration, blog, forum and a large Live jump on desktop/mobile

- [x] Match the original mockup's compact header, panoramic kingdom, and blog/forum composition; verify desktop and mobile

- [x] Dark navy, gold and crystal-teal visual system and responsive community home page
- [x] Email/password, Google and Lovable sign-in, sign-up, password reset and session-aware navigation
- [x] Public profiles with avatar URL, bio and stream link (direct uploads blocked by workspace policy)
- [x] Four secured roles: user, streamer, moderator, admin; initial admin: polgarth@gmail.com
- [x] Blog posts, comments and streamer publishing tools
- [x] Forum categories, threads, replies, reporting and moderation tools
- [x] Admin role/category management and role-specific dashboards
- [x] Verify public flows, role permission unit tests, route guards, responsive visuals and metadata
- [x] Add story and draft editing to the creator studio
- [x] Show reported content with inline correction and restore tools in moderation
- [x] Add category editing and require a stream URL before Live status
- [x] Verify signed-in user, streamer, moderator and admin flows with a temporary account
- [ ] Enable public avatar uploads if the workspace public-bucket policy is changed
- [x] Schedule blog posts for a chosen date and time, with a publishing schedule in the creator studio
- [x] Several streaming channels per profile and a Go live button that opens the chosen platform
- [x] Live page listing creators who are live, with stream previews where the platform provides one
- [x] Banned-word dictionary managed by moderators; public pages mask matches with asterisks
- [ ] Apply migrations 0001 and 0002 to the Supabase database
- [x] SEO: Final Fantasy and Zelda game hubs, structured data, sitemap, robots.txt, noindex for private pages
- [x] SEO checklist and search preview in the creator studio
- [x] Streamer panel (Profile, Statistics, Notifications, Subscription tabs) and the premium entitlements foundation (stage E1)
- [x] E2: profile visit statistics in the Statistics tab (Premium), plus a streamer profile ranking for administrators
- [x] E3: streamer tags (name and logo, Premium), followed by viewers who show one next to their name and choose live notifications per streamer
- [x] E4: Web Push live notifications (VAPID, service worker, home-screen app on iOS); every streamer's Go live notifies followers who asked for it, 3 per streamer per 24 h
- [ ] E5: payments, plans, webhooks, Subscription tab, terms of sale
- [ ] E6: premium avatar frame, profile customisation, animated avatar
- [ ] Set VITE_SITE_URL to the public domain and submit /sitemap.xml in Google Search Console
