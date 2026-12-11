import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BellRing, Loader2, Share2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SharedContentCard } from "@/components/community/SharedContent";
import { myPushStatusQuery } from "@/lib/push.functions";
import {
  deleteSharedContent,
  mySharedContentQuery,
  previewContent,
  shareContent,
} from "@/lib/shared-content.functions";
import {
  contentUrlInput,
  shareContentInput,
  sharedContentRules,
  type ContentPreview,
} from "@/lib/shared-content";
import { errorMessage } from "@/lib/format";
import { platformLabels } from "@/lib/streaming";

/** Streamer panel: share a new clip or video and notify followers. */
export function ShareContent() {
  const queryClient = useQueryClient();
  const { data: mine } = useQuery(mySharedContentQuery());
  const { data: push } = useQuery(myPushStatusQuery());
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [notify, setNotify] = useState(true);
  const [preview, setPreview] = useState<ContentPreview | null>(null);
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);

  // Look up the title and preview image shortly after a valid link is pasted.
  useEffect(() => {
    setPreview(null);
    if (!contentUrlInput.safeParse(url).success) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setChecking(true);
      try {
        const result = await previewContent({ data: { url: url.trim() } });
        if (cancelled) return;
        setPreview(result);
        if (result.title) setTitle((current) => current || result.title || "");
      } catch {
        // The preview is optional; sharing still works.
      } finally {
        if (!cancelled) setChecking(false);
      }
    }, 500);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [url]);

  const notificationsLeft = push
    ? Math.max(push.contentDailyLimit - push.contentSentLast24h, 0)
    : null;

  async function share() {
    const parsed = shareContentInput.safeParse({ url, title, note, notify });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Check the form");
      return;
    }
    setBusy(true);
    try {
      await shareContent({ data: parsed.data });
      toast.success(
        notify && notificationsLeft ? "Shared. Your followers are being notified." : "Shared",
      );
      setUrl("");
      setTitle("");
      setNote("");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["my-shared-content"] }),
        queryClient.invalidateQueries({ queryKey: ["latest-content"] }),
        queryClient.invalidateQueries({ queryKey: ["my-push"] }),
      ]);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    try {
      await deleteSharedContent({ data: { id } });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["my-shared-content"] }),
        queryClient.invalidateQueries({ queryKey: ["latest-content"] }),
      ]);
      toast.success("Removed");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <div className="grid gap-8">
      <form
        className="panel p-5 sm:p-6"
        onSubmit={(event) => {
          event.preventDefault();
          void share();
        }}
      >
        <p className="eyebrow flex items-center gap-2">
          <Share2 className="size-4" />
          Share new content
        </p>
        <h2 className="display-title mt-2 text-2xl">Posted a new clip or video?</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Paste the link to a new TikTok, YouTube video or Short, or a clip from anywhere else. It
          shows on your profile and the home page, and your followers who rang the bell get a
          notification.
        </p>

        <label className="form-label mt-5 block">
          Link to the video
          <input
            type="url"
            inputMode="url"
            className="form-field"
            value={url}
            maxLength={sharedContentRules.urlMax}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://www.tiktok.com/@yourname/video/…"
            required
          />
          <span className="mt-1 block text-xs font-normal normal-case tracking-normal text-muted-foreground">
            The full address of one video, starting with https://. Not your channel.
          </span>
        </label>

        {(checking || preview) && (
          <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
            {checking ? (
              <>
                <Loader2 className="size-3 animate-spin" />
                Looking up the video…
              </>
            ) : preview?.title || preview?.thumbnail ? (
              <>Found it on {platformLabels[preview.platform]}. Check the title below.</>
            ) : (
              <>
                {platformLabels[preview?.platform ?? "other"]} doesn't share details for this link.
                Add a title yourself.
              </>
            )}
          </p>
        )}
        {preview?.thumbnail && (
          <img
            src={preview.thumbnail}
            alt=""
            className="mt-3 aspect-video w-full max-w-xs rounded-md border object-cover"
          />
        )}

        <label className="form-label mt-5 block">
          Title
          <input
            className="form-field"
            value={title}
            maxLength={sharedContentRules.titleMax}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="What's the video about?"
          />
          <span className="mt-1 block text-xs font-normal normal-case tracking-normal text-muted-foreground">
            Filled in from TikTok or YouTube when they share it. You can change it.
          </span>
        </label>

        <label className="form-label mt-5 block">
          A few words (optional)
          <textarea
            className="form-field min-h-20"
            value={note}
            maxLength={sharedContentRules.noteMax}
            onChange={(event) => setNote(event.target.value)}
            placeholder="New lore theory about the Crystal of Light!"
          />
        </label>

        <label className="mt-5 flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            className="mt-1 accent-[var(--primary)]"
            checked={notify}
            onChange={(event) => setNotify(event.target.checked)}
            disabled={notificationsLeft === 0}
          />
          <span>
            <span className="flex items-center gap-1.5 font-semibold">
              <BellRing className="size-4 text-primary" />
              Notify my followers
            </span>
            <span className="block text-xs text-muted-foreground">
              {notificationsLeft === null
                ? "Followers who rang the bell get a notification."
                : notificationsLeft > 0
                  ? `${notificationsLeft} of ${push?.contentDailyLimit} new-content notifications left today (separate from live notifications). ${push?.reachableDevices ?? 0} devices would get it now.`
                  : "You've used today's new-content notifications. The link is still shared on your profile and the home page."}
            </span>
          </span>
        </label>

        <Button className="mt-6 w-full sm:w-auto" disabled={busy}>
          <Share2 />
          {busy ? "Sharing…" : "Share"}
        </Button>
        <p className="mt-2 text-xs text-muted-foreground">
          Up to {sharedContentRules.dailyLimit} links a day.
        </p>
      </form>

      <section>
        <h3 className="font-display text-xl font-semibold">What you've shared</h3>
        {!mine?.length ? (
          <p className="mt-3 text-sm text-muted-foreground">Nothing yet.</p>
        ) : (
          <ul className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {mine.map((item) => (
              <li key={item.id} className="relative min-w-0">
                <SharedContentCard item={{ ...item, author: null }} showAuthor={false} />
                <Button
                  type="button"
                  size="icon"
                  variant="secondary"
                  className="absolute right-2 top-2"
                  aria-label={`Remove "${item.title}"`}
                  onClick={() => void remove(item.id)}
                >
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
