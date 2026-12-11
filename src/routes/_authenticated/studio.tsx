import { useState } from "react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, EyeOff, FileText, PenLine, Pencil, Radio, X } from "lucide-react";
import { toast } from "sonner";
import { createBlogPost, updateBlogPost } from "@/lib/content.functions";
import { studioQuery } from "@/lib/account.functions";
import { privateSeo } from "@/lib/seo";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { SeoChecklist } from "@/components/community/SeoChecklist";
import { errorMessage, formatDate, formatDateTime, toDateTimeLocal } from "@/lib/format";
import type { Post } from "@/lib/community-types";
import { RichTextEditor } from "@/components/community/RichTextEditor";
import { stripRichText } from "@/lib/rich-text";

export const Route = createFileRoute("/_authenticated/studio")({
  head: () =>
    privateSeo(
      "Creator Studio",
      "Publish fantasy stories and manage your streamer presence on The Crystal Tavern.",
    ),
  component: StudioPage,
});

function StudioPage() {
  const { role } = useAuth();
  const allowed = role === "streamer" || role === "creator" || role === "admin";
  const { data, isLoading } = useQuery({ ...studioQuery(), enabled: allowed });
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editingHidden, setEditingHidden] = useState(false);
  const [title, setTitle] = useState("");
  const [excerpt, setExcerpt] = useState("");
  const [content, setContent] = useState("");
  const [coverImageUrl, setCoverImageUrl] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [publishAt, setPublishAt] = useState("");
  const [busy, setBusy] = useState(false);
  const queryClient = useQueryClient();
  const router = useRouter();

  if (!allowed)
    return (
      <AccessPanel
        title="Creator studio is for streamers"
        text="An administrator can upgrade your account to streamer. You'll then be able to publish stories and appear in the live directory."
      />
    );
  if (isLoading || !data)
    return (
      <div className="section-shell py-20 text-center text-muted-foreground">
        Opening your studio…
      </div>
    );
  const studioData = data;
  const now = Date.now();
  const isScheduled = (post: Post) =>
    post.status === "published" &&
    !!post.published_at &&
    new Date(post.published_at).getTime() > now;
  const scheduled = data.posts
    .filter(isScheduled)
    .sort((a, b) => new Date(a.published_at!).getTime() - new Date(b.published_at!).getTime());
  const otherPosts = data.posts.filter((post) => !isScheduled(post));
  const publishLater = !!publishAt && new Date(publishAt).getTime() > now;

  function resetForm() {
    setEditingPostId(null);
    setEditingHidden(false);
    setTitle("");
    setExcerpt("");
    setContent("");
    setCoverImageUrl("");
    setCategoryId("");
    setPublishAt("");
  }

  function editPost(post: Post) {
    setEditingPostId(post.id);
    setEditingHidden(post.status === "hidden");
    setTitle(post.title);
    setExcerpt(post.excerpt);
    setContent(post.content);
    setCoverImageUrl(post.cover_image_url ?? "");
    setCategoryId(post.category_id ?? "");
    setPublishAt(post.published_at ? toDateTimeLocal(post.published_at) : "");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function submit(status: "draft" | "published") {
    setBusy(true);
    try {
      const selectedCategory = categoryId || studioData.categories[0]?.id;
      if (!selectedCategory)
        throw new Error("Ask an administrator to create a blog category first");
      const input = {
        title,
        excerpt,
        content,
        categoryId: selectedCategory,
        coverImageUrl,
        status,
        publishAt: publishAt ? new Date(publishAt).toISOString() : null,
      };
      const post = editingPostId
        ? await updateBlogPost({ data: { ...input, id: editingPostId } })
        : await createBlogPost({ data: input });
      const hidden = post.status === "hidden";
      const later =
        status === "published" &&
        !!post.published_at &&
        new Date(post.published_at).getTime() > Date.now();
      if (hidden) toast.warning("Changes saved, but the story stays hidden by a moderator");
      else if (later) toast.success(`Scheduled for ${formatDateTime(post.published_at!)}`);
      else toast.success(status === "published" ? "Story published" : "Draft saved");
      resetForm();
      await queryClient.invalidateQueries({ queryKey: ["studio"] });
      await router.invalidate();
      if (status === "published" && !hidden && !later)
        await router.navigate({ to: "/blog/$slug", params: { slug: post.slug } });
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="section-shell py-12 sm:py-16">
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow">Creator studio</p>
          <h1 className="display-title mt-4 text-4xl">
            {editingPostId ? "Edit your story" : "Tell your next story"}
          </h1>
          <p className="mt-3 text-sm text-muted-foreground">
            Publish a field note, guide or memory from your latest adventure.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {editingPostId && (
            <Button type="button" variant="ghost" onClick={resetForm}>
              <X />
              Cancel editing
            </Button>
          )}
          <Button asChild variant="outline">
            <Link to="/profile">
              <Radio />
              Manage live status
            </Link>
          </Button>
        </div>
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-[1fr_22rem]">
        <form className="panel p-6 sm:p-8" onSubmit={(event) => event.preventDefault()}>
          {editingHidden && <HiddenNotice className="mb-6" />}
          <label className="form-label">
            Category
            <select
              className="form-field"
              value={categoryId || data.categories[0]?.id || ""}
              onChange={(event) => setCategoryId(event.target.value)}
              required
            >
              {!data.categories.length && <option value="">No blog categories available</option>}
              {data.categories.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <label className="form-label mt-5 block">
            Story title
            <input
              className="form-field"
              minLength={5}
              maxLength={120}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              required
            />
          </label>
          <label className="form-label mt-5 block">
            Short introduction
            <textarea
              className="form-field min-h-20"
              minLength={10}
              maxLength={240}
              value={excerpt}
              onChange={(event) => setExcerpt(event.target.value)}
              required
            />
          </label>
          <label className="form-label mt-5 block">
            Cover image URL (optional)
            <input
              type="url"
              className="form-field"
              value={coverImageUrl}
              onChange={(event) => setCoverImageUrl(event.target.value)}
              placeholder="https://…"
            />
          </label>
          <div className="form-label mt-5 block">
            Your story
            <RichTextEditor
              label="Your story"
              minLength={30}
              maxLength={30000}
              value={content}
              onChange={setContent}
              placeholder="Begin at the moment everything changed…"
              required
            />
          </div>
          <label className="form-label mt-5 block">
            Publish date &amp; time (optional)
            <input
              type="datetime-local"
              className="form-field sm:max-w-xs"
              value={publishAt}
              onChange={(event) => setPublishAt(event.target.value)}
            />
            <span className="mt-1 block text-xs normal-case tracking-normal text-muted-foreground">
              {publishLater
                ? "The story goes live automatically at this time (your local time)."
                : "Leave empty to publish right away, or pick a future time to schedule it."}
            </span>
          </label>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button
              type="button"
              variant="outline"
              disabled={busy || !title || !data.categories.length}
              onClick={() => void submit("draft")}
            >
              {busy ? "Saving…" : "Save draft"}
            </Button>
            <Button
              type="button"
              disabled={busy || !title || !data.categories.length}
              onClick={() => void submit("published")}
            >
              {publishLater ? <CalendarClock /> : <PenLine />}
              {busy
                ? "Saving…"
                : publishLater
                  ? "Schedule story"
                  : editingPostId
                    ? "Save & publish"
                    : "Publish story"}
            </Button>
            {publishAt && (
              <Button type="button" variant="ghost" onClick={() => setPublishAt("")}>
                Clear date
              </Button>
            )}
          </div>
        </form>

        <aside className="grid h-fit gap-6">
          <SeoChecklist
            title={title}
            excerpt={excerpt}
            content={stripRichText(content)}
            coverImageUrl={coverImageUrl}
            categorySlug={
              data.categories.find((item) => item.id === (categoryId || data.categories[0]?.id))
                ?.slug
            }
          />
          {scheduled.length > 0 && (
            <div className="panel p-6">
              <div className="flex items-center gap-2">
                <CalendarClock className="size-4 text-crystal" />
                <h2 className="font-display text-lg font-semibold">Publishing schedule</h2>
              </div>
              <ol className="mt-4">
                {scheduled.map((post) => (
                  <li key={post.id} className="border-b py-4 last:border-0">
                    <span className="text-[0.65rem] font-bold uppercase tracking-wider text-crystal">
                      {formatDateTime(post.published_at!)}
                    </span>
                    <p className="mt-1 text-sm font-semibold">{post.title}</p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="mt-3"
                      onClick={() => editPost(post)}
                    >
                      <Pencil />
                      Edit
                    </Button>
                  </li>
                ))}
              </ol>
            </div>
          )}
          <div className="panel p-6">
            <div className="flex items-center gap-2">
              <FileText className="size-4 text-primary" />
              <h2 className="font-display text-lg font-semibold">Your stories</h2>
            </div>
            <div className="mt-4">
              {otherPosts.length ? (
                otherPosts.map((post) => (
                  <div key={post.id} className="border-b py-4 last:border-0">
                    <span
                      className={`text-[0.65rem] font-bold uppercase tracking-wider ${post.status === "published" ? "text-success" : post.status === "hidden" ? "text-destructive" : "text-primary"}`}
                    >
                      {post.status === "hidden" ? "hidden by moderator" : post.status}
                    </span>
                    <p className="mt-1 text-sm font-semibold">{post.title}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {formatDate(post.published_at ?? post.created_at)}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => editPost(post)}
                      >
                        <Pencil />
                        Edit
                      </Button>
                      {post.status === "published" && (
                        <Link
                          to="/blog/$slug"
                          params={{ slug: post.slug }}
                          className="text-xs font-bold text-primary"
                        >
                          Read story
                        </Link>
                      )}
                    </div>
                  </div>
                ))
              ) : (
                <p className="py-4 text-sm text-muted-foreground">
                  {scheduled.length
                    ? "Your other stories and drafts will appear here."
                    : "Your published stories and drafts will appear here."}
                </p>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

function HiddenNotice({ className = "" }: { className?: string }) {
  return (
    <div
      role="status"
      className={`flex gap-3 rounded-md border border-destructive/40 bg-destructive/10 p-4 text-sm ${className}`}
    >
      <EyeOff className="mt-0.5 size-4 shrink-0 text-destructive" />
      <p>
        <span className="font-semibold">A moderator has hidden this story.</span> You can still edit
        it, but readers won't see it until a moderator restores it.
      </p>
    </div>
  );
}

function AccessPanel({ title, text }: { title: string; text: string }) {
  return (
    <div className="section-shell py-20">
      <div className="panel mx-auto max-w-lg p-8 text-center">
        <Radio className="mx-auto size-8 text-primary" />
        <h1 className="display-title mt-5 text-3xl">{title}</h1>
        <p className="mt-4 text-sm leading-6 text-muted-foreground">{text}</p>
        <Button asChild className="mt-6">
          <Link to="/profile">Back to my profile</Link>
        </Button>
      </div>
    </div>
  );
}
