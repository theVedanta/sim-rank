"use client";

import { Dialog } from "./dialog";
import { GitHubIcon, GoogleIcon } from "./icons";
import type { Provider } from "./use-auth";

export function AuthDialog({
  open,
  reason,
  onClose,
  onPick,
}: {
  open: boolean;
  reason: "vote" | "submit" | null;
  onClose: () => void;
  onPick: (p: Provider) => void;
}) {
  return (
    <Dialog open={open} onClose={onClose} title="Sign in">
      <p className="mt-2 text-ink-2">
        {reason === "submit"
          ? "Sign in to add a sim. It goes live right away."
          : reason === "vote"
            ? "Sign in to vote. Your vote counts the moment you're back."
            : "One click, then vote and add sims."}
      </p>
      <div className="mt-6 grid gap-3">
        <button type="button" className="btn btn-secondary w-full" onClick={() => onPick("google")}>
          <GoogleIcon />
          Continue with Google
        </button>
        <button type="button" className="btn btn-secondary w-full" onClick={() => onPick("github")}>
          <GitHubIcon />
          Continue with GitHub
        </button>
      </div>
    </Dialog>
  );
}
