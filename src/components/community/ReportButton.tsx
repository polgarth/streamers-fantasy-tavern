import { useState } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import { Flag } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth-provider";
import { reportContent } from "@/lib/moderation.functions";
import { errorMessage } from "@/lib/format";
import { Button } from "@/components/ui/button";

export function ReportButton({
  targetType,
  targetId,
}: {
  targetType: "post" | "comment" | "thread" | "reply";
  targetId: string;
}) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("Spam or advertising");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  if (!user)
    return (
      <Link
        to="/auth"
        className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-primary"
      >
        <Flag className="size-3.5" />
        Report
      </Link>
    );
  async function submit() {
    setBusy(true);
    try {
      await reportContent({ data: { targetType, targetId, reason, details } });
      toast.success("Report sent to the moderation team");
      setOpen(false);
      setDetails("");
      await router.invalidate();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mt-3">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-primary"
      >
        <Flag className="size-3.5" />
        Report
      </button>
      {open && (
        <div className="mt-3 max-w-md rounded-lg border bg-background/60 p-4">
          <label className="form-label" htmlFor={`reason-${targetId}`}>
            Reason
          </label>
          <select
            id={`reason-${targetId}`}
            className="form-field"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          >
            <option>Spam or advertising</option>
            <option>Harassment or hate</option>
            <option>Unmarked spoilers</option>
            <option>Other rule violation</option>
          </select>
          <label className="form-label mt-3 block" htmlFor={`details-${targetId}`}>
            Details (optional)
          </label>
          <textarea
            id={`details-${targetId}`}
            className="form-field min-h-20"
            maxLength={1000}
            value={details}
            onChange={(event) => setDetails(event.target.value)}
          />
          <Button size="sm" className="mt-3" disabled={busy} onClick={() => void submit()}>
            {busy ? "Sending…" : "Send report"}
          </Button>
        </div>
      )}
    </div>
  );
}
