import type { ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageIntro } from "@/components/community/PageIntro";
import { Button } from "@/components/ui/button";
import { openCookieSettings, consentStorageKey, visitorStorageKey } from "@/lib/consent";
import { banNoticeStorageKey } from "@/lib/ban-notice";
import { snowStorageKey } from "@/lib/snow";
import { dataController, minimumAge, privacyEmail, privacyLastUpdated } from "@/lib/legal";
import { breadcrumbs, seo } from "@/lib/seo";

export const Route = createFileRoute("/privacy")({
  head: () =>
    seo(
      "Privacy Policy",
      "How The Crystal Tavern handles your data: what we store and where, the emails we send, cookies and local storage, and how to download or delete your account.",
      {
        path: "/privacy",
        jsonLd: breadcrumbs([
          { name: "Home", path: "/" },
          { name: "Privacy Policy", path: "/privacy" },
        ]),
      },
    ),
  component: PrivacyPage,
});

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-28 border-b py-10 last:border-b-0">
      <h2 className="font-editorial text-2xl font-bold">{title}</h2>
      <div className="mt-4 space-y-4 text-base leading-7 text-foreground/85">{children}</div>
    </section>
  );
}

function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full min-w-[34rem] text-left text-sm">
        <thead className="bg-muted/50 text-xs uppercase tracking-wider text-muted-foreground">
          <tr>
            {head.map((cell) => (
              <th key={cell} scope="col" className="px-4 py-3 font-semibold">
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index} className="border-t align-top">
              {row.map((cell, cellIndex) => (
                <td key={cellIndex} className="px-4 py-3 leading-6">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const Mail = () => (
  <a
    href={`mailto:${privacyEmail}`}
    className="font-semibold text-primary underline-offset-4 hover:underline"
  >
    {privacyEmail}
  </a>
);

function PrivacyPage() {
  return (
    <>
      <PageIntro
        eyebrow="Privacy policy"
        title="Your data at the Tavern"
        description={`What we store, where it lives, which emails you'll get and how to take your data with you or delete it. Last updated ${privacyLastUpdated}.`}
      />
      <div className="section-shell max-w-3xl pb-16">
        <nav aria-label="On this page" className="mt-10 rounded-lg border p-5 text-sm">
          <p className="eyebrow">On this page</p>
          <ol className="mt-3 grid gap-1.5 text-muted-foreground sm:grid-cols-2">
            {[
              ["who", "Who looks after your data"],
              ["what", "What we collect and why"],
              ["where", "Where your data is stored"],
              ["emails", "Emails we send"],
              ["cookies", "Cookies and local storage"],
              ["retention", "How long we keep it"],
              ["delete", "Deleting your account"],
              ["rights", "Your rights"],
            ].map(([id, label]) => (
              <li key={id}>
                <a href={`#${id}`} className="hover:text-primary">
                  {label}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <Section id="who" title="Who looks after your data">
          <p>
            The Crystal Tavern is a community site for Final Fantasy, Zelda and fantasy RPG players
            and streamers. The controller of your personal data under the EU General Data Protection
            Regulation (GDPR) is <strong>{dataController}</strong>.
          </p>
          <p>
            For anything about your data, write to <Mail />. We'll answer within one month.
          </p>
          <p>
            The rules for using the site are in our{" "}
            <Link
              to="/terms"
              className="font-semibold text-primary underline-offset-4 hover:underline"
            >
              Terms of Service
            </Link>
            .
          </p>
        </Section>

        <Section id="what" title="What we collect and why">
          <Table
            head={["Data", "Why", "Legal basis"]}
            rows={[
              [
                "Email address, password (stored only as a secure hash), display name, username",
                "To create your account and let you sign in",
                "Providing the service you signed up for (Art. 6(1)(b) GDPR)",
              ],
              [
                "Name, email and profile picture from Google, if you sign in with Google",
                "To create or sign in to your account",
                "Providing the service (Art. 6(1)(b))",
              ],
              [
                "Bio, avatar link, streaming channel links and custom profile CSS you add (images in it load from the few image hosts listed in Profile look)",
                "To show your public profile and stream",
                "Providing the service (Art. 6(1)(b))",
              ],
              [
                "Blog posts, forum threads, replies and comments",
                "To publish what you write. These are public.",
                "Providing the service (Art. 6(1)(b))",
              ],
              [
                "Your + and − votes on forum threads and replies, and the blog posts you heart",
                "To count votes and hearts. Only the totals are public; nobody else can see how you voted or what you liked.",
                "Providing the service (Art. 6(1)(b))",
              ],
              [
                "Premium periods: length, start and end dates, and whether it was paid or granted by us",
                "To give you the premium features you're entitled to",
                "Providing the service (Art. 6(1)(b))",
              ],
              [
                "Whether you show the Legend badge, and whether you're a featured streamer",
                "With the yearly plan a gold Legend badge shows next to your name, so others can see you have that plan (public); you can hide it in Profile → Cosmetics. Streamers with the yearly plan are also shown in Featured streamers on the home page and listed first among live streams (public), while the plan lasts.",
                "Providing the service (Art. 6(1)(b))",
              ],
              [
                "Streamers you follow, the streamer's fan badge you show next to your name, and whether you want live notifications from each streamer",
                "To show the streamers you follow in your profile, show your chosen fan badge (public) and to tell you when those streamers go live. A streamer sees who follows them (your display name, username, avatar, when you followed and whether you show their fan badge), but not your notification choices. Apart from the fan badge you choose to show, nobody else can see whom you follow.",
                "Providing the service (Art. 6(1)(b))",
              ],
              [
                "Avatar frames you have, who gave each one and when, the frame you wear and the effect and effect colour you chose for each frame, and the frames you gave as a streamer or administrator",
                "To show the frame you chose around your avatar (public) and to keep each streamer within their limit. Only the frame you wear is public; the streamer who gave you a frame sees your public profile in their list.",
                "Providing the service (Art. 6(1)(b))",
              ],
              [
                "Titles you have earned and when, the one you show, and which new items (titles, frames) you have already looked at",
                "To award titles for what you write, show the title you chose under your avatar (public) and tell you when you get something new. Titles are worked out from your visible forum posts and published blog posts.",
                "Providing the service (Art. 6(1)(b))",
              ],
              [
                "Private messages: your conversations, the messages in them and when they were sent and read, the members you blocked, and messages you reported",
                "To deliver your messages. Only you and the person you're talking to can read a conversation; we don't read them. If you report a message, our moderators see that message and up to four before it, so they can act on the report. Blocked members can't message you.",
                "Providing the service (Art. 6(1)(b)); for reports, our legitimate interest in keeping members safe (Art. 6(1)(f))",
              ],
              [
                "Streamer and content creator applications: the rank you ask for, the channel links and the text about yourself you send, when you sent it, and whether it was approved or rejected and when",
                "To decide whether to give you the Streamer or Content creator rank. Only our administrator can read applications; you see your own on the application page. If an application is rejected, you can apply again after 7 days.",
                "Providing the service you ask for (Art. 6(1)(b))",
              ],
              [
                "For each device where you turn on live notifications: the address your browser's push service gave us and the keys to encrypt messages to it. For streamers: when each live notification was sent and to how many devices",
                "To send the live notifications you asked for, and to keep each streamer within the daily limit",
                "Your consent (Art. 6(1)(a)), given by turning notifications on. Turn them off at any time in My profile or your browser.",
              ],
              [
                "For streamers who connect Twitch: the Twitch account id, login and display name, when you connected, and the ids of the notifications Twitch sends us about your channel. While you stream on Twitch: the stream's title, game, viewer count, start time and preview image",
                "To confirm the channel is yours (shown with a verified mark), to show you as live automatically and notify your followers, and to show what you're streaming. Your login and the stream details are public; the ids are never shown. We don't keep your Twitch password or a login token. Stream details are deleted when the stream ends; the rest when you disconnect Twitch or delete your account.",
                "Providing the service you ask for (Art. 6(1)(b))",
              ],
              [
                "For streamers and content creators: links you share to new clips or videos, their title, your note, the platform's preview image and when you shared them. For each new-content notification: when it was sent and to how many devices",
                "To show them on your profile and the home page and to notify your followers who rang the bell. The links are public. To fill in the title and preview image we ask TikTok or YouTube about the link you paste; they see our server's request, not you. You can remove a link at any time in the Streamer panel → Share.",
                "Providing the service you ask for (Art. 6(1)(b))",
              ],
              [
                "Polls you create, and your votes: which answers you chose and when",
                "To count each member once, let you change your vote and show you your own choice. In a public poll signed-in members see who voted for what after it ends. In an anonymous poll your choice is still stored with your account, but the site never shows it to anyone but you. An answer you add yourself is public, without your name.",
                "Providing the service you ask for (Art. 6(1)(b))",
              ],
              [
                "A streamer's own fan badge: its name and logo",
                "To show the badge on the site. These are public.",
                "Providing the service (Art. 6(1)(b))",
              ],
              [
                "For streamers and content creators: the tags you add to your profile (games, genres, style)",
                "To show them on your card and profile and let visitors find you by them. These are public.",
                "Providing the service (Art. 6(1)(b))",
              ],
              [
                "A streamer's time zone, weekly stream plan, one-off streams, skipped dates and the colour and frame chosen for their calendar",
                "To show the stream schedule on the streamer's profile and the Live page, converted to each visitor's time zone. These are public. Your own time zone is detected by your browser to show local times and is never sent to us.",
                "Providing the service (Art. 6(1)(b))",
              ],
              [
                "Reports you file and moderation actions on your account: warnings, mutes (you can read but not post) and bans (you can't sign in), with the reason and end date",
                "To keep the community safe. You see the reason and end date of a mute or ban yourself, and they're in your data download.",
                "Our legitimate interest in moderation (Art. 6(1)(f))",
              ],
              [
                "Anonymous visitor ID, whether you're signed in, the page you're on",
                "Live count of people on the site, shown to staff and streamers",
                "Your consent (Art. 6(1)(a)), only if you allow it",
              ],
              [
                "When a page is loaded: an anonymous ID made from your IP address and browser with a key that changes every day, and the name of a search engine crawler if it is one",
                "Daily visit totals for our administrators (unique visitors, visits, crawler visits), and daily totals of visits to each streamer's profile, which the streamer can see with Premium. Your IP address itself is never stored, and nobody can see who visited.",
                "Our legitimate interest in understanding how the site is used (Art. 6(1)(f))",
              ],
              [
                "IP address and basic request data handled by our hosting providers",
                "To deliver the site and protect it from abuse",
                "Our legitimate interest in running a secure site (Art. 6(1)(f))",
              ],
            ]}
          />
          <p>
            Your email address is never shown on the site. Other members only see your display name,
            username and what you choose to publish. We don't sell your data, show ads or use it for
            profiling.
          </p>
        </Section>

        <Section id="where" title="Where your data is stored">
          <Table
            head={["Provider", "What it does", "Location"]}
            rows={[
              [
                <strong key="s">Supabase</strong>,
                "Database, sign-in and file storage (fan badge logos): your account, email, profile and everything you post",
                "Amazon Web Services, US West (Oregon, USA)",
              ],
              [
                <strong key="c">Cloudflare</strong>,
                "Hosts the website and delivers pages",
                "Cloudflare's global network, nearest data centre to you",
              ],
              [
                <strong key="g">Google</strong>,
                "Sign-in with Google, only if you use it",
                "Google's global infrastructure",
              ],
              [
                <strong key="t">Twitch</strong>,
                "Confirms a streamer's channel when they connect Twitch, and tells us when connected channels start or end a stream. Only for streamers who connect Twitch.",
                "Twitch's infrastructure (USA)",
              ],
              [
                <strong key="p">Your browser's push service</strong>,
                "Delivers live notifications, only if you turn them on: Google (Chrome, Edge, Android), Mozilla (Firefox) or Apple (Safari). Messages are encrypted so the service can't read them.",
                "The provider's global infrastructure",
              ],
            ]}
          />
          <p>
            Because some of these providers process data outside the European Economic Area,
            transfers are covered by their data processing agreements, which include the European
            Commission's Standard Contractual Clauses, and where applicable the EU–US Data Privacy
            Framework.
          </p>
          <p>
            The{" "}
            <Link
              to="/live"
              className="font-semibold text-primary underline-offset-4 hover:underline"
            >
              Live
            </Link>{" "}
            page shows stream previews loaded directly from Twitch and YouTube, so those services
            can see your IP address when you open it. Fonts are served from our own site.
          </p>
        </Section>

        <Section id="emails" title="Emails we send">
          <p>
            We don't send newsletters, promotions or marketing emails, so there is nothing to
            unsubscribe from. You only ever get an email when you trigger it yourself:
          </p>
          <ul className="list-disc space-y-1 pl-6">
            <li>a link to confirm your address when you create an account,</li>
            <li>a password reset link when you ask for one,</li>
            <li>a confirmation when you change your email address.</li>
          </ul>
          <p>
            If we ever add a newsletter or email notifications, they will be opt-in with an
            unsubscribe link in every message, and unsubscribing will never affect your account.
          </p>
        </Section>

        <Section id="cookies" title="Cookies and local storage">
          <p>
            We don't use advertising or tracking cookies. The site keeps a few small items in your
            browser's storage:
          </p>
          <Table
            head={["Name", "Purpose", "Needed?"]}
            rows={[
              [
                <code key="a">sb-…-auth-token</code>,
                "Keeps you signed in. Removed when you sign out.",
                "Necessary",
              ],
              [
                <code key="b">crystal-tavern:post-auth</code>,
                "Remembers which page to return to during Google sign-in. Cleared right after.",
                "Necessary",
              ],
              [
                <code key="c">{consentStorageKey}</code>,
                "Remembers your choice in the privacy banner.",
                "Necessary",
              ],
              [
                <code key="f">{snowStorageKey}</code>,
                "Only if you turn off the falling snow in the footer: remembers that choice.",
                "Necessary",
              ],
              [
                <code key="e">{banNoticeStorageKey}</code>,
                'Only if your account is banned: the end date and reason, so the "banned" page stays after you\'re signed out. Removed when the ban ends.',
                "Necessary",
              ],
              [
                <code key="d">{visitorStorageKey}</code>,
                "Anonymous ID so the live visitor count counts you once across tabs.",
                "Only with your consent",
              ],
            ]}
          />
          <p>
            The live visitor count isn't stored anywhere: you disappear from it as soon as you close
            the site. You can change your choice at any time.
          </p>
          <Button variant="outline" onClick={openCookieSettings}>
            Change cookie settings
          </Button>
        </Section>

        <Section id="retention" title="How long we keep it">
          <p>
            We keep your account data for as long as you have an account. When you delete it, it's
            removed from our live database immediately. Copies may remain in our hosting provider's
            backups for a short time before they are overwritten.
          </p>
          <p>
            For visit statistics, including visits to streamers' profiles, we keep only daily
            totals. The anonymous daily IDs are deleted after one day, so visits can't be linked
            across days or back to you.
          </p>
          <p>
            A device stays registered for live notifications until you turn them off, delete your
            account, or the browser tells us the registration has expired.
          </p>
          <p>
            Hosting providers keep technical request logs for a short period for security, under
            their own policies.
          </p>
        </Section>

        <Section id="delete" title="Deleting your account">
          <p>
            You can delete your account yourself on your{" "}
            <Link
              to="/profile"
              className="font-semibold text-primary underline-offset-4 hover:underline"
            >
              profile page
            </Link>
            , or ask us at <Mail />. Deleting it is permanent:
          </p>
          <ul className="list-disc space-y-1 pl-6">
            <li>
              your login, email, profile, roles, streaming links and streamer applications are
              deleted,
            </li>
            <li>
              your private conversations are deleted, for the other person too, along with your
              blocks and the message reports you filed,
            </li>
            <li>your blog posts and the comments on them are deleted,</li>
            <li>your comments and forum replies are deleted,</li>
            <li>
              forum threads you started stay up so other members' replies aren't lost, but they are
              shown as written by a "Deleted member" and are no longer linked to you.
            </li>
          </ul>
          <p>Before deleting, you can download a copy of your data from the same page.</p>
        </Section>

        <Section id="rights" title="Your rights">
          <p>Under the GDPR you have the right to:</p>
          <ul className="list-disc space-y-1 pl-6">
            <li>
              <strong>access</strong> your data and <strong>take it with you</strong>: use "Download
              my data" on your profile,
            </li>
            <li>
              <strong>correct</strong> it: edit your profile at any time,
            </li>
            <li>
              <strong>delete</strong> it: delete your account on your profile,
            </li>
            <li>
              <strong>restrict</strong> or <strong>object</strong> to processing based on our
              legitimate interest,
            </li>
            <li>
              <strong>withdraw consent</strong> to the visitor count at any time in the cookie
              settings, and to live notifications in My profile or your browser, without affecting
              anything done before.
            </li>
          </ul>
          <p>
            Write to <Mail /> for anything you can't do yourself. You can also complain to a data
            protection authority. In Poland that's the President of the Personal Data Protection
            Office (UODO,{" "}
            <a
              href="https://uodo.gov.pl"
              className="font-semibold text-primary underline-offset-4 hover:underline"
              rel="noopener noreferrer"
              target="_blank"
            >
              uodo.gov.pl
            </a>
            ), or the authority where you live.
          </p>
          <p>
            You must be at least {minimumAge} to create an account. We'll update this page if
            anything changes and show the new date at the top.
          </p>
        </Section>
      </div>
    </>
  );
}
