import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouterState } from "@tanstack/react-router";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/components/auth-provider";
import { useConsent } from "@/hooks/use-consent";
import { visitorStorageKey } from "@/lib/consent";
import { can } from "@/lib/permissions";
import {
  emptyPresence,
  presenceChannel,
  summarizePresence,
  type PresenceMeta,
  type PresenceSummary,
} from "@/lib/presence";

const PresenceContext = createContext<PresenceSummary>(emptyPresence);

/** Anonymous id shared by this browser's tabs, so one person counts once. Only stored with consent. */
function visitorId() {
  try {
    const stored = localStorage.getItem(visitorStorageKey);
    if (stored) return stored;
    const id = crypto.randomUUID();
    localStorage.setItem(visitorStorageKey, id);
    return id;
  } catch {
    return crypto.randomUUID();
  }
}

export function PresenceProvider({ children }: { children: ReactNode }) {
  const { user, role, loading } = useAuth();
  const { consent } = useConsent();
  const path = useRouterState({ select: (state) => state.location.pathname });
  const [summary, setSummary] = useState<PresenceSummary>(emptyPresence);
  const [joined, setJoined] = useState(false);
  const channelRef = useRef<RealtimeChannel | null>(null);

  // Visitors are counted only if they allowed it. Staff and streamers still
  // connect to read the count, without being counted unless they allowed it too.
  const counted = consent?.analytics === true;
  const connect = counted || can(role, "see_presence");

  useEffect(() => {
    if (!connect) return;
    const channel = supabase.channel(presenceChannel, {
      config: { presence: { key: counted ? visitorId() : crypto.randomUUID() } },
    });
    channel
      .on("presence", { event: "sync" }, () =>
        setSummary(summarizePresence(channel.presenceState<PresenceMeta>())),
      )
      .subscribe((status) => setJoined(status === "SUBSCRIBED"));
    channelRef.current = channel;
    return () => {
      channelRef.current = null;
      setJoined(false);
      setSummary(emptyPresence);
      void supabase.removeChannel(channel);
    };
  }, [connect, counted]);

  useEffect(() => {
    if (!joined || loading || !counted) return;
    void channelRef.current?.track({ member: Boolean(user), path } satisfies PresenceMeta);
  }, [joined, loading, counted, user, path]);

  return <PresenceContext.Provider value={summary}>{children}</PresenceContext.Provider>;
}

export function usePresence() {
  return useContext(PresenceContext);
}
