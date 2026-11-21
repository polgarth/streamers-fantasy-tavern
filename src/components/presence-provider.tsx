import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouterState } from "@tanstack/react-router";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/components/auth-provider";
import { emptyPresence, presenceChannel, summarizePresence, type PresenceMeta, type PresenceSummary } from "@/lib/presence";

const PresenceContext = createContext<PresenceSummary>(emptyPresence);

const visitorKey = "crystal-tavern:visitor";

/** Anonymous id shared by this browser's tabs, so one person counts once. */
function visitorId() {
  try {
    const stored = localStorage.getItem(visitorKey);
    if (stored) return stored;
    const id = crypto.randomUUID();
    localStorage.setItem(visitorKey, id);
    return id;
  } catch {
    return crypto.randomUUID();
  }
}

export function PresenceProvider({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const path = useRouterState({ select: (state) => state.location.pathname });
  const [summary, setSummary] = useState<PresenceSummary>(emptyPresence);
  const [joined, setJoined] = useState(false);
  const channelRef = useRef<RealtimeChannel | null>(null);

  useEffect(() => {
    const channel = supabase.channel(presenceChannel, { config: { presence: { key: visitorId() } } });
    channel
      .on("presence", { event: "sync" }, () => setSummary(summarizePresence(channel.presenceState<PresenceMeta>())))
      .subscribe((status) => setJoined(status === "SUBSCRIBED"));
    channelRef.current = channel;
    return () => {
      channelRef.current = null;
      setJoined(false);
      void supabase.removeChannel(channel);
    };
  }, []);

  useEffect(() => {
    if (!joined || loading) return;
    void channelRef.current?.track({ member: Boolean(user), path } satisfies PresenceMeta);
  }, [joined, loading, user, path]);

  return <PresenceContext.Provider value={summary}>{children}</PresenceContext.Provider>;
}

export function usePresence() {
  return useContext(PresenceContext);
}
