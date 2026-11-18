import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronDown, Gem, LogOut, Menu, Radio, Shield, UserRound, X } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { Avatar } from "@/components/community/Avatar";
import { RoleBadge } from "@/components/community/RoleBadge";
import { Button } from "@/components/ui/button";

const nav = [
  { to: "/", label: "Home" },
  { to: "/blog", label: "Blog" },
  { to: "/forum", label: "Forum" },
] as const;

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const { user, profile, role, loading, signOut } = useAuth();
  return (
    <header className="sticky top-0 z-50 border-b bg-background/90 backdrop-blur-xl">
      <div className="section-shell flex h-[4.75rem] items-center justify-between gap-5">
        <Link to="/" className="group flex items-center gap-3" aria-label="Streemo home">
          <span className="grid size-9 rotate-45 place-items-center rounded-sm border border-primary/60 bg-primary/10 transition group-hover:bg-primary/20"><Gem className="size-4 -rotate-45 text-primary" /></span>
          <span className="font-display text-xl font-bold tracking-[0.16em] text-foreground">STREEMO</span>
        </Link>
        <nav className="hidden items-center gap-8 md:flex" aria-label="Main navigation">
          {nav.map((item) => <Link key={item.to} to={item.to} activeOptions={{ exact: item.to === "/" }} activeProps={{ className: "text-primary after:w-full" }} className="relative py-2 text-xs font-bold uppercase tracking-[0.16em] text-muted-foreground transition after:absolute after:inset-x-0 after:bottom-0 after:mx-auto after:h-px after:w-0 after:bg-primary after:transition-all hover:text-foreground">{item.label}</Link>)}
        </nav>
        <div className="hidden items-center gap-3 md:flex">
          {!loading && user && profile ? (
            <div className="relative">
              <button type="button" onClick={() => setAccountOpen((value) => !value)} className="flex items-center gap-2 rounded-full border bg-card/60 py-1 pl-1 pr-3 transition hover:border-primary/50" aria-expanded={accountOpen}>
                <Avatar author={profile} className="size-8" /><span className="max-w-28 truncate text-sm font-semibold">{profile.display_name}</span><ChevronDown className="size-3.5 text-muted-foreground" />
              </button>
              {accountOpen && <div className="panel absolute right-0 top-12 w-64 p-3">
                <div className="border-b px-2 pb-3"><p className="truncate text-sm font-semibold">{profile.display_name}</p><p className="truncate text-xs text-muted-foreground">@{profile.username}</p>{role && <RoleBadge role={role} className="mt-2" />}</div>
                <div className="grid gap-1 pt-2 text-sm">
                  <Link to="/profile" onClick={() => setAccountOpen(false)} className="flex items-center gap-2 rounded-md px-2 py-2 hover:bg-muted"><UserRound />My profile</Link>
                  {(role === "streamer" || role === "admin") && <Link to="/studio" onClick={() => setAccountOpen(false)} className="flex items-center gap-2 rounded-md px-2 py-2 hover:bg-muted"><Radio />Creator studio</Link>}
                  {(role === "moderator" || role === "admin") && <Link to="/moderation" onClick={() => setAccountOpen(false)} className="flex items-center gap-2 rounded-md px-2 py-2 hover:bg-muted"><Shield />Moderation</Link>}
                  {role === "admin" && <Link to="/admin" onClick={() => setAccountOpen(false)} className="flex items-center gap-2 rounded-md px-2 py-2 hover:bg-muted"><Gem />Administration</Link>}
                  <button type="button" onClick={() => void signOut()} className="flex items-center gap-2 rounded-md px-2 py-2 text-left text-muted-foreground hover:bg-muted hover:text-foreground"><LogOut />Sign out</button>
                </div>
              </div>}
            </div>
          ) : (
            <><Link to="/auth" className="text-sm font-semibold text-muted-foreground hover:text-foreground">Sign in</Link><Button asChild size="sm"><Link to="/auth" search={{ mode: "signup" }}>Join the realm</Link></Button></>
          )}
        </div>
        <button type="button" className="grid size-10 place-items-center rounded-md border md:hidden" onClick={() => setOpen((value) => !value)} aria-label="Toggle navigation">{open ? <X /> : <Menu />}</button>
      </div>
      {open && <div className="border-t bg-background px-5 py-5 md:hidden">
        <nav className="grid gap-1">{nav.map((item) => <Link key={item.to} to={item.to} onClick={() => setOpen(false)} className="rounded-md px-3 py-3 text-sm font-semibold hover:bg-muted">{item.label}</Link>)}{user ? <><Link to="/profile" onClick={() => setOpen(false)} className="rounded-md px-3 py-3 text-sm">My profile</Link>{(role === "streamer" || role === "admin") && <Link to="/studio" onClick={() => setOpen(false)} className="rounded-md px-3 py-3 text-sm">Creator studio</Link>}{(role === "moderator" || role === "admin") && <Link to="/moderation" onClick={() => setOpen(false)} className="rounded-md px-3 py-3 text-sm">Moderation</Link>}{role === "admin" && <Link to="/admin" onClick={() => setOpen(false)} className="rounded-md px-3 py-3 text-sm">Administration</Link>}<button type="button" onClick={() => void signOut()} className="rounded-md px-3 py-3 text-left text-sm text-muted-foreground">Sign out</button></> : <Button asChild><Link to="/auth" onClick={() => setOpen(false)}>Sign in / Join</Link></Button>}</nav>
      </div>}
    </header>
  );
}
