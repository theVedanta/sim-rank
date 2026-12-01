"use client";

import type { User } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
import { getBrowserClient } from "@/lib/supabase/client";

export type Provider = "google" | "github";

export function useAuth(onSignedIn: (user: User) => void) {
  const [user, setUser] = useState<User | null>(null);
  const current = useRef<string | null>(null);
  const onSignedInRef = useRef(onSignedIn);
  useEffect(() => {
    onSignedInRef.current = onSignedIn;
  }, [onSignedIn]);

  const accept = useCallback((next: User | null) => {
    const wasSignedOut = current.current === null;
    current.current = next?.id ?? null;
    setUser(next);
    if (next && wasSignedOut) onSignedInRef.current(next);
  }, []);

  const sync = useCallback(async () => {
    const supabase = getBrowserClient();
    if (!supabase) return;
    const { data } = await supabase.auth.getSession();
    accept(data.session?.user ?? null);
  }, [accept]);

  useEffect(() => {
    const supabase = getBrowserClient();
    if (!supabase) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after an awaited session read
    sync();
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") accept(null);
      else if (session?.user && session.user.id !== current.current) accept(session.user);
    });
    // The OAuth popup writes the session cookie, then pings us.
    const onMessage = (e: MessageEvent) => {
      if (e.origin === window.location.origin && e.data?.type === "campus-sims:auth" && e.data.ok) sync();
    };
    window.addEventListener("message", onMessage);
    return () => {
      sub.subscription.unsubscribe();
      window.removeEventListener("message", onMessage);
    };
  }, [sync, accept]);

  const signIn = useCallback((provider: Provider) => {
    const supabase = getBrowserClient();
    if (!supabase) return;
    const w = 480;
    const h = 640;
    const left = window.screenX + (window.outerWidth - w) / 2;
    const top = window.screenY + (window.outerHeight - h) / 2;
    const popup = window.open(
      `/auth/popup?provider=${provider}`,
      "campus-sims-auth",
      `popup=yes,width=${w},height=${h},left=${left},top=${top}`,
    );
    if (!popup) {
      // Popup blocked: fall back to a full-page redirect. Pending actions survive in localStorage.
      supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo: `${window.location.origin}/auth/callback?next=/` },
      });
    }
  }, []);

  const signOut = useCallback(async () => {
    await getBrowserClient()?.auth.signOut();
    accept(null);
  }, [accept]);

  return { user, signIn, signOut };
}
