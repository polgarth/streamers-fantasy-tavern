import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { User } from "@supabase/supabase-js";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { getMyAccount } from "@/lib/account.functions";
import { highestRole, type AppRole } from "@/lib/permissions";
import type { Profile, Restriction } from "@/lib/community-types";
import { clearBanNotice, isBannedError, saveBanNotice, saveUnknownBan } from "@/lib/ban-notice";

type AuthContextValue = {
  user: User | null;
  profile: Profile | null;
  role: AppRole | null;
  /** An active mute or ban on the signed-in account. */
  restriction: Restriction | null;
  loading: boolean;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [role, setRole] = useState<AppRole | null>(null);
  const [restriction, setRestriction] = useState<Restriction | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const currentUserId = useRef<string | null>(null);
  // Each refresh gets a number; a slower, older one (for example still loading
  // when the member signs out) must not overwrite what a newer one found.
  const latestRefresh = useRef(0);
  const loadedFor = useRef<string | null>(null);

  const refresh = useCallback(async () => {
    const call = ++latestRefresh.current;
    const { data, error: userError } = await supabase.auth.getUser();
    if (call !== latestRefresh.current) return;
    if (isBannedError(userError)) saveUnknownBan();
    if (!data.user) {
      currentUserId.current = null;
      loadedFor.current = null;
      setUser(null);
      setProfile(null);
      setRole(null);
      setRestriction(null);
      setLoading(false);
      return;
    }
    currentUserId.current = data.user.id;
    try {
      const account = await getMyAccount();
      if (call !== latestRefresh.current) return;
      loadedFor.current = data.user.id;
      setUser(data.user);
      setProfile(account.profile);
      setRole(highestRole(account.roles));
      setRestriction(account.restriction);
      // Keep the "banned" page after signing out; forget it once the ban is lifted.
      if (account.restriction?.kind === "ban")
        saveBanNotice({
          until: account.restriction.expiresAt,
          reason: account.restriction.reason,
          exact: true,
        });
      else clearBanNotice();
    } catch (error) {
      if (call !== latestRefresh.current) return;
      // Still signed in, even if the account couldn't be loaded (for example a
      // network error): keep what we had for this person instead of looking
      // signed out.
      console.error("[auth] couldn't load the account", error);
      setUser(data.user);
      if (loadedFor.current !== data.user.id) {
        setProfile(null);
        setRole(null);
        setRestriction(null);
      }
    } finally {
      if (call === latestRefresh.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      // Supabase also reports SIGNED_IN when it restores the session after the tab or app
      // comes back into view (e.g. after a file picker or camera on a phone). That's the
      // same person: reloading everything then would re-render open pages and lose their
      // state, such as a file just chosen for upload.
      const nextUserId = session?.user.id ?? null;
      if (event === "SIGNED_IN" && nextUserId && nextUserId === currentUserId.current) return;
      currentUserId.current = event === "SIGNED_OUT" ? null : nextUserId;
      window.setTimeout(() => {
        void refresh();
        void router.invalidate();
        if (event !== "SIGNED_OUT") void queryClient.invalidateQueries();
      }, 0);
    });
    return () => data.subscription.unsubscribe();
  }, [refresh, router, queryClient]);

  const signOut = useCallback(async () => {
    latestRefresh.current += 1;
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    currentUserId.current = null;
    loadedFor.current = null;
    setUser(null);
    setProfile(null);
    setRole(null);
    setRestriction(null);
    await navigate({ to: "/auth", replace: true });
  }, [navigate, queryClient]);

  const value = useMemo(
    () => ({ user, profile, role, restriction, loading, refresh, signOut }),
    [user, profile, role, restriction, loading, refresh, signOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}
