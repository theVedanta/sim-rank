"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { previewSim, submitSim } from "@/app/actions";
import type { Sim } from "@/lib/types";
import { Dialog } from "./dialog";

type Field = "url" | "school" | "handle" | "auth";

type Props = {
  open: boolean;
  onClose: () => void;
  onAdded: (sim: Sim) => void;
  onNeedAuth: () => void;
};

export function SubmitDialog({ open, onClose, ...rest }: Props) {
  return (
    <Dialog open={open} onClose={onClose} title="Add a sim">
      {/* mounted only while open, so every open starts clean */}
      {open && <SubmitForm {...rest} />}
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

  return (
    <form className="mt-5 grid gap-4" onSubmit={onSubmit} noValidate>
      <div className="field">
        <label htmlFor="sim-url">Link</label>
        <input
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
        <p
          id="sim-url-help"
          className={err("url") ? "help help-error" : "help"}
          aria-live="polite"
        >
          {err("url") ?? (found ? `Found: ${found}` : " ")}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="field">
          <label htmlFor="sim-school">School</label>
          <input
            ref={schoolRef}
            id="sim-school"
            name="school"
            type="text"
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
          <p
            id="sim-school-help"
            className="help help-error"
            aria-live="polite"
          >
            {err("school") ?? " "}
          </p>
        </div>
        <div className="field">
          <label htmlFor="sim-handle">Maker on X (optional)</label>
          <div className="input-prefix">
            <span aria-hidden="true">@</span>
            <input
              ref={handleRef}
              id="sim-handle"
              name="handle"
              type="text"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="handle"
              maxLength={40}
              value={handle}
              aria-invalid={Boolean(err("handle"))}
              aria-describedby="sim-handle-help"
              onChange={(e) => {
                touched.current.handle = true;
                setHandle(e.target.value.replace(/^@/, ""));
              }}
            />
          </div>
          <p
            id="sim-handle-help"
            className="help help-error"
            aria-live="polite"
          >
            {err("handle") ?? " "}
          </p>
        </div>
      </div>

      {error && !error.field && (
        <p className="help help-error" role="alert">
          {error.msg}
        </p>
      )}

      <button
        type="submit"
        className="btn btn-primary w-full"
        disabled={busy || !url.trim()}
      >
        {busy ? "Checking the link…" : "Add to the board"}
      </button>
    </form>
  );
}
