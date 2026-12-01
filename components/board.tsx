"use client";

import type { User } from "@supabase/supabase-js";
import { Plus, Search } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { getBrowserClient } from "@/lib/supabase/client";
import { isConfigured } from "@/lib/supabase/env";
import { SIM_COLUMNS, type Sim } from "@/lib/types";
import { AuthDialog } from "./auth-dialog";
import { ROW_GRID, SimRow } from "./sim-row";
import { SubmitDialog } from "./submit-dialog";
import { useAuth, type Provider } from "./use-auth";
import { useBrainrot } from "./use-brainrot";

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
  const [live, setLive] = useState(false);
  const inFlight = useRef(new Set<string>());

  const say = useCallback((msg: string) => {
    toast.error(msg);
  }, []);

  const brainrot = useBrainrot(
    useCallback((on: boolean) => {
      if (on) toast("Brainrot mode on", { description: "Votes are aura now. Type skibidi again to touch grass" });
      else toast("Touched grass", { description: "Back to normal" });
    }, []),
  );

  // "67" in the search box: six seven
  useEffect(() => {
    if (query.trim() === "67") toast("six sevennn", { description: "it's giving mid-tier campus" });
  }, [query]);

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
        setLive(status === "SUBSCRIBED");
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
      <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between gap-4 px-4">
          <Link href="/" className="text-sm font-semibold tracking-tight" aria-label="Campus Sim Rank home">
            Campus Sim Rank
          </Link>
          <div className="flex items-center gap-1.5">
            {user ? (
              <Button type="button" variant="ghost" size="sm" onClick={signOut}>
                Sign out
              </Button>
            ) : (
              <Button type="button" variant="ghost" size="sm" onClick={() => setAuthFor({ kind: "signin" })}>
                Sign in
              </Button>
            )}
            <Button type="button" size="sm" onClick={openSubmit}>
              <Plus />
              Add a sim
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 pb-20">
        <div className="pb-6 pt-10 sm:pt-14">
          <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
            {brainrot ? "Campus sims, mogging live" : "Campus sims, ranked live"}
          </h1>
          <p className="mt-2 max-w-prose text-muted-foreground text-pretty">
            {brainrot
              ? "Ranked by aura. Farm it, then touch grass"
              : "Universities rebuilt as 3D worlds you can walk in your browser. Vote for the best"}
          </p>
        </div>

        <div className="mb-3 flex items-center gap-2">
          <div className="relative min-w-0 flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              name="q"
              autoComplete="off"
              aria-label="Filter by school"
              placeholder="Filter by school"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-9 pl-8"
            />
          </div>
          <span
            className={cn(
              "ml-auto hidden items-center gap-1.5 text-xs text-muted-foreground sm:inline-flex",
              !live && "opacity-0",
            )}
            aria-hidden={!live}
          >
            <span className="relative flex size-1.5">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-live opacity-60 motion-reduce:hidden" />
              <span className="relative inline-flex size-1.5 rounded-full bg-live" />
            </span>
            Live
          </span>
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            spacing={0}
            value={sort}
            onValueChange={(v) => v && setSort(v as Sort)}
            aria-label="Sort"
            className="ml-auto sm:ml-0"
          >
            <ToggleGroupItem value="top" className="h-9 px-3">
              Top
            </ToggleGroupItem>
            <ToggleGroupItem value="new" className="h-9 px-3">
              New
            </ToggleGroupItem>
          </ToggleGroup>
        </div>

        {!isConfigured && (
          <p className="mb-3 rounded-lg border bg-muted/40 px-3 py-2 text-sm text-muted-foreground" role="status">
            The board isn&apos;t connected to its database yet, so votes and new sims are paused
          </p>
        )}

        <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
          <div
            className={cn(ROW_GRID, "h-9 border-b bg-muted/30 text-xs font-medium text-muted-foreground")}
            aria-hidden="true"
          >
            <span>#</span>
            <span className="col-span-2">Sim</span>
            <span className="text-center">{brainrot ? "Aura" : "Votes"}</span>
            <span className="w-9 sm:w-[4.25rem]" />
          </div>

          {shown.length > 0 ? (
            <ol className="divide-y" aria-label={sort === "top" ? "Sims by votes" : "Newest sims"}>
              {shown.map((sim) => (
                <SimRow
                  key={sim.id}
                  ref={rowRef(sim.id)}
                  sim={sim}
                  rank={ranks.get(sim.id) ?? 0}
                  voted={voted.has(sim.id)}
                  flash={flash === sim.id}
                  onVote={toggleVote}
                  brainrot={brainrot}
                />
              ))}
            </ol>
          ) : (
            <div className="grid place-items-center gap-1 px-4 py-14 text-center">
              <h2 className="text-sm font-medium">
                {sims.length === 0 ? "No sims on the board yet" : `Nothing for \u201c${query.trim()}\u201d`}
              </h2>
              <p className="text-sm text-muted-foreground">
                {sims.length === 0 ? "Built your campus in 3D? Put it first" : "No school by that name yet. Know one? Add it"}
              </p>
              <div className="mt-4 flex gap-2">
                {sims.length > 0 && (
                  <Button type="button" variant="outline" size="sm" onClick={() => setQuery("")}>
                    Clear filter
                  </Button>
                )}
                <Button type="button" size="sm" onClick={openSubmit}>
                  <Plus />
                  Add a sim
                </Button>
              </div>
            </div>
          )}
        </div>

        <p className="mt-6 text-xs text-muted-foreground">
          {brainrot ? "No cap, every sim belongs to its maker. " : "A fan-made index of student campus sims. Each one belongs to its maker. "}
          <a
            href="https://stanfordsimulator.com"
            target="_blank"
            rel="noopener"
            className="underline underline-offset-2 transition-colors hover:text-foreground"
          >
            Where it started
          </a>
        </p>
      </main>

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
    </>
  );
}
