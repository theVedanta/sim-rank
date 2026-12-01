"use client";

import { useEffect, useState } from "react";
import { getBrowserClient } from "@/lib/supabase/client";

export default function AuthPopup() {
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const provider = new URLSearchParams(window.location.search).get("provider");
    const supabase = getBrowserClient();
    if (!supabase || (provider !== "google" && provider !== "github")) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reads window, can't run during prerender
      setError("Sign-in isn't available right now.");
      return;
    }
    supabase.auth
      .signInWithOAuth({
        provider,
        options: { redirectTo: `${window.location.origin}/auth/callback?next=/auth/done` },
      })
      .then(({ error: e }) => e && setError(e.message));
  }, []);

  return (
    <main className="mx-auto max-w-4xl px-4 py-16 text-sm text-muted-foreground">
      <p role="status">{error ?? "Opening sign-in…"}</p>
    </main>
  );
}
