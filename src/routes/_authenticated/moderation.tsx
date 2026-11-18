import { useState } from "react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, EyeOff, Gavel, Shield, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { editModeratedContent, issueUserSanction, moderateContent, moderationQuery, resolveContentReport } from "@/lib/community.functions";
import { seo } from "@/lib/seo";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { authorName } from "@/lib/community-types";
import { errorMessage, formatDate } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/moderation")({
  head: () => seo("Moderation Center", "Review reports, moderate content and uphold the Streemo community code."),
  component: ModerationPage,
});

function ModerationPage() {
  const { role } = useAuth();
  const allowed = role === "moderator" || role === "admin";
  const { data, isLoading } = useQuery({ ...moderationQuery(), enabled: allowed });
  const [userId, setUserId] = useState("");
  const [kind, setKind] = useState<"warning" | "temporary_ban">("warning");
  const [days, setDays] = useState(1);
  const [reason, setReason] = useState("");
  const queryClient = useQueryClient();
  const router = useRouter();
  if (!allowed) return <div className="section-shell py-20"><div className="panel mx-auto max-w-lg p-8 text-center"><Shield className="mx-auto size-8 text-primary" /><h1 className="display-title mt-5 text-3xl">Moderator access required</h1><p className="mt-4 text-sm text-muted-foreground">This chamber is reserved for the keepers of the community code.</p><Button asChild className="mt-6"><Link to="/profile">Back to my profile</Link></Button></div></div>;
  if (isLoading || !data) return <div className="section-shell py-20 text-center text-muted-foreground">Opening the moderation ledger…</div>;
  async function action(work: () => Promise<unknown>, message: string) {
    try { await work(); toast.success(message); await queryClient.invalidateQueries({ queryKey: ["moderation"] }); await router.invalidate(); } catch (error) { toast.error(errorMessage(error)); }
  }
  return <div className="section-shell py-12 sm:py-16"><p className="eyebrow">Keepers of the code</p><h1 className="display-title mt-4 text-4xl">Moderation center</h1><p className="mt-3 text-sm text-muted-foreground">Review reports fairly, restore good faith and keep every adventurer safe.</p>
    <div className="mt-10 grid gap-8 xl:grid-cols-[1fr_22rem]"><section><div className="panel p-6"><h2 className="font-display text-xl font-semibold">Reports <span className="ml-2 text-sm text-muted-foreground">{data.reports.filter((report) => report.status === "open").length} open</span></h2><div className="mt-4">{data.reports.length ? data.reports.map((report) => <article key={report.id} className="border-b py-5 last:border-0"><div className="flex flex-wrap items-center gap-2 text-xs"><span className={`rounded-full px-2 py-1 font-bold uppercase ${report.status === "open" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}>{report.status}</span><span className="text-muted-foreground">{report.target_type} · {formatDate(report.created_at)}</span></div><h3 className="mt-3 font-semibold">{report.reason}</h3><p className="mt-2 text-sm leading-6 text-muted-foreground">{report.details || "No additional details supplied."}</p><p className="mt-2 text-xs text-muted-foreground">Reported by {authorName(report.reporter)}</p>{report.status === "open" && <div className="mt-4 flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => void action(() => resolveContentReport({ data: { id: report.id, status: "resolved" } }), "Report resolved")}><Check />Resolve</Button><Button size="sm" variant="ghost" onClick={() => void action(() => resolveContentReport({ data: { id: report.id, status: "dismissed" } }), "Report dismissed")}><X />Dismiss</Button><Button size="sm" variant="secondary" onClick={() => { const content = window.prompt("Enter the corrected text. This replaces the current post body, thread body or comment."); if (content?.trim()) void action(() => editModeratedContent({ data: { targetType: report.target_type, targetId: report.target_id, content } }), "Content edited"); }}>Edit text</Button><Button size="sm" variant="secondary" onClick={() => void action(() => moderateContent({ data: { targetType: report.target_type, targetId: report.target_id, action: "hide" } }), "Content hidden")}><EyeOff />Hide content</Button><Button size="sm" variant="destructive" onClick={() => { if (window.confirm("Permanently delete this content?")) void action(() => moderateContent({ data: { targetType: report.target_type, targetId: report.target_id, action: "delete" } }), "Content deleted"); }}><Trash2 />Delete</Button></div>}</article>) : <p className="py-10 text-center text-sm text-muted-foreground">The report queue is clear. Enjoy the quiet.</p>}</div></div></section>
      <aside className="panel h-fit p-6"><Gavel className="size-5 text-primary" /><h2 className="mt-3 font-display text-xl font-semibold">Warn or suspend</h2><p className="mt-2 text-xs leading-5 text-muted-foreground">Warnings are recorded. Suspensions prevent posting, commenting and replying until they expire.</p><form className="mt-5" onSubmit={(event) => { event.preventDefault(); void action(() => issueUserSanction({ data: { userId, kind, reason, days: kind === "temporary_ban" ? days : undefined } }), "Sanction recorded").then(() => setReason("")); }}><label className="form-label">Member<select className="form-field" value={userId} onChange={(event) => setUserId(event.target.value)} required><option value="">Choose a member</option>{data.profiles.map((profile) => <option key={profile.id} value={profile.id}>{profile.display_name} (@{profile.username})</option>)}</select></label><label className="form-label mt-4 block">Action<select className="form-field" value={kind} onChange={(event) => setKind(event.target.value as typeof kind)}><option value="warning">Warning</option><option value="temporary_ban">Temporary suspension</option></select></label>{kind === "temporary_ban" && <label className="form-label mt-4 block">Days (1–30)<input type="number" min={1} max={30} className="form-field" value={days} onChange={(event) => setDays(Number(event.target.value))} /></label>}<label className="form-label mt-4 block">Reason<textarea className="form-field min-h-24" minLength={3} maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} required /></label><Button className="mt-5 w-full">Record action</Button></form><div className="mt-6 border-t pt-5"><h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Recent actions</h3>{data.sanctions.slice(0, 5).map((item) => <div key={item.id} className="mt-3 text-xs"><span className="font-bold text-primary">{item.kind === "warning" ? "Warning" : `Suspended until ${formatDate(item.expires_at!)}`}</span><p className="mt-1 text-muted-foreground">{item.reason}</p></div>)}</div></aside>
    </div></div>;
}
