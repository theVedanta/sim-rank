"use client";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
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
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Sign in</DialogTitle>
          <DialogDescription>
            {reason === "submit"
              ? "Sign in to add a sim. It goes live right away."
              : reason === "vote"
                ? "Sign in to vote. Your vote counts the moment you're back."
                : "One click, then vote and add sims."}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-2">
          <Button type="button" variant="outline" className="h-10" onClick={() => onPick("google")}>
            <GoogleIcon className="size-4" />
            Continue with Google
          </Button>
          <Button type="button" variant="outline" className="h-10" onClick={() => onPick("github")}>
            <GitHubIcon className="size-4" />
            Continue with GitHub
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
