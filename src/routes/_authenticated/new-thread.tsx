import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Send } from "lucide-react";
import { toast } from "sonner";
import { createForumThread, forumQuery } from "@/lib/content.functions";
import { privateSeo } from "@/lib/seo";
import { errorMessage } from "@/lib/format";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/new-thread")({
  loader: ({ context }) => context.queryClient.ensureQueryData(forumQuery()),
  head: () =>
    privateSeo(
      "Start a Discussion",
      "Start a new fantasy gaming discussion with the Crystal Tavern community.",
    ),
  component: NewThreadPage,
});

function NewThreadPage() {
  const { data } = useSuspenseQuery(forumQuery());
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [categoryId, setCategoryId] = useState(data.categories[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  async function submit() {
    setBusy(true);
    try {
      const thread = await createForumThread({ data: { title, body, categoryId } });
      toast.success("Your discussion is open");
      await navigate({ to: "/forum/$slug", params: { slug: thread.slug } });
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="section-shell max-w-3xl py-12 sm:py-16">
      <p className="eyebrow">Speak to the tavern</p>
      <h1 className="display-title mt-4 text-4xl">Start a discussion</h1>
      <p className="mt-4 text-sm leading-6 text-muted-foreground">
        Ask a question, share a discovery or gather a party. Mark spoilers clearly and give fellow
        adventurers room to join in.
      </p>
      <form
        className="panel mt-8 p-6 sm:p-8"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <label className="form-label">
          Category
          <select
            className="form-field"
            value={categoryId}
            onChange={(event) => setCategoryId(event.target.value)}
            required
          >
            {data.categories.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <label className="form-label mt-5 block">
          Title
          <input
            className="form-field"
            minLength={5}
            maxLength={140}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="What would you like to discuss?"
            required
          />
        </label>
        <label className="form-label mt-5 block">
          Your message
          <textarea
            className="form-field min-h-56"
            minLength={10}
            maxLength={15000}
            value={body}
            onChange={(event) => setBody(event.target.value)}
            placeholder="Set the scene, add the details and invite others to join…"
            required
          />
        </label>
        <Button className="mt-6" disabled={busy}>
          <Send />
          {busy ? "Opening discussion…" : "Open discussion"}
        </Button>
      </form>
    </div>
  );
}
