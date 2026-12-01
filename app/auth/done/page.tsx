"use client";

import { useEffect } from "react";

export default function AuthDone() {
  useEffect(() => {
    const failed = new URLSearchParams(window.location.search).has("auth_error");
    if (window.opener && !window.opener.closed) {
      window.opener.postMessage({ type: "campus-sims:auth", ok: !failed }, window.location.origin);
      window.close();
      return;
    }
    window.location.replace(failed ? "/?auth_error=1" : "/");
  }, []);

  return (
    <main className="mx-auto max-w-4xl px-4 py-16 text-sm text-muted-foreground">
      <p role="status">Signed in. You can close this window.</p>
    </main>
  );
}
