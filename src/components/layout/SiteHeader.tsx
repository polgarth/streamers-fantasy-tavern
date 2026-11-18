import { useState } from "react";
import heroCrystal from "@/assets/hero-crystal.png";
import { Link, useLocation } from "@tanstack/react-router";
import { ChevronDown, Gem, LogOut, Menu, Radio, Search, Shield, UserRound, X } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { Avatar } from "@/components/community/Avatar";
import { RoleBadge } from "@/components/community/RoleBadge";
import { Button } from "@/components/ui/button";

const nav = [
  { to: "/", label: "Home" },
  { to: "/blog", label: "Blog" },
  { to: "/forum", label: "Forums" },
] as const;

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const { user, profile, role, loading, signOut } = useAuth();
  const isHome = useLocation({ select: (location) => location.pathname === "/" });
  return <header className="sticky top-0 z-50 border-b bg-background/95 backdrop-blur-xl">
    <div className="section-shell flex h-16 items-center justify-between gap-5">
      <Link to="/" className="flex shrink-0 items-center gap-2.5" aria-label="Streemo home"><span className="crystal-mark grid h-10 w-7 place-items-center"><Gem className="size-7 text-crystal" /></span><span><span className="block font-editorial text-[1.75rem] font-bold leading-7 text-foreground">Streemo</span><span className="mt-0.5 block text-[0.5rem] uppercase tracking-[0.15em] text-muted-foreground">Stream play belong</span></span></Link>
      <nav className="hidden h-full items-center gap-5 lg:flex" aria-label="Main navigation">{nav.map((item) => <Link key={item.to} to={item.to} activeOptions={{ exact: item.to === "/" }} activeProps={{ className: "border-primary text-primary" }} inactiveProps={{ className: "border-transparent" }} className="flex h-full items-center border-b font-editorial text-sm text-foreground/85 transition hover:text-primary">{item.label}</Link>)}<Link to="/" hash="streams" className="font-editorial text-sm text-foreground/85 hover:text-primary">Streams</Link></nav>
      <div className="hidden items-center gap-3 lg:flex"><Button asChild variant="outline" className="hidden h-9 w-56 justify-start border-input bg-transparent text-xs text-muted-foreground 2xl:flex"><Link to="/forum" aria-label="Search discussions"><Search />Search games, topics…</Link></Button>
        {!loading && user && profile ? <div className="relative"><Button variant="outline" onClick={() => setAccountOpen((value) => !value)} className="h-10 border-primary/40 bg-transparent pl-1.5 pr-3" aria-label="Account menu" aria-expanded={accountOpen}><Avatar author={profile} className="size-7" /><span className="max-w-28 truncate text-sm">{profile.display_name}</span><ChevronDown className="size-3.5 text-muted-foreground" /></Button>
          {accountOpen && <div className="panel absolute right-0 top-12 w-64 p-3"><div className="border-b px-2 pb-3"><p className="truncate text-sm font-semibold">{profile.display_name}</p><p className="truncate text-xs text-muted-foreground">@{profile.username}</p>{role && <RoleBadge role={role} className="mt-2" />}</div><div className="grid gap-1 pt-2 text-sm"><Link to="/profile" onClick={() => setAccountOpen(false)} className="flex items-center gap-2 rounded-md px-2 py-2 hover:bg-muted"><UserRound />My profile</Link>{(role === "streamer" || role === "admin") && <Link to="/studio" onClick={() => setAccountOpen(false)} className="flex items-center gap-2 rounded-md px-2 py-2 hover:bg-muted"><Radio />Creator studio</Link>}{(role === "moderator" || role === "admin") && <Link to="/moderation" onClick={() => setAccountOpen(false)} className="flex items-center gap-2 rounded-md px-2 py-2 hover:bg-muted"><Shield />Moderation</Link>}{role === "admin" && <Link to="/admin" onClick={() => setAccountOpen(false)} className="flex items-center gap-2 rounded-md px-2 py-2 hover:bg-muted"><Gem />Administration</Link>}<Button variant="ghost" onClick={() => { setAccountOpen(false); void signOut(); }} className="justify-start px-2 text-muted-foreground"><LogOut />Sign out</Button></div></div>}
        </div> : <><Button asChild variant="outline" className="guild-outline h-9 bg-transparent px-4 font-editorial text-sm text-primary"><Link to="/auth" search={{ mode: "signin" }}>Sign in</Link></Button><Button asChild size="sm" className="h-9 px-4 font-editorial text-sm"><Link to="/auth" search={{ mode: "signup" }}>Register</Link></Button></>}
      </div>
      <Button variant="outline" size="icon" className="bg-transparent lg:hidden" onClick={() => setOpen((value) => !value)} aria-label="Toggle navigation" aria-expanded={open}>{open ? <X /> : <Menu />}</Button>
    </div>
    <div className="border-t border-border/50 lg:hidden"><nav aria-label="Quick navigation" className={`section-shell grid grid-cols-2 gap-2 py-3 sm:flex sm:flex-wrap ${isHome ? "crystal-clearance" : ""}`}><Button asChild variant="outline" size="sm" className="bg-background/70"><Link to="/blog">Blog</Link></Button><Button asChild variant="outline" size="sm" className="bg-background/70"><Link to="/forum">Forum</Link></Button>{!user && <><Button asChild variant="outline" size="sm" className="border-primary/60 bg-background/70 text-primary"><Link to="/auth" search={{ mode: "signin" }}>Sign in</Link></Button><Button asChild size="sm"><Link to="/auth" search={{ mode: "signup" }}>Register</Link></Button></>}</nav></div>
    {isHome && !open && <img src={heroCrystal} alt="" aria-hidden="true" width={576} height={1152} className="hero-crystal pointer-events-none absolute z-10 object-contain" />}
    {open && <div className="border-t bg-background px-5 py-5 lg:hidden"><nav className="grid gap-1" aria-label="Mobile navigation">{nav.map((item) => <Link key={item.to} to={item.to} onClick={() => setOpen(false)} className="rounded-md px-3 py-3 font-editorial text-base hover:bg-muted">{item.label}</Link>)}<Link to="/" hash="streams" onClick={() => setOpen(false)} className="rounded-md px-3 py-3 font-editorial text-base hover:bg-muted">Streams</Link>{user ? <><Link to="/profile" onClick={() => setOpen(false)} className="rounded-md px-3 py-3 text-sm">My profile</Link>{(role === "streamer" || role === "admin") && <Link to="/studio" onClick={() => setOpen(false)} className="rounded-md px-3 py-3 text-sm">Creator studio</Link>}{(role === "moderator" || role === "admin") && <Link to="/moderation" onClick={() => setOpen(false)} className="rounded-md px-3 py-3 text-sm">Moderation</Link>}{role === "admin" && <Link to="/admin" onClick={() => setOpen(false)} className="rounded-md px-3 py-3 text-sm">Administration</Link>}<Button variant="ghost" onClick={() => { setOpen(false); void signOut(); }} className="justify-start text-muted-foreground"><LogOut />Sign out</Button></> : <Button asChild variant="outline" className="mt-3 border-primary/50 text-primary"><Link to="/auth" onClick={() => setOpen(false)}>Sign in / Join</Link></Button>}</nav></div>}
  </header>;
}
