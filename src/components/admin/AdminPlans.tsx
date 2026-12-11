import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Crown, Gift, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { MemberPicker } from "@/components/community/Frames";
import {
  adminEndPlan,
  adminGrantPlan,
  adminPlansQuery,
  planDurationLabels,
  planDurations,
  type PlanDuration,
} from "@/lib/admin-plans.functions";
import { adminQuery } from "@/lib/moderation.functions";
import { featuresForTerm, premiumFeatures, termLabels, type PremiumTerm } from "@/lib/premium";
import { errorMessage, formatDate } from "@/lib/format";
import { MemberName } from "@/components/community/MemberName";

const terms: PremiumTerm[] = [1, 3, 12];

/** Admin panel: give a member a whole plan tier, for a time or for good. */
export function AdminPlans() {
  const queryClient = useQueryClient();
  const { data: realm } = useQuery(adminQuery());
  const { data: plans } = useQuery(adminPlansQuery());
  const [username, setUsername] = useState("");
  const [term, setTerm] = useState<PremiumTerm>(12);
  const [duration, setDuration] = useState<PlanDuration>("forever");
  const [busy, setBusy] = useState(false);
  const members = (realm?.profiles ?? []).map((profile) => ({
    username: profile.username,
    display_name: profile.display_name,
    streams: false,
  }));

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin-plans"] }),
      queryClient.invalidateQueries({ queryKey: ["admin-creators"] }),
    ]);
  }

  async function give(event: FormEvent) {
    event.preventDefault();
    const member = realm?.profiles.find((profile) => profile.username === username);
    if (!member) return;
    setBusy(true);
    try {
      await adminGrantPlan({ data: { userId: member.id, term, duration } });
      toast.success(`${termLabels[term]} plan given to ${member.display_name}`);
      setUsername("");
      await refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function end(periodId: string, name: string) {
    if (!window.confirm(`End the plan you gave ${name}? Their premium features stop now.`)) return;
    try {
      await adminEndPlan({ data: { periodId } });
      toast.success("Plan ended");
      await refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <section id="plans" className="panel mt-8 scroll-mt-24 p-6">
      <h2 className="flex items-center gap-2 font-display text-xl font-semibold">
        <Crown className="size-5 text-primary" />
        Plans
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Give a member a plan tier without payment, for a time or for good. They get every feature of
        that tier, including features added later.
      </p>
      <form className="mt-4 flex flex-wrap items-center gap-2" onSubmit={give}>
        <MemberPicker
          members={members}
          value={username}
          onChange={setUsername}
          placeholder="Choose a member"
          label="Member to give a plan to"
        />
        <select
          className="form-field mt-0 h-9 w-auto py-0"
          value={term}
          onChange={(event) => setTerm(Number(event.target.value) as PremiumTerm)}
          aria-label="Plan tier"
        >
          {terms.map((item) => (
            <option key={item} value={item}>
              {termLabels[item]} tier
            </option>
          ))}
        </select>
        <select
          className="form-field mt-0 h-9 w-auto py-0"
          value={duration}
          onChange={(event) => setDuration(event.target.value as PlanDuration)}
          aria-label="How long"
        >
          {planDurations.map((item) => (
            <option key={item} value={item}>
              {planDurationLabels[item]}
            </option>
          ))}
        </select>
        <Button type="submit" size="sm" disabled={busy || !username}>
          <Gift />
          Give plan
        </Button>
      </form>
      <p className="mt-2 text-xs leading-5 text-muted-foreground">
        {termLabels[term]} includes:{" "}
        {featuresForTerm(term)
          .map((feature) => premiumFeatures[feature].label)
          .join(", ")}
        .
      </p>

      <h3 className="mt-6 text-xs font-bold uppercase tracking-wider text-foreground">
        Active plans
      </h3>
      {!plans?.length ? (
        <p className="mt-2 text-sm text-muted-foreground">No active plans.</p>
      ) : (
        <ul className="mt-2 grid grid-cols-1 gap-2">
          {plans.map((plan) => (
            <li
              key={plan.id}
              className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-md border px-3 py-2 text-sm"
            >
              <MemberName username={plan.username} className="min-w-0 truncate font-semibold">
                {plan.displayName}
              </MemberName>
              <span className="text-xs text-muted-foreground">@{plan.username}</span>
              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-bold text-primary">
                {termLabels[plan.term]}
              </span>
              <span className="text-xs text-muted-foreground">
                {plan.source === "payment" ? "Paid" : "Given"} ·{" "}
                {plan.endsAt ? `until ${formatDate(plan.endsAt)}` : "for good"}
              </span>
              {plan.source === "manual" && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="ml-auto"
                  onClick={() => void end(plan.id, plan.displayName)}
                >
                  <X />
                  End
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
