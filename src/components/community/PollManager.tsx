import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2, Vote } from "lucide-react";
import { toast } from "sonner";
import { ZodError } from "zod";
import { PollGrid } from "@/components/community/Polls";
import { Button } from "@/components/ui/button";
import { errorMessage, toDateTimeLocal } from "@/lib/format";
import { createPollInput, pollLimits } from "@/lib/polls";
import { createPoll, myPollsQuery } from "@/lib/polls.functions";

const emptyPoll = () => ({
  question: "",
  details: "",
  options: ["", ""],
  multiple: false,
  allowCustom: false,
  anonymous: false,
  starts: "",
  ends: toDateTimeLocal(new Date(Date.now() + 86_400_000).toISOString()),
});

/** Creating polls and looking after your own: Streamer panel, Moderation and Administration. */
export function PollManager({ staff = false }: { staff?: boolean }) {
  const queryClient = useQueryClient();
  const { data: polls, isError } = useQuery(myPollsQuery());
  const [form, setForm] = useState(emptyPoll);
  const [busy, setBusy] = useState(false);
  const change = (next: Partial<ReturnType<typeof emptyPoll>>) =>
    setForm((current) => ({ ...current, ...next }));
  const iso = (local: string) => {
    const date = new Date(local);
    return Number.isNaN(date.getTime()) ? "" : date.toISOString();
  };

  async function submit() {
    setBusy(true);
    try {
      const data = {
        question: form.question,
        details: form.details,
        options: form.options,
        multiple: form.multiple,
        allowCustom: form.allowCustom,
        anonymous: form.anonymous,
        startsAt: form.starts ? iso(form.starts) : null,
        endsAt: iso(form.ends),
      };
      // Checked here first, so mistakes get a readable message.
      createPollInput.parse(data);
      await createPoll({ data });
      setForm(emptyPoll());
      toast.success(form.starts ? "Your poll is planned" : "Your poll is open");
      await queryClient.invalidateQueries({ queryKey: ["polls"] });
    } catch (error) {
      toast.error(
        error instanceof ZodError
          ? (error.issues[0]?.message ?? "Check the form")
          : errorMessage(error),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-8">
      <section className="panel p-6 sm:p-8">
        <div className="flex items-center gap-2">
          <Vote className="size-4 text-primary" />
          <p className="eyebrow">{staff ? "Ask the whole Tavern" : "Ask your viewers"}</p>
        </div>
        <h2 className="display-title mt-3 text-2xl">New poll</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
          {staff
            ? "It's published as the Tavern team, on the home page and on the Polls page."
            : "It appears on your profile and on the Polls page, and a bar on the home page tells everyone about it."}{" "}
          Nobody sees the result before the poll ends, not even you.
        </p>
        <form
          className="mt-6 grid grid-cols-1 gap-5"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <label className="form-label">
            Question
            <input
              className="form-field"
              value={form.question}
              minLength={5}
              maxLength={pollLimits.question}
              required
              onChange={(event) => change({ question: event.target.value })}
              placeholder="Which game should I play next?"
            />
          </label>
          <label className="form-label">
            Details (optional)
            <textarea
              className="form-field min-h-20"
              value={form.details}
              maxLength={pollLimits.details}
              onChange={(event) => change({ details: event.target.value })}
            />
          </label>
          <fieldset className="grid min-w-0 grid-cols-1 gap-1">
            <legend className="form-label">Answers</legend>
            {form.options.map((option, index) => (
              <div key={index} className="flex items-end gap-2">
                <input
                  className="form-field min-w-0 flex-1"
                  aria-label={`Answer ${index + 1}`}
                  value={option}
                  maxLength={pollLimits.label}
                  required={index < 2}
                  placeholder={`Answer ${index + 1}`}
                  onChange={(event) =>
                    change({
                      options: form.options.map((item, i) =>
                        i === index ? event.target.value : item,
                      ),
                    })
                  }
                />
                {form.options.length > 2 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="mb-0.5 shrink-0"
                    aria-label={`Remove answer ${index + 1}`}
                    onClick={() => change({ options: form.options.filter((_, i) => i !== index) })}
                  >
                    <Trash2 />
                  </Button>
                )}
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-2 justify-self-start"
              disabled={form.options.length >= pollLimits.options}
              onClick={() => change({ options: [...form.options, ""] })}
            >
              <Plus />
              Add an answer
            </Button>
          </fieldset>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <label className="form-label min-w-0">
              Starts (empty: right away)
              <input
                type="datetime-local"
                className="form-field"
                value={form.starts}
                onChange={(event) => change({ starts: event.target.value })}
              />
            </label>
            <label className="form-label min-w-0">
              Ends
              <input
                type="datetime-local"
                className="form-field"
                value={form.ends}
                required
                onChange={(event) => change({ ends: event.target.value })}
              />
            </label>
          </div>
          <div className="grid grid-cols-1 gap-3">
            <Choice
              checked={form.multiple}
              onChange={(multiple) => change({ multiple })}
              title="Several answers"
            >
              Tick this if members can choose more than one answer.
            </Choice>
            <Choice
              checked={form.allowCustom}
              onChange={(allowCustom) => change({ allowCustom })}
              title="Members' own answers"
            >
              Tick this if you want members to be able to add their own answer. Others see it and
              can pick it too; you can remove it while the poll is open.
            </Choice>
            <Choice
              checked={form.anonymous}
              onChange={(anonymous) => change({ anonymous })}
              title="Anonymous poll"
            >
              Tick this so nobody, including you and the staff, sees who voted for what. Otherwise
              signed-in members see it when the poll ends.
            </Choice>
          </div>
          <Button className="justify-self-start" disabled={busy}>
            <Vote />
            {busy ? "Saving…" : form.starts ? "Plan the poll" : "Start the poll"}
          </Button>
        </form>
      </section>
      {isError && <p className="text-sm text-destructive">Your polls couldn't be loaded.</p>}
      {!!polls?.length && (
        <section aria-label="Your polls">
          <h2 className="font-editorial text-xl font-bold">Your polls</h2>
          <PollGrid polls={polls} manage />
        </section>
      )}
    </div>
  );
}

function Choice({
  checked,
  onChange,
  title,
  children,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-md border p-3 text-sm hover:border-primary/60">
      <input
        type="checkbox"
        className="mt-0.5 size-4 shrink-0 accent-primary"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="min-w-0">
        <span className="block font-semibold">{title}</span>
        <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">{children}</span>
      </span>
    </label>
  );
}
