"use client";

import { useEffect, useRef, useState } from "react";

const KONAMI = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"];
const WORD = "skibidi";

/** Easter egg: the Konami code, or typing "skibidi" anywhere outside a field, toggles brainrot mode. */
export function useBrainrot(onToggle: (on: boolean) => void) {
  const [on, setOn] = useState(false);
  const current = useRef(false);

  useEffect(() => {
    let keys: string[] = [];
    let typed = "";
    const handler = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      keys = [...keys, k].slice(-KONAMI.length);
      typed = (typed + (k.length === 1 ? k : "")).slice(-WORD.length);
      if (keys.join() === KONAMI.join() || typed === WORD) {
        keys = [];
        typed = "";
        current.current = !current.current;
        setOn(current.current);
        onToggle(current.current);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onToggle]);

  return on;
}
