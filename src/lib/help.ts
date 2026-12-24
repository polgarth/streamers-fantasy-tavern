// Help centre content: a short "first steps" tutorial and the searchable Q&A on /help.
// Keep the wording in step with the labels on the site (buttons, tabs, menu items).

export type HelpLink = {
  label: string;
  to: string;
  hash?: string;
  search?: Record<string, string>;
};

export type HelpEntry = {
  /** Stable anchor, so an answer can be linked as /help#id. */
  id: string;
  question: string;
  answer: string[];
  links?: HelpLink[];
  /** Extra words people might search for that don't appear in the text. */
  keywords?: string;
};

export type HelpTopic = { id: string; title: string; entries: HelpEntry[] };

export type TutorialStep = { title: string; text: string; link: HelpLink };

export const tutorial: TutorialStep[] = [
  {
    title: "Create your account",
    text: "Press Register in the top right corner. Use your email and a password, or sign in with Google.",
    link: { label: "Register", to: "/auth", search: { mode: "signup" } },
  },
  {
    title: "Make your profile yours",
    text: "Open My profile from the menu under your avatar. Set your display name, a picture and a few words about you.",
    link: { label: "My profile", to: "/profile" },
  },
  {
    title: "Follow your streamers",
    text: "Search the Streamers page by game, style or name and press Follow. Press the bell next to it to be told when they go live.",
    link: { label: "Streamers", to: "/streamers" },
  },
  {
    title: "Join the conversation",
    text: "Start a discussion on the forum, vote on threads and heart the blog stories you enjoy.",
    link: { label: "Forum", to: "/forum" },
  },
  {
    title: "Dress up",
    text: "Wear the avatar frames streamers give you and the titles you earn by writing. Everything is in Cosmetics.",
    link: { label: "Cosmetics", to: "/profile", hash: "cosmetics" },
  },
];

const cosmeticsTab = (tab: "frames" | "titles" | "tags", label: string): HelpLink => ({
  label,
  to: "/profile",
  hash: `cosmetics-${tab}`,
});
const profile: HelpLink = { label: "Open My profile", to: "/profile" };
const streamerPanel: HelpLink = { label: "Open the Streamer panel", to: "/streamer" };

export const helpTopics: HelpTopic[] = [
  {
    id: "account",
    title: "Your account",
    entries: [
      {
        id: "create-account",
        question: "How do I create an account?",
        answer: [
          "Press Register in the top right corner of any page. Sign up with your email and a password, or continue with Google.",
          "Reading the blog, the forum and the Live page doesn't need an account. You need one to write, vote, follow streamers and send messages.",
        ],
        links: [{ label: "Register", to: "/auth", search: { mode: "signup" } }],
        keywords: "sign up signup register join new account login log in",
      },
      {
        id: "forgot-password",
        question: "I forgot my password. What now?",
        answer: [
          'On the Sign in page press "Forgot password?" and enter your email. We\'ll send you a link to choose a new password.',
        ],
        links: [{ label: "Sign in", to: "/auth", search: { mode: "signin" } }],
        keywords: "reset password lost login can't sign in",
      },
      {
        id: "edit-profile",
        question: "How do I change my name, avatar or description?",
        answer: [
          "Open the menu under your avatar in the top right corner and choose My profile. In Profile settings you can change your display name, username and About you (up to 500 characters).",
          "For your picture, paste a link to an image in Avatar image URL.",
        ],
        links: [profile],
        keywords: "avatar picture photo image bio about me nickname username display name edit",
      },
      {
        id: "profile-look",
        question: "Can I change how my profile looks?",
        answer: [
          "Yes, with the 3-month or yearly plan. In My profile → Profile look you can write your own CSS: colours, backgrounds, fonts, borders and animations. It changes only your public profile page, never the rest of the Tavern.",
          'Open "What you can style" there for the class names you can use and the rules. Images can come only from a few trusted image hosts.',
        ],
        links: [profile],
        keywords: "css style theme look design custom background colour font profile janitor",
      },
      {
        id: "download-data",
        question: "How do I download my data?",
        answer: [
          'Go to My profile, scroll down to Your data and press "Download my data". You get a file with everything we store about you.',
        ],
        links: [profile, { label: "Privacy policy", to: "/privacy" }],
        keywords: "export gdpr rodo copy personal data",
      },
      {
        id: "delete-account",
        question: "How do I delete my account?",
        answer: [
          "Go to My profile, scroll down to Your data and press Delete account. Your account and everything you wrote are removed straight away and can't be brought back, so download your data first if you want a copy.",
        ],
        links: [profile],
        keywords: "remove account close account erase gdpr rodo",
      },
    ],
  },
  {
    id: "streamers",
    title: "Following streamers and notifications",
    entries: [
      {
        id: "find-streamers",
        question: "How do I find streamers who play my favourite game?",
        answer: [
          "Use the search on the Streamers page or Find a streamer on the home page. Type a game, a style or a name, for example FF8, cozy or Zelda. Different spellings of the same game find the same people.",
          "You can also press tags to filter: choose several to see only people who have all of them. Streamers who are live come first. Press a tag on a streamer's card or profile to see everyone who shares it.",
        ],
        links: [{ label: "Streamers", to: "/streamers" }],
        keywords: "search find tag keyword game genre filter discover",
      },
      {
        id: "follow",
        question: "How do I follow a streamer?",
        answer: [
          "Press Follow on the Streamers page or on the streamer's profile. The streamer can see you in their list of followers. Press Following to unfollow.",
        ],
        links: [{ label: "Streamers", to: "/streamers" }],
        keywords: "subscribe follow unfollow fan",
      },
      {
        id: "live-notifications",
        question: "How do I get notified when a streamer goes live?",
        answer: [
          "Follow the streamer, then press the bell next to Following. Your browser asks for permission: allow it. From then on you get a notification on that device each time the streamer presses Go live.",
          "Notifications are per device. Press the bell on your phone and on your computer if you want them on both.",
          "On iPhone and iPad (iOS 16.4 or later) notifications only work from the home-screen app: in Safari tap Share, then Add to Home Screen, open the Tavern from your home screen, sign in and press the bell there.",
        ],
        links: [{ label: "Streamers", to: "/streamers" }],
        keywords: "push notification bell alert notify me live stream started phone android iphone",
      },
      {
        id: "notifications-not-arriving",
        question: "I turned notifications on but nothing arrives",
        answer: [
          "Check that notifications are allowed for thecrystaltavern.com in your browser's site settings and for the browser itself in your phone's settings.",
          'On Android, especially Xiaomi, Redmi, POCO, Huawei and Samsung phones, turn off battery saving for Chrome: Settings → Apps → Chrome → Battery → "No restrictions". Battery saving can stop notifications from being delivered.',
          "A private DNS, a VPN or an ad blocker can block the browser's push service. Try once with them off.",
          "A notification is sent only at the moment a streamer goes live, at most 3 times a day per streamer. Switching channels while already live doesn't send another one.",
        ],
        keywords:
          "not working no notification push service error registration failed battery saver xiaomi redmi android chrome dns vpn adblock",
      },
      {
        id: "notifications-off",
        question: "How do I turn notifications off?",
        answer: [
          "Press the bell next to the streamer again to stop notifications from them. To stop all notifications on a device, go to Cosmetics → Fan badges and press Turn off under Notifications on this device, or block them in your browser.",
        ],
        links: [cosmeticsTab("tags", "Open Fan badges")],
        keywords: "disable mute stop notifications unsubscribe",
      },
    ],
  },
  {
    id: "cosmetics",
    title: "Cosmetics: frames, titles and fan badges",
    entries: [
      {
        id: "wear-frame",
        question: "How do I put on an avatar frame?",
        answer: [
          "Open the menu under your avatar and choose Cosmetics, then the Frames tab. Pick the frame you want to wear; it shows around your avatar everywhere on the Tavern. Choose No frame to take it off.",
          "Some frames have an effect such as sparkles or smoke, which you can choose there too.",
        ],
        links: [cosmeticsTab("frames", "Open Frames")],
        keywords: "frame border ring avatar wear equip put on cosmetic effect sparkles smoke",
      },
      {
        id: "get-frame",
        question: "How do I get a frame?",
        answer: [
          "Streamers give a version of their own avatar frame to the followers they choose, so follow the streamers you watch. When you get one, it is waiting in Cosmetics → Frames, marked with a dot.",
          "Moderators and administrators get their role frame automatically.",
        ],
        links: [{ label: "Streamers", to: "/streamers" }, cosmeticsTab("frames", "Open Frames")],
        keywords: "earn frame gift frame receive frame new frame",
      },
      {
        id: "titles",
        question: "How do I earn and show a title?",
        answer: [
          "Titles are earned automatically as you write: some for forum threads and replies, others for blog stories. You keep them for good.",
          "In Cosmetics → Titles you can see your progress and choose which title to show. It appears on a flag under your avatar.",
        ],
        links: [cosmeticsTab("titles", "Open Titles")],
        keywords: "title flag badge rank earn achievement",
      },
      {
        id: "show-tag",
        question: "How do I show a streamer's fan badge next to my name?",
        answer: [
          "Follow a streamer who has a fan badge, then open Cosmetics → Fan badges and choose the one you want to show. Only one is shown at a time.",
        ],
        links: [cosmeticsTab("tags", "Open Fan badges")],
        keywords: "tag badge guild clan next to name",
      },
    ],
  },
  {
    id: "become-streamer",
    title: "For streamers and creators",
    entries: [
      {
        id: "apply",
        question: "How do I become a streamer or content creator?",
        answer: [
          'Press "Become a streamer or creator" on the Streamers page and fill in the form. First choose Streamer (you stream live) or Content creator (you make clips, videos, Shorts or TikToks, with or without streaming). Then add links to 1 to 5 of your channels (Twitch, YouTube, TikTok, Kick and others) and write a few words about you and what you make, at least 50 characters.',
          "The administrator reviews every application and gives you the rank you chose. Both ranks get exactly the same tools; only the badge next to your name differs. The application page shows where yours stands. If it's turned down, you can apply again after 7 days.",
        ],
        links: [{ label: "Apply", to: "/streamers/apply" }],
        keywords:
          "application apply form streamer content creator clips videos tiktok shorts youtuber rank role request join",
      },
      {
        id: "streamer-panel",
        question: "Where is the Streamer panel?",
        answer: [
          "Once you have the Streamer or Content creator rank, open the menu under your avatar and choose Streamer panel. Its tabs are Profile (your tags and channels), Share (new clips and videos), Schedule, Polls, Followers, Statistics, Notifications, Frames and Subscription.",
        ],
        links: [streamerPanel],
        keywords: "dashboard panel settings streamer tools",
      },
      {
        id: "search-tags",
        question: "How do I add tags so viewers can find me?",
        answer: [
          "In the Streamer panel → Profile or in My profile, find Your tags. Type a game, genre or style and press Add, or pick a suggestion, then press Save tags. You can have up to 8.",
          "Tags show on your card and profile, and viewers can search for them on the Streamers page. They're separate from your fan badge, which your followers wear next to their name.",
        ],
        links: [streamerPanel],
        keywords: "tags keywords search found discover game genre ffviii fantasy",
      },
      {
        id: "go-live",
        question: "How do I go live on the Tavern?",
        answer: [
          "If you connected Twitch, this happens by itself when you start streaming on Twitch. Otherwise press Go live (on the Live page or in My profile) and choose the channel you're streaming on. You're shown as live and your followers who rang the bell get a notification. Press End stream in the header when you finish.",
          "First add your channels in the Streamer panel → Profile, under Where you stream.",
        ],
        links: [{ label: "Live", to: "/live" }, streamerPanel],
        keywords: "go live start stream end stream channel twitch youtube tiktok",
      },
      {
        id: "share-content",
        question: "How do I share a new clip or video?",
        answer: [
          "In the Streamer panel → Share, paste the link to your new TikTok, YouTube video or Short, or a clip from anywhere else. We fill in the title and preview image when the platform shares them; you can change the title and add a few words.",
          "The video appears on your profile and on the home page under New from our creators. If you leave Notify my followers on, followers who rang the bell get a notification: up to 3 a day, separate from live notifications. You can share up to 10 links a day and remove them at any time.",
        ],
        links: [{ label: "Open Share", to: "/streamer", search: { tab: "share" } }],
        keywords:
          "share clip video tiktok youtube shorts upload post new content notify followers announce",
      },
      {
        id: "connect-twitch",
        question: "How do I connect my Twitch channel?",
        answer: [
          "In My profile or the Streamer panel → Profile, in the Where you stream box under Connect your accounts, press Connect Twitch and sign in to Twitch. We only learn your Twitch name; we never get your password or access to your account.",
          "Once connected, your Twitch link gets a verified mark, you're shown as live on the Tavern automatically when you start streaming on Twitch (no need to press Go live), your followers get a notification, and your card shows the stream's preview, title, game and viewers. You can disconnect at any time in the same place.",
        ],
        links: [{ label: "Open the Streamer panel", to: "/streamer", search: { tab: "profile" } }],
        keywords: "twitch connect link verified verify badge automatic auto live sync account",
      },
      {
        id: "schedule",
        question: "How do I set my stream schedule?",
        answer: [
          "In the Streamer panel → Schedule, add your weekly streams and one-off or skipped dates. Viewers see them on your profile as a weekly calendar and on the Live page, in their own time zone. Under What viewers see you pick the calendar colour and whether its frame is darker or lighter than the background, and you can skip a single date.",
        ],
        links: [{ label: "Open the Schedule", to: "/streamer", search: { tab: "schedule" } }],
        keywords: "calendar timetable plan weekly colour color look frame skip",
      },
      {
        id: "create-poll",
        question: "How do I create a poll?",
        answer: [
          "Open the Streamer panel → Polls, write a question and 2 to 10 answers and set when the poll ends. You can also plan its start, allow several answers, let members add their own answer and make it anonymous. Polls come with the 3-month plan and longer; you can have 5 open or planned at once.",
          "The poll appears on your profile and the Polls page, and a bar on the home page announces it. You can end or delete it at any time.",
        ],
        links: [{ label: "Open Polls", to: "/streamer", search: { tab: "polls" } }],
        keywords: "poll survey vote question ask viewers anonymous answers premium",
      },
      {
        id: "give-frame",
        question: "How do I give my frame to a viewer?",
        answer: [
          "In the Streamer panel → Frames you see how many frames you can give, how many you have given and how many are left. Your followers are listed below; press Give next to a name. Only people who follow you can receive your frame.",
        ],
        links: [{ label: "Open Frames", to: "/streamer", search: { tab: "frames" } }],
        keywords: "gift frame reward viewer follower limit",
      },
      {
        id: "write-blog",
        question: "Can I write on the blog?",
        answer: [
          "Streamers and administrators write blog stories in the Creator studio, in the menu under your avatar. Everyone can comment on stories and heart them.",
          "To format a story, select text and use the toolbar above the editor: bold, italic, underline, left, centre or right alignment, a text colour and three slightly larger sizes. Preview shows how it will look.",
          "For the cover, use a 16:9 picture, ideally 1600 × 900 pixels, as WebP or JPG under 500 KB. It shows uncropped on the story page and on blog cards.",
        ],
        links: [{ label: "Creator studio", to: "/studio" }],
        keywords:
          "blog post article story write publish studio format bold italic underline centre colour size cover image",
      },
    ],
  },
  {
    id: "community",
    title: "Forum, messages and safety",
    entries: [
      {
        id: "forum-thread",
        question: "How do I start a forum discussion?",
        answer: [
          'Go to the Forum and press "Start a discussion". Pick a category, give it a title and write your post. Use + and − to vote on threads and replies.',
        ],
        links: [{ label: "Forum", to: "/forum" }],
        keywords: "thread topic post reply vote forum new",
      },
      {
        id: "vote-poll",
        question: "How do polls work, and who sees my vote?",
        answer: [
          "Sign in, choose an answer and press Vote. You can change it until the poll ends. Then press Check the result: it shows how the answers did and marks the one you chose.",
          "Each poll says whether it's anonymous or public. In an anonymous poll nobody, including its author and the staff, sees who voted for what. In a public one signed-in members can see it after the end.",
        ],
        links: [{ label: "Polls", to: "/polls" }],
        keywords: "poll survey vote result percent anonymous public private change",
      },
      {
        id: "private-messages",
        question: "How do I send a private message?",
        answer: [
          "Open someone's profile and press Message. Your conversations are under the envelope icon in the header, with the number of unread ones next to it. Only the two of you can read a conversation.",
        ],
        links: [{ label: "Messages", to: "/messages" }],
        keywords: "pm dm direct message chat inbox envelope write to",
      },
      {
        id: "block-report-message",
        question: "Someone is bothering me in messages",
        answer: [
          "Press Block at the top of the conversation: neither of you can write to the other until you unblock. To report a message, press the flag next to it. Moderators see only that message and a few before it, never the rest of your conversation.",
        ],
        links: [{ label: "Messages", to: "/messages" }],
        keywords: "block report harassment spam abuse flag unwanted",
      },
      {
        id: "report-post",
        question: "How do I report a post or comment?",
        answer: [
          "Press Report under the forum thread, reply, blog story or comment, choose a reason and send it. The moderation team reviews every report.",
        ],
        keywords: "report flag spam hate spoiler rule violation moderation",
      },
      {
        id: "rules",
        question: "What are the rules?",
        answer: [
          "Be kind, mark spoilers and don't spam. Breaking the rules can lead to a warning, a mute (you can read but not write) or a ban. The full rules are in the Terms.",
        ],
        links: [{ label: "Terms", to: "/terms" }],
        keywords: "rules terms warning mute ban punishment",
      },
    ],
  },
];

/** Lower case without accents, so "Zażółć" matches "zazolc". */
export function normalise(text: string) {
  return text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ł/g, "l");
}

function searchableText(entry: HelpEntry) {
  return normalise([entry.question, ...entry.answer, entry.keywords ?? ""].join(" "));
}

/**
 * Entries containing every word of the query (in any order), grouped by topic.
 * Matches in the question rank first. An empty query returns everything.
 */
export function searchHelp(query: string, topics: HelpTopic[] = helpTopics): HelpTopic[] {
  const words = normalise(query).split(/\s+/).filter(Boolean);
  if (!words.length) return topics;
  return topics
    .map((topic) => ({
      ...topic,
      entries: topic.entries
        .filter((entry) => {
          const text = searchableText(entry);
          return words.every((word) => text.includes(word));
        })
        .sort((a, b) => {
          const inQuestion = (entry: HelpEntry) =>
            words.filter((word) => normalise(entry.question).includes(word)).length;
          return inQuestion(b) - inQuestion(a);
        }),
    }))
    .filter((topic) => topic.entries.length);
}
