import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  LayoutDashboard,
  ChevronDown,
  Crown,
  Gem,
  Gift,
  LifeBuoy,
  LogOut,
  Mail,
  Radio,
  Search,
  Shield,
  Sparkles,
  UserRound,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { Avatar } from "@/components/community/Avatar";
import { EndStreamButton, GoLiveButton } from "@/components/community/GoLiveButton";
import { OnlineIndicator } from "@/components/layout/OnlineIndicator";
import { AdminNotificationBell } from "@/components/admin/AdminNotificationBell";
import { MessagesButton } from "@/components/layout/MessagesButton";
import { can } from "@/lib/permissions";
import { RoleBadge } from "@/components/community/RoleBadge";
import { Button } from "@/components/ui/button";
import { myNewItemsQuery } from "@/lib/frames.functions";

const nav = [
  { to: "/", label: "Home" },
  { to: "/blog", label: "Blog" },
  { to: "/forum", label: "Forums" },
] as const;

export function SiteHeader() {
  const [accountOpen, setAccountOpen] = useState(false);
  const { user, profile, role, loading, signOut } = useAuth();
  const signedIn = !loading && !!user && !!profile;
  const { data: newItems } = useQuery({
    ...myNewItemsQuery(),
    enabled: signedIn,
    refetchInterval: 120_000,
  });
  const hasNew = signedIn && !!newItems && newItems.titles + newItems.frames > 0;
  return (
    <header className="sticky top-0 z-50 border-b bg-background/95 backdrop-blur-xl">
      <div className="section-shell flex h-16 items-center justify-between gap-2 sm:gap-5">
        <Link
          to="/"
          className="flex min-w-0 items-center gap-2 sm:gap-2.5"
          aria-label="The Crystal Tavern home"
        >
          <span className="crystal-mark grid h-10 w-7 shrink-0 place-items-center">
            <Gem className="size-7 text-crystal" />
          </span>
          <span className="min-w-0">
            <span className="block truncate font-editorial text-lg sm:text-[1.75rem] font-bold leading-7 text-foreground">
              <span className="hidden sm:inline">The </span>Crystal Tavern
            </span>
            <span className="mt-0.5 block whitespace-nowrap text-[0.5rem] uppercase tracking-[0.15em] text-muted-foreground">
              Stream play belong
            </span>
          </span>
        </Link>
        <nav className="hidden h-full items-center gap-5 lg:flex" aria-label="Main navigation">
          {nav.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              activeOptions={{ exact: item.to === "/" }}
              activeProps={{ className: "border-primary text-primary" }}
              inactiveProps={{ className: "border-transparent" }}
              className="flex h-full items-center border-b font-editorial text-sm text-foreground/85 transition hover:text-primary"
            >
              {item.label}
            </Link>
          ))}
          <Link
            to="/live"
            activeProps={{ className: "border-primary text-primary" }}
            inactiveProps={{ className: "border-transparent" }}
            className="flex h-full items-center border-b font-editorial text-sm text-foreground/85 transition hover:text-primary"
          >
            Live
          </Link>
          <Link
            to="/streamers"
            activeProps={{ className: "border-primary text-primary" }}
            inactiveProps={{ className: "border-transparent" }}
            className="flex h-full items-center border-b font-editorial text-sm text-foreground/85 transition hover:text-primary"
          >
            Streamers
          </Link>
        </nav>
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <Button
            asChild
            variant="outline"
            className="hidden h-9 w-56 justify-start border-input bg-transparent text-xs text-muted-foreground 2xl:flex"
          >
            <Link to="/forum" aria-label="Search discussions">
              <Search />
              Search games, topics…
            </Link>
          </Button>
          {!loading && user && profile && can(role, "see_presence") && <OnlineIndicator />}
          {!loading && user && profile && <MessagesButton />}
          {!loading && user && profile && role === "admin" && <AdminNotificationBell />}
          {!loading && user && profile && can(role, "stream_live") && (
            <GoLiveButton compact className="hidden h-9 px-4 sm:inline-flex" />
          )}
          {!loading && user && profile?.is_live && (
            <EndStreamButton className="h-9 px-2.5 sm:px-3" />
          )}
          {!loading && user && profile ? (
            <div className="relative">
              <Button
                variant="outline"
                onClick={() => setAccountOpen((value) => !value)}
                className="h-10 border-primary/40 bg-transparent pl-1.5 pr-3"
                aria-label={hasNew ? "Account menu, you have new items" : "Account menu"}
                aria-expanded={accountOpen}
              >
                <span className="relative inline-flex">
                  <Avatar author={profile} className="size-7" />
                  {hasNew && (
                    <span className="new-dot absolute -right-0.5 -top-0.5" aria-hidden="true" />
                  )}
                </span>
                <span className="hidden max-w-28 truncate text-sm sm:inline">
                  {profile.display_name}
                </span>
                <ChevronDown className="size-3.5 text-muted-foreground" />
              </Button>
              {accountOpen && (
                <div className="panel absolute right-0 top-12 w-64 p-3">
                  <div className="border-b px-2 pb-3">
                    <p className="truncate text-sm font-semibold">{profile.display_name}</p>
                    <p className="truncate text-xs text-muted-foreground">@{profile.username}</p>
                    {role && <RoleBadge role={role} className="mt-2" />}
                    {can(role, "stream_live") && <GoLiveButton className="mt-3 w-full sm:hidden" />}
                  </div>
                  <div className="grid grid-cols-1 gap-1 pt-2 text-sm">
                    <Link
                      to="/profile"
                      onClick={() => setAccountOpen(false)}
                      className="flex items-center gap-2 rounded-md px-2 py-2 hover:bg-muted"
                    >
                      <UserRound />
                      My profile
                      {hasNew && <span className="new-dot ml-auto" aria-label="New items" />}
                    </Link>
                    <Link
                      to="/messages"
                      search={{}}
                      onClick={() => setAccountOpen(false)}
                      className="flex items-center gap-2 rounded-md px-2 py-2 hover:bg-muted"
                    >
                      <Mail />
                      Messages
                    </Link>
                    <Link
                      to="/profile"
                      hash={role === "admin" ? "wardrobe" : "cosmetics"}
                      onClick={() => setAccountOpen(false)}
                      className="flex items-center gap-2 rounded-md px-2 py-2 hover:bg-muted"
                    >
                      {role === "admin" ? (
                        <>
                          <Crown />
                          Wardrobe
                        </>
                      ) : (
                        <>
                          <Sparkles />
                          Cosmetics
                        </>
                      )}
                    </Link>
                    {can(role, "stream_live") && (
                      <Link
                        to="/streamer"
                        onClick={() => setAccountOpen(false)}
                        className="flex items-center gap-2 rounded-md px-2 py-2 hover:bg-muted"
                      >
                        <LayoutDashboard />
                        Streamer panel
                      </Link>
                    )}
                    {(role === "streamer" || role === "creator" || role === "admin") && (
                      <Link
                        to="/studio"
                        onClick={() => setAccountOpen(false)}
                        className="flex items-center gap-2 rounded-md px-2 py-2 hover:bg-muted"
                      >
                        <Radio />
                        Creator studio
                      </Link>
                    )}
                    {(role === "moderator" || role === "admin") && (
                      <Link
                        to="/moderation"
                        onClick={() => setAccountOpen(false)}
                        className="flex items-center gap-2 rounded-md px-2 py-2 hover:bg-muted"
                      >
                        <Shield />
                        Moderation
                      </Link>
                    )}
                    {role === "admin" && (
                      <Link
                        to="/admin"
                        onClick={() => setAccountOpen(false)}
                        className="flex items-center gap-2 rounded-md px-2 py-2 hover:bg-muted"
                      >
                        <Gem />
                        Administration
                      </Link>
                    )}
                    <Link
                      to="/help"
                      onClick={() => setAccountOpen(false)}
                      className="flex items-center gap-2 rounded-md px-2 py-2 hover:bg-muted"
                    >
                      <LifeBuoy />
                      Help and Q&amp;A
                    </Link>
                    <Button
                      variant="ghost"
                      onClick={() => {
                        setAccountOpen(false);
                        void signOut();
                      }}
                      className="justify-start px-2 text-muted-foreground"
                    >
                      <LogOut />
                      Sign out
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <>
              <Button
                asChild
                variant="outline"
                className="guild-outline h-9 bg-transparent px-2.5 sm:px-4 font-editorial text-xs sm:text-sm text-primary"
              >
                <Link to="/auth" search={{ mode: "signin" }}>
                  Sign in
                </Link>
              </Button>
              <Button
                asChild
                size="sm"
                className="h-9 px-2.5 sm:px-4 font-editorial text-xs sm:text-sm"
              >
                <Link to="/auth" search={{ mode: "signup" }}>
                  Register
                </Link>
              </Button>
            </>
          )}
        </div>
      </div>
      {hasNew && (
        <div className="new-item-bar border-t border-primary/30">
          <Link
            to="/profile"
            hash="cosmetics"
            className="section-shell flex items-center justify-center gap-2 py-1.5 font-editorial text-sm text-primary hover:underline"
          >
            <Gift className="size-4" />
            You have obtained a new item!
            <span className="new-dot" aria-hidden="true" />
          </Link>
        </div>
      )}
      <div className="border-t border-border/50 lg:hidden">
        <nav aria-label="Quick navigation" className="section-shell flex justify-end gap-3 py-2">
          <Button asChild variant="ghost" size="sm">
            <Link to="/blog">Blog</Link>
          </Button>
          <Button asChild variant="ghost" size="sm">
            <Link to="/forum">Forum</Link>
          </Button>
          <Button asChild variant="ghost" size="sm">
            <Link to="/live">Live</Link>
          </Button>
          <Button asChild variant="ghost" size="sm">
            <Link to="/streamers">Streamers</Link>
          </Button>
        </nav>
      </div>
    </header>
  );
}
