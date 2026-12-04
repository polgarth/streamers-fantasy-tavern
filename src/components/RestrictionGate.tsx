import { useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { Ban, MicOff } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { onBanNoticeChange, readBanNotice, type BanNotice } from "@/lib/ban-notice";
import { formatDate } from "@/lib/format";

// Pages a signed-out banned visitor can still open: signing in (to find out
// whether the ban has ended) and the privacy policy.
const openPaths = ["/auth", "/reset-password", "/privacy"];

/**
 * A banned member sees only the "banned" page. A muted member sees the site
 * with a bar saying they can read but not post.
 */
export function RestrictionGate({ children }: { children: ReactNode }) {
  const { user, restriction, loading, signOut } = useAuth();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const notice = useBanNotice();
  const navigate = useNavigate();

  const open = openPaths.some((path) => pathname === path || pathname.startsWith(`${path}/`));
  if (restriction?.kind === "ban" && !open) {
    return <BanScreen until={restriction.expiresAt} reason={restriction.reason} exact action={<Button variant="outline" onClick={() => void signOut()}>Sign out</Button>} />;
  }
  if (!loading && !user && notice && !open) {
    return <BanScreen until={notice.until} reason={notice.reason} exact={notice.exact} action={<Button variant="outline" onClick={() => void navigate({ to: "/auth" })}>Sign in again</Button>} />;
  }
  return <>
    {restriction?.kind === "mute" && <div role="status" className="border-b border-primary/30 bg-primary/10 px-4 py-2.5 text-center text-sm">
      <MicOff className="mr-2 inline size-4 align-[-3px] text-primary" />
      <strong>You are muted {restriction.expiresAt ? `until ${formatDate(restriction.expiresAt)}` : "for good"}.</strong> You can read threads and posts, but you can't post, comment, reply or vote.
      {restriction.reason && <span className="text-muted-foreground"> Reason: {restriction.reason}</span>}
    </div>}
    {children}
  </>;
}

function useBanNotice() {
  const [notice, setNotice] = useState<BanNotice | null>(null);
  useEffect(() => {
    setNotice(readBanNotice());
    return onBanNoticeChange(() => setNotice(readBanNotice()));
  }, []);
  return notice;
}

function BanScreen({ until, reason, exact, action }: { until: string | null; reason: string | null; exact: boolean; action: ReactNode }) {
  return <main className="grid min-h-screen place-items-center px-6 py-16">
    <div className="panel w-full max-w-lg p-8 text-center sm:p-10">
      <Ban className="mx-auto size-10 text-destructive" />
      <h1 className="display-title mt-6 text-3xl sm:text-4xl">You are banned from the community</h1>
      {exact && <p className="mt-4 text-sm text-muted-foreground">{until ? `The ban ends on ${formatDate(until)}.` : "This ban is permanent."}</p>}
      {reason && <p className="mt-4 rounded-md border bg-muted/30 p-4 text-sm leading-6"><span className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">Reason</span>{reason}</p>}
      <div className="mt-8 flex flex-wrap justify-center gap-3">{action}</div>
      <p className="mt-8 text-xs text-muted-foreground">Read how we handle your data in our <Link to="/privacy" className="underline underline-offset-4 hover:text-primary">privacy policy</Link>.</p>
    </div>
  </main>;
}
