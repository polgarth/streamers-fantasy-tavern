import { useState, type ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  Clapperboard,
  Clock,
  ExternalLink,
  Plus,
  Radio,
  Send,
  Trash2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth-provider";
import { PageIntro } from "@/components/community/PageIntro";
import { Button } from "@/components/ui/button";
import {
  applicationInput,
  applicationKindLabels,
  applicationRules,
  type ApplicationKind,
} from "@/lib/applications";
import { myApplicationQuery, submitStreamerApplication } from "@/lib/applications.functions";
import { errorMessage } from "@/lib/format";
import { breadcrumbs, seo } from "@/lib/seo";
import { detectPlatform, platformLabels } from "@/lib/streaming";

export const Route = createFileRoute("/streamers_/apply")({
  head: () =>
    seo(
      "Become a Streamer or Content Creator",
      "Stream or make videos about Final Fantasy, Zelda or other fantasy RPGs? Apply to join The Crystal Tavern as a streamer or content creator: share your channels and tell us a little about yourself.",
      {
        path: "/streamers/apply",
        jsonLd: breadcrumbs([
          { name: "Home", path: "/" },
          { name: "Streamers", path: "/streamers" },
          { name: "Become a streamer or creator", path: "/streamers/apply" },
        ]),
      },
    ),
  component: ApplyPage,
});

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

function ApplyPage() {
  const { user, loading } = useAuth();
  const { data, isLoading } = useQuery({ ...myApplicationQuery(), enabled: Boolean(user) });

  let body: ReactNode;
  if (loading || (user && isLoading))
    body = <p className="text-sm text-muted-foreground">Loading…</p>;
  else if (!user)
    body = (
      <Notice icon={<Radio className="size-6 text-primary" />} title="Sign in to apply">
        <p>You need a Tavern account to apply. It's free and takes a minute.</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Button asChild>
            <Link to="/auth" search={{ mode: "signup", redirect: "/streamers/apply" }}>
              Create an account
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/auth" search={{ mode: "signin", redirect: "/streamers/apply" }}>
              Sign in
            </Link>
          </Button>
        </div>
      </Notice>
    );
  else if (data?.isStreamer)
    body = (
      <Notice
        icon={<CheckCircle2 className="size-6 text-primary" />}
        title="You already have the rank"
      >
        <p>Your tools are waiting in your streamer panel.</p>
        <Button asChild className="mt-5">
          <Link to="/streamer">Open streamer panel</Link>
        </Button>
      </Notice>
    );
  else if (data?.latest?.status === "pending")
    body = (
      <Notice
        icon={<Clock className="size-6 text-primary" />}
        title="Your application is waiting for review"
      >
        <p>
          Sent on {dateFormat.format(new Date(data.latest.createdAt))}. We'll look at it soon. When
          it's approved, you'll get the {applicationKindLabels[data.latest.kind]} rank and your
          streamer panel opens up. Check back on this page to see the result.
        </p>
        <Submitted links={data.latest.links} about={data.latest.about} />
      </Notice>
    );
  else if (data?.latest?.status === "rejected" && data.retryAt)
    body = (
      <Notice icon={<XCircle className="size-6 text-muted-foreground" />} title="Not this time">
        <p>
          Your last application wasn't approved. You can apply again from{" "}
          {dateFormat.format(new Date(data.retryAt))}. In the meantime, join the forum and say
          hello. It helps us get to know you.
        </p>
        <Button asChild variant="outline" className="mt-5">
          <Link to="/forum">Visit the forum</Link>
        </Button>
      </Notice>
    );
  else body = <ApplyForm rejectedBefore={data?.latest?.status === "rejected"} />;

  return (
    <>
      <PageIntro
        eyebrow="Streamers"
        title="Become a streamer or content creator"
        description="Stream or make clips and videos about Final Fantasy, Zelda or other fantasy RPGs? Tell us where to find you. Streamers and content creators get a card in the directory, a Live button, followers, notifications, a schedule and more."
      />
      <div className="section-shell py-10 sm:py-12">
        <div className="mx-auto max-w-2xl">{body}</div>
      </div>
    </>
  );
}

function Notice({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="panel p-6 sm:p-8">
      {icon}
      <h2 className="display-title mt-4 text-2xl">{title}</h2>
      <div className="mt-3 text-sm leading-6 text-muted-foreground">{children}</div>
    </section>
  );
}

function Submitted({ links, about }: { links: string[]; about: string }) {
  return (
    <div className="mt-6 rounded-md border bg-background/40 p-4">
      <p className="text-xs font-bold uppercase tracking-wider text-foreground">What you sent</p>
      <ul className="mt-3 grid gap-1">
        {links.map((link) => (
          <li key={link} className="min-w-0">
            <a
              href={link}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex max-w-full items-center gap-1 text-primary hover:underline"
            >
              <span className="font-bold">{platformLabels[detectPlatform(link)]}</span>
              <span className="truncate">{link}</span>
              <ExternalLink className="size-3 shrink-0" />
            </a>
          </li>
        ))}
      </ul>
      <p className="mt-3 whitespace-pre-line break-words text-foreground/80">{about}</p>
    </div>
  );
}

function Hint({ children }: { children: ReactNode }) {
  return (
    <span className="mt-1 block text-xs font-normal normal-case leading-5 tracking-normal text-muted-foreground">
      {children}
    </span>
  );
}

function ApplyForm({ rejectedBefore }: { rejectedBefore: boolean }) {
  const [kind, setKind] = useState<ApplicationKind>("streamer");
  const [links, setLinks] = useState<string[]>([""]);
  const [about, setAbout] = useState("");
  const [busy, setBusy] = useState(false);
  const queryClient = useQueryClient();

  async function submit() {
    const parsed = applicationInput.safeParse({
      kind,
      links: links.filter((link) => link.trim()),
      about,
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Check the form");
      return;
    }
    setBusy(true);
    try {
      await submitStreamerApplication({ data: parsed.data });
      toast.success("Application sent");
      await queryClient.invalidateQueries({ queryKey: ["my-application"] });
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  const aboutLength = about.trim().length;
  return (
    <form
      className="panel p-6 sm:p-8"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      {rejectedBefore && (
        <p className="mb-6 rounded-md border border-dashed p-3 text-sm text-muted-foreground">
          Welcome back. You can apply again now.
        </p>
      )}

      <fieldset>
        <legend className="font-display text-xl font-semibold">1. What you do</legend>
        <p className="mt-1 text-sm text-muted-foreground">
          Pick the one that fits you best. Both get the same tools; only the badge next to your name
          differs.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {kindChoices.map((choice) => (
            <label
              key={choice.kind}
              className={`flex cursor-pointer gap-3 rounded-md border p-4 transition-colors ${kind === choice.kind ? "border-primary bg-primary/10" : "hover:border-primary/50"}`}
            >
              <input
                type="radio"
                name="kind"
                value={choice.kind}
                checked={kind === choice.kind}
                onChange={() => setKind(choice.kind)}
                className="mt-1 accent-[var(--primary)]"
              />
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 font-semibold">
                  <choice.icon className="size-4 text-primary" />
                  {applicationKindLabels[choice.kind]}
                </span>
                <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                  {choice.description}
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="mt-8 border-t pt-8">
        <legend className="font-display text-xl font-semibold">2. Your channels</legend>
        <p className="mt-1 text-sm text-muted-foreground">
          Paste the full address of each channel where you stream or post videos: Twitch, YouTube,
          TikTok, Kick or anywhere else. One link per box, starting with https://. Add up to{" "}
          {applicationRules.maxLinks}.
        </p>
        <div className="mt-4 grid gap-3">
          {links.map((link, index) => (
            <div key={index} className="flex items-end gap-2">
              <label className="form-label min-w-0 flex-1">
                {link.trim() ? platformLabels[detectPlatform(link)] : `Channel ${index + 1}`}
                <input
                  type="url"
                  inputMode="url"
                  className="form-field"
                  value={link}
                  maxLength={applicationRules.linkMax}
                  onChange={(event) =>
                    setLinks((current) =>
                      current.map((item, itemIndex) =>
                        itemIndex === index ? event.target.value : item,
                      ),
                    )
                  }
                  placeholder={
                    kind === "creator"
                      ? "https://www.tiktok.com/@yourname"
                      : "https://www.twitch.tv/yourname"
                  }
                  required={index === 0}
                />
                {index === 0 && (
                  <Hint>
                    {kind === "creator"
                      ? "Your main channel, where you post most. Example: https://www.tiktok.com/@yourname"
                      : "Your main channel, the one you stream on most. Example: https://www.twitch.tv/yourname"}
                  </Hint>
                )}
              </label>
              {links.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className={index === 0 ? "mb-6 shrink-0" : "mb-0.5 shrink-0"}
                  aria-label={`Remove channel ${index + 1}`}
                  onClick={() =>
                    setLinks((current) => current.filter((_, itemIndex) => itemIndex !== index))
                  }
                >
                  <Trash2 />
                </Button>
              )}
            </div>
          ))}
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-3"
          disabled={links.length >= applicationRules.maxLinks}
          onClick={() => setLinks((current) => [...current, ""])}
        >
          <Plus />
          Add another channel
        </Button>
      </fieldset>

      <fieldset className="mt-8 border-t pt-8">
        <legend className="sr-only">3. About you</legend>
        <label className="form-label block">
          <span className="font-display text-xl font-semibold normal-case tracking-normal text-foreground">
            3. About you
          </span>
          <Hint>
            {kind === "creator"
              ? "A few words about you and what you make: which games, what kind of clips or videos, how often you post and what viewers can expect."
              : "A few words about you and your streams: which games you play, how often you go live and what viewers can expect."}{" "}
            Anything else you'd like us to know is welcome too. At least {applicationRules.aboutMin}{" "}
            characters.
          </Hint>
          <textarea
            className="form-field min-h-40"
            value={about}
            maxLength={applicationRules.aboutMax}
            onChange={(event) => setAbout(event.target.value)}
            placeholder={
              kind === "creator"
                ? "Hi! I make short Final Fantasy lore clips and boss guides for TikTok and YouTube Shorts, two or three a week…"
                : "Hi! I stream Final Fantasy XIV and Zelda three evenings a week, mostly cosy exploration and lore chats…"
            }
            required
          />
          <span
            className={`mt-1 block text-right text-xs ${aboutLength && aboutLength < applicationRules.aboutMin ? "text-destructive" : "text-muted-foreground"}`}
          >
            {aboutLength}/{applicationRules.aboutMax}
            {aboutLength < applicationRules.aboutMin
              ? ` · ${applicationRules.aboutMin - aboutLength} more to go`
              : ""}
          </span>
        </label>
      </fieldset>

      <div className="mt-8 border-t pt-6">
        <p className="text-xs leading-5 text-muted-foreground">
          We'll review your application and grant the rank you chose if it's a fit. Only the
          Tavern's administrator sees what you send here. See the{" "}
          <Link to="/privacy" className="text-primary hover:underline">
            privacy policy
          </Link>
          .
        </p>
        <Button className="mt-4 w-full sm:w-auto" disabled={busy}>
          <Send />
          {busy ? "Sending…" : "Send application"}
        </Button>
      </div>
    </form>
  );
}

const kindChoices = [
  {
    kind: "streamer",
    icon: Radio,
    description: "You stream live on Twitch, YouTube, Kick or elsewhere.",
  },
  {
    kind: "creator",
    icon: Clapperboard,
    description: "You make clips, videos, Shorts or TikToks, with or without streaming.",
  },
] as const satisfies readonly { kind: ApplicationKind; icon: typeof Radio; description: string }[];
