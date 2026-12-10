import { useState } from "react";
import { Ban, MicOff, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Sanction } from "@/lib/community-types";
import { sanctionDays, sanctionHelp, sanctionLabel, sanctionNames } from "@/lib/sanctions";

/** Length select: 1–30 days, plus "For good" for administrators. Value null = for good. */
export function DurationSelect({
  value,
  onChange,
  allowForever,
  id,
}: {
  value: number | null;
  onChange: (days: number | null) => void;
  allowForever: boolean;
  id?: string;
}) {
  return (
    <select
      id={id}
      className="form-field"
      value={value ?? "forever"}
      onChange={(event) =>
        onChange(event.target.value === "forever" ? null : Number(event.target.value))
      }
    >
      {sanctionDays.map((days) => (
        <option key={days} value={days}>
          {days === 1 ? "1 day" : `${days} days`}
        </option>
      ))}
      {allowForever && <option value="forever">For good</option>}
    </select>
  );
}

/**
 * The restrictions column of a member row: active mutes and bans (with a Lift
 * button for administrators) and Mute / Ban buttons that open a short form.
 */
export function MemberSanctions({
  memberName,
  active,
  canLift,
  allowForever,
  disabled,
  onIssue,
  onLift,
}: {
  memberName: string;
  active: Sanction[];
  canLift: boolean;
  allowForever: boolean;
  disabled: boolean;
  onIssue: (kind: "mute" | "ban", days: number | null, reason: string) => Promise<boolean>;
  onLift: (sanction: Sanction) => void;
}) {
  const [open, setOpen] = useState<"mute" | "ban" | null>(null);
  const [days, setDays] = useState<number | null>(7);
  const [reason, setReason] = useState("");

  return (
    <div className="min-w-[14rem]">
      <div className="flex flex-wrap items-center gap-1.5">
        {active.map((sanction) => (
          <span
            key={sanction.id}
            title={sanction.reason}
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.65rem] font-semibold ${sanction.kind === "ban" ? "bg-destructive/15 text-destructive" : "bg-primary/15 text-primary"}`}
          >
            {sanction.kind === "ban" ? <Ban className="size-3" /> : <MicOff className="size-3" />}
            {sanctionLabel(sanction)}
            {canLift && (
              <button
                type="button"
                aria-label={`Lift: ${sanctionLabel(sanction)}`}
                disabled={disabled}
                className="-mr-1 rounded-full p-0.5 hover:bg-background/60 disabled:opacity-50"
                onClick={() => onLift(sanction)}
              >
                <X className="size-3" />
              </button>
            )}
          </span>
        ))}
        {!open && (
          <>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={disabled}
              onClick={() => {
                setOpen("mute");
                setDays(7);
              }}
            >
              <MicOff />
              Mute
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={disabled}
              className="text-destructive hover:text-destructive"
              onClick={() => {
                setOpen("ban");
                setDays(7);
              }}
            >
              <Ban />
              Ban
            </Button>
          </>
        )}
      </div>
      {open && (
        <form
          className="mt-3 space-y-2 rounded-lg border bg-muted/30 p-3"
          onSubmit={(event) => {
            event.preventDefault();
            void onIssue(open, days, reason).then((done) => {
              if (done) {
                setOpen(null);
                setReason("");
              }
            });
          }}
        >
          <p className="text-xs font-semibold">
            {sanctionNames[open]} {memberName}
          </p>
          <p className="text-[0.7rem] leading-4 text-muted-foreground">{sanctionHelp[open]}</p>
          <DurationSelect value={days} onChange={setDays} allowForever={allowForever} />
          <textarea
            aria-label="Reason"
            placeholder="Reason (the member sees it)"
            className="form-field min-h-16"
            minLength={3}
            maxLength={500}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            required
          />
          <div className="flex gap-2">
            <Button
              type="submit"
              size="sm"
              variant={open === "ban" ? "destructive" : "default"}
              disabled={disabled}
            >
              {sanctionNames[open]}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(null)}>
              Cancel
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
