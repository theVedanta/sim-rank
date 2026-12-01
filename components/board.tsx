"use client";

import type { User } from "@supabase/supabase-js";
import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { getBrowserClient } from "@/lib/supabase/client";
import { isConfigured } from "@/lib/supabase/env";
import { SIM_COLUMNS, type Sim } from "@/lib/types";
import { AuthDialog } from "./auth-dialog";
import { SearchIcon } from "./icons";
import { SimRow } from "./sim-row";
import { SubmitDialog } from "./submit-dialog";
import { useAuth, type Provider } from "./use-auth";

type Sort = "top" | "new";
type Pending = { kind: "vote"; simId: string } | { kind: "submit" };
const PENDING_KEY = "campus-sims:pending";

function readPending(): Pending | null {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    return raw ? (JSON.parse(raw) as Pending) : null;
  } catch {
    return null;
  }
}
function writePending(p: Pending | null) {
  try {
    if (p) localStorage.setItem(PENDING_KEY, JSON.stringify(p));
    else localStorage.removeItem(PENDING_KEY);
  } catch {}
}

const byTop = (a: Sim, b: Sim) => b.score - a.score || a.created_at.localeCompare(b.created_at);
const byNew = (a: Sim, b: Sim) => b.created_at.localeCompare(a.created_at);

/** FLIP: rows slide to their new place when the order changes. */
function useFlip(order: string) {
  const rows = useRef(new Map<string, HTMLElement>());
  const last = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const next = new Map<string, number>();
    rows.current.forEach((el, id) => {
      const top = el.getBoundingClientRect().top;
      next.set(id, top);
      const prev = last.current.get(id);
      if (!reduce && prev !== undefined && Math.abs(prev - top) > 1) {
        el.animate([{ transform: `translateY(${prev - top}px)` }, { transform: "translateY(0)" }], {
          duration: 420,
          easing: "cubic-bezier(0.16, 1, 0.3, 1)",
        });
      }
    });
    last.current = next;
  }, [order]);
  // positions also move on scroll; re-baseline before each reorder
  useEffect(() => {
    const snap = () => {
      const next = new Map<string, number>();
      rows.current.forEach((el, id) => next.set(id, el.getBoundingClientRect().top));
      last.current = next;
    };
    window.addEventListener("scroll", snap, { passive: true });
    window.addEventListener("resize", snap);
    return () => {
      window.removeEventListener("scroll", snap);
      window.removeEventListener("resize", snap);
    };
  }, []);
  return useCallback((id: string) => (el: HTMLElement | null) => {
    if (el) rows.current.set(id, el);
    else rows.current.delete(id);
  }, []);
}

export function Board({ initial }: { initial: Sim[] }) {
  const [sims, setSims] = useState<Sim[]>(initial);
  const [voted, setVoted] = useState<Set<string>>(new Set());
  const [sort, setSort] = useState<Sort>("top");
  const [query, setQuery] = useState("");
  const [authFor, setAuthFor] = useState<Pending | { kind: "signin" } | null>(null);
  const [submitOpen, setSubmitOpen] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const inFlight = useRef(new Set<string>());

  const say = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((t) => (t === msg ? null : t)), 4000);
  }, []);

  // ---- URL state (?q=&sort=) -------------------------------------------
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    /* eslint-disable react-hooks/set-state-in-effect -- one-time hydrate from URL */
    if (p.get("sort") === "new") setSort("new");
    if (p.get("q")) setQuery(p.get("q") ?? "");
    if (p.has("auth_error")) say("Sign-in didn't finish. Try again.");
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [say]);
  useEffect(() => {
    const p = new URLSearchParams();
    if (query.trim()) p.set("q", query.trim());
    if (sort === "new") p.set("sort", "new");
    const qs = p.toString();
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  }, [query, sort]);

  // ---- data --------------------------------------------------------------
  const refetch = useCallback(async () => {
    const supabase = getBrowserClient();
    if (!supabase) return;
    const { data } = await supabase.from("sims").select(SIM_COLUMNS).limit(1000);
    if (data) setSims(data as Sim[]);
  }, []);

  const loadMyVotes = useCallback(async (user: User) => {
    const supabase = getBrowserClient();
    if (!supabase) return;
    const { data } = await supabase.from("votes").select("sim_id").eq("user_id", user.id);
    if (data) setVoted(new Set(data.map((v) => v.sim_id as string)));
    return data ? new Set(data.map((v) => v.sim_id as string)) : new Set<string>();
  }, []);

  // ---- voting (optimistic, rolls back on error) ----------------------------
  const castVote = useCallback(
    async (user: User, simId: string, mine: Set<string>, forceOn = false) => {
      const supabase = getBrowserClient();
      if (!supabase || inFlight.current.has(simId)) return;
      const was = mine.has(simId);
      if (forceOn && was) return;
      const delta = was ? -1 : 1;
      inFlight.current.add(simId);
      const flip = (on: boolean, d: number) => {
        setVoted((s) => {
          const n = new Set(s);
          if (on) n.add(simId);
          else n.delete(simId);
          return n;
        });
        setSims((list) => list.map((x) => (x.id === simId ? { ...x, score: Math.max(0, x.score + d) } : x)));
      };
      flip(!was, delta);
      const { error } = was
        ? await supabase.from("votes").delete().match({ user_id: user.id, sim_id: simId })
        : await supabase.from("votes").insert({ sim_id: simId, user_id: user.id });
      inFlight.current.delete(simId);
      if (error && error.code !== "23505") {
        flip(was, -delta);
        say("Your vote didn't go through. Try again.");
      }
    },
    [say],
  );

  const onSignedIn = useCallback(
    async (user: User) => {
      const mine = (await loadMyVotes(user)) ?? new Set<string>();
      const pending = readPending();
      writePending(null);
      setAuthFor(null);
      if (pending?.kind === "vote") castVote(user, pending.simId, mine, true);
      if (pending?.kind === "submit") setSubmitOpen(true);
    },
    [castVote, loadMyVotes],
  );

  const { user, signIn, signOut } = useAuth(onSignedIn);

  const toggleVote = useCallback(
    (simId: string) => {
      if (!isConfigured) return say("Voting opens once the board is connected.");
      if (!user) {
        const p: Pending = { kind: "vote", simId };
        writePending(p);
        setAuthFor(p);
        return;
      }
      castVote(user, simId, voted);
    },
    [user, voted, castVote, say],
  );

  const openSubmit = () => {
    if (user) return setSubmitOpen(true);
    const p: Pending = { kind: "submit" };
    writePending(p);
    setAuthFor(p);
  };

  // ---- realtime ------------------------------------------------------------
  useEffect(() => {
    const supabase = getBrowserClient();
    if (!supabase) return;
    const channel = supabase
      .channel("sims-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "sims" }, (payload) => {
        if (payload.eventType === "DELETE") {
          const id = (payload.old as { id?: string }).id;
          setSims((list) => list.filter((x) => x.id !== id));
          return;
        }
        const row = payload.new as Sim & { hidden?: boolean };
        setSims((list) => {
          if (row.hidden) return list.filter((x) => x.id !== row.id);
          const i = list.findIndex((x) => x.id === row.id);
          if (i === -1) return [...list, row];
          // Our own in-flight vote already moved this count; the server catches up next event.
          if (inFlight.current.has(row.id)) return list;
          const next = list.slice();
          next[i] = { ...next[i], ...row };
          return next;
        });
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") refetch();
      });
    const onVisible = () => document.visibilityState === "visible" && refetch();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      supabase.removeChannel(channel);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refetch]);

  // ---- derived -------------------------------------------------------------
  const ranks = useMemo(() => {
    const m = new Map<string, number>();
    [...sims].sort(byTop).forEach((s, i) => m.set(s.id, i + 1));
    return m;
  }, [sims]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? sims.filter((s) => s.school.toLowerCase().includes(q) || (s.title ?? "").toLowerCase().includes(q))
      : sims;
    return [...list].sort(sort === "top" ? byTop : byNew);
  }, [sims, query, sort]);

  const rowRef = useFlip(shown.map((s) => s.id).join(","));

  const onAdded = (sim: Sim) => {
    setSims((list) => (list.some((x) => x.id === sim.id) ? list : [...list, sim]));
    setSubmitOpen(false);
    setQuery("");
    setSort("new");
    setFlash(sim.id);
    setTimeout(() => setFlash(null), 2400);
    requestAnimationFrame(() =>
      document.getElementById(`sim-${sim.id}`)?.scrollIntoView({ block: "center", behavior: "smooth" }),
    );
  };

  return (
    <>
      <header className="topbar">
        <div className="container flex h-16 items-center justify-between gap-4">
          <Link href="/" className="wordmark" aria-label="Campus Sims home">
            Campus Sims
          </Link>
          <nav className="flex items-center gap-2 sm:gap-4" aria-label="Account">
            {user ? (
              <button type="button" className="link-btn" onClick={signOut}>
                Sign out
              </button>
            ) : (
              <button type="button" className="link-btn" onClick={() => setAuthFor({ kind: "signin" })}>
                Sign in
              </button>
            )}
            <button type="button" className="btn btn-primary btn-sm" onClick={openSubmit}>
              Add a sim
            </button>
          </nav>
        </div>
      </header>

      <main className="container pb-24">
        <div className="intro">
          <h1>Campus sims, ranked live</h1>
          <p className="lead mt-3 text-ink-2">
            Universities rebuilt as 3D worlds you can walk in your browser. Vote for the best.
          </p>
        </div>

        <div className="toolbar">
          <label className="search">
            <SearchIcon className="text-muted" />
            <span className="visually-hidden">Filter by school</span>
            <input
              type="search"
              name="q"
              autoComplete="off"
              placeholder="Filter by school"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <div className="segmented" role="group" aria-label="Sort">
            <button type="button" aria-pressed={sort === "top"} onClick={() => setSort("top")}>
              Top
            </button>
            <button type="button" aria-pressed={sort === "new"} onClick={() => setSort("new")}>
              New
            </button>
          </div>
        </div>

        {!isConfigured && (
          <p className="notice" role="status">
            The board isn&apos;t connected to its database yet, so votes and new sims are paused.
          </p>
        )}

        {shown.length > 0 ? (
          <ol className="board" aria-label={sort === "top" ? "Sims by votes" : "Newest sims"}>
            {shown.map((sim) => (
              <SimRow
                key={sim.id}
                ref={rowRef(sim.id)}
                sim={sim}
                rank={ranks.get(sim.id) ?? 0}
                voted={voted.has(sim.id)}
                flash={flash === sim.id}
                onVote={toggleVote}
              />
            ))}
          </ol>
        ) : sims.length === 0 ? (
          <div className="empty">
            <h2>No sims on the board yet</h2>
            <p className="mt-2 text-ink-2">Built your campus in 3D? Put it first.</p>
            <button type="button" className="btn btn-secondary mt-5" onClick={openSubmit}>
              Add a sim
            </button>
          </div>
        ) : (
          <div className="empty">
            <h2>Nothing for &ldquo;{query.trim()}&rdquo;</h2>
            <p className="mt-2 text-ink-2">No school by that name yet. Know one? Add it.</p>
            <div className="mt-5 flex flex-wrap gap-3">
              <button type="button" className="btn btn-secondary" onClick={() => setQuery("")}>
                Clear filter
              </button>
              <button type="button" className="link-btn" onClick={openSubmit}>
                Add a sim
              </button>
            </div>
          </div>
        )}
      </main>

      <footer className="container footer">
        <p>
          A fan-made index of student campus sims. Each one belongs to its maker.{" "}
          <a href="https://stanfordsimulator.com" target="_blank" rel="noopener">
            Where it started
          </a>
        </p>
      </footer>

      <AuthDialog
        open={authFor !== null}
        reason={authFor?.kind === "signin" ? null : (authFor?.kind ?? null)}
        onClose={() => {
          setAuthFor(null);
          writePending(null);
        }}
        onPick={(p: Provider) => signIn(p)}
      />
      <SubmitDialog
        open={submitOpen}
        onClose={() => setSubmitOpen(false)}
        onAdded={onAdded}
        onNeedAuth={() => {
          setSubmitOpen(false);
          writePending({ kind: "submit" });
          setAuthFor({ kind: "submit" });
        }}
      />

      <div className="toast" role="status" aria-live="polite" data-show={toast ? "" : undefined}>
        {toast}
      </div>
    </>
  );
}
