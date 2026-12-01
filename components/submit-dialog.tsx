"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { previewSim, submitSim } from "@/app/actions";
import type { Sim } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type Field = "url" | "school" | "handle" | "auth";

type Props = {
  open: boolean;
  onClose: () => void;
  onAdded: (sim: Sim) => void;
  onNeedAuth: () => void;
};

export function SubmitDialog({ open, onClose, ...rest }: Props) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add a sim</DialogTitle>
          <DialogDescription>Paste the link. We fill in the rest where we can.</DialogDescription>
        </DialogHeader>
        {/* mounted only while open, so every open starts clean */}
        {open && <SubmitForm {...rest} />}
      </DialogContent>
    </Dialog>
  );
}

function SubmitForm({ onAdded, onNeedAuth }: Omit<Props, "open" | "onClose">) {
  const [url, setUrl] = useState("");
  const [school, setSchool] = useState("");
  const [handle, setHandle] = useState("");
  const [found, setFound] = useState<string | null>(null);
  const [error, setError] = useState<{ field?: Field; msg: string } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const touched = useRef({ school: false, handle: false });
  const lastPreview = useRef("");
  const seq = useRef(0);
  const urlRef = useRef<HTMLInputElement>(null);
  const schoolRef = useRef<HTMLInputElement>(null);
  const handleRef = useRef<HTMLInputElement>(null);

  async function preview(value: string) {
    const v = value.trim();
    if (!/\.[a-z]{2,}/i.test(v) || v === lastPreview.current) return;
    lastPreview.current = v;
    const id = ++seq.current;
    const r = await previewSim(v);
    if (id !== seq.current) return;
    if (!r.ok) {
      setFound(null);
      setError({ field: "url", msg: r.error });
      return;
    }
    setError(
      r.duplicate
        ? { field: "url", msg: "That sim is already on the board." }
        : null,
    );
    setFound(r.title);
    if (!touched.current.school && r.school) setSchool(r.school);
    if (!touched.current.handle && r.handle) setHandle(r.handle);
  }

  // Debounced preview while typing; paste and blur fire immediately.
  useEffect(() => {
    if (!url) return;
    const t = setTimeout(() => preview(url), 700);
    return () => clearTimeout(t);
  }, [url]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const r = await submitSim({ url, school, handle });
    setBusy(false);
    if (r.ok) {
      onAdded(r.sim);
      return;
    }
    if (r.field === "auth") return onNeedAuth();
    setError({ field: r.field, msg: r.error });
    const target =
      r.field === "school"
        ? schoolRef
        : r.field === "handle"
          ? handleRef
          : urlRef;
    target.current?.focus();
  }

  const err = (f: Field) => (error?.field === f ? error.msg : null);
  const help = (id: string, text: string | null, tone: "muted" | "error" = "error") => (
    <p
      id={id}
      aria-live="polite"
      className={cn("min-h-4 text-xs leading-4", tone === "error" ? "text-destructive" : "text-muted-foreground")}
    >
      {text ?? "\u00a0"}
    </p>
  );

  return (
    <form className="grid gap-4" onSubmit={onSubmit} noValidate>
      <div className="grid gap-1.5">
        <Label htmlFor="sim-url">Link</Label>
        <Input
          ref={urlRef}
          id="sim-url"
          name="url"
          type="url"
          inputMode="url"
          autoComplete="url"
          placeholder="https://yourschoolsimulator.com"
          required
          autoFocus
          value={url}
          aria-invalid={Boolean(err("url"))}
          aria-describedby="sim-url-help"
          onChange={(e) => setUrl(e.target.value)}
          onPaste={(e) => preview(e.clipboardData.getData("text"))}
          onBlur={() => preview(url)}
        />
        {help("sim-url-help", err("url") ?? (found ? `Found: ${found}` : null), err("url") ? "error" : "muted")}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="sim-school">School</Label>
          <Input
            ref={schoolRef}
            id="sim-school"
            name="school"
            autoComplete="organization"
            placeholder="Stanford"
            required
            maxLength={80}
            value={school}
            aria-invalid={Boolean(err("school"))}
            aria-describedby="sim-school-help"
            onChange={(e) => {
              touched.current.school = true;
              setSchool(e.target.value);
            }}
          />
          {help("sim-school-help", err("school"))}
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="sim-handle">
            Maker on X <span className="font-normal text-muted-foreground">(optional)</span>
          </Label>
          <div className="relative">
            <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground">
              @
            </span>
            <Input
              ref={handleRef}
              id="sim-handle"
              name="handle"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="handle"
              maxLength={40}
              className="pl-7"
              value={handle}
              aria-invalid={Boolean(err("handle"))}
              aria-describedby="sim-handle-help"
              onChange={(e) => {
                touched.current.handle = true;
                setHandle(e.target.value.replace(/^@/, ""));
              }}
            />
          </div>
          {help("sim-handle-help", err("handle"))}
        </div>
      </div>

      {error && !error.field && (
        <p className="text-sm text-destructive" role="alert">
          {error.msg}
        </p>
      )}

      <Button type="submit" className="h-10" disabled={busy || !url.trim()}>
        {busy ? "Checking the link…" : "Add to the board"}
      </Button>
    </form>
  );
}
