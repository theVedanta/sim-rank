"use client";

import { ChevronUp, Play } from "lucide-react";
import { memo, useState, type Ref } from "react";
import { Button } from "@/components/ui/button";
import type { Sim } from "@/lib/types";
import { cn } from "@/lib/utils";

export const ROW_GRID =
  "grid grid-cols-[1.5rem_2rem_minmax(0,1fr)_auto_auto] items-center gap-3 px-3 sm:grid-cols-[2rem_2rem_minmax(0,1fr)_auto_auto] sm:px-4";

function host(url: string) {
  try {
    const u = new URL(url);
    return (u.hostname.replace(/^www\./, "") + u.pathname).replace(/\/$/, "");
  } catch {
    return url;
  }
}

function initials(school: string) {
  const words = school.replace(/[^\p{L}\p{N} ]/gu, "").split(/\s+/).filter(Boolean);
  if (words.length === 1) return words[0].slice(0, 3);
  return words
    .filter((w) => !/^(of|the|at|and)$/i.test(w))
    .map((w) => w[0])
    .join("")
    .slice(0, 3);
}

function Logo({ sim, eager }: { sim: Sim; eager: boolean }) {
  const [broken, setBroken] = useState(false);
  const src = sim.school_domain
    ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(sim.school_domain)}&sz=128`
    : null;
  return (
    <div
      className={cn(
        "grid size-8 place-items-center overflow-hidden rounded-lg ring-1 ring-foreground/10",
        src && !broken ? "bg-white" : "bg-muted",
      )}
      aria-hidden="true"
    >
      {src && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element -- third-party icon, tiny and pre-sized
        <img
          src={src}
          alt=""
          width={32}
          height={32}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setBroken(true)}
          className="size-full object-contain"
        />
      ) : (
        <span className="text-[10px] font-semibold text-muted-foreground">{initials(sim.school)}</span>
      )}
    </div>
  );
}

export const SimRow = memo(function SimRow({
  sim,
  rank,
  voted,
  flash,
  onVote,
  brainrot = false,
  ref,
}: {
  sim: Sim;
  rank: number;
  voted: boolean;
  flash: boolean;
  onVote: (id: string) => void;
  brainrot?: boolean;
  ref?: Ref<HTMLLIElement>;
}) {
  const subtitle = sim.title && sim.title !== sim.school ? sim.title : host(sim.url);
  return (
    <li
      ref={ref}
      id={`sim-${sim.id}`}
      className={cn(
        ROW_GRID,
        "relative h-14 bg-card transition-colors hover:bg-muted/40",
        flash && "animate-in fade-in bg-brand/10 duration-700",
      )}
    >
      <span
        className={cn(
          "num text-sm font-medium",
          rank <= 3 ? "text-foreground" : "text-muted-foreground",
        )}
        aria-label={`Rank ${rank}`}
      >
        {brainrot && rank === 1 ? "W" : rank}
      </span>
      <Logo sim={sim} eager={rank <= 12} />
      <div className="min-w-0">
        <h2 className="truncate text-sm font-medium leading-5">{sim.school}</h2>
        <p className="flex min-w-0 items-center gap-2 text-xs leading-4 text-muted-foreground">
          <span className="truncate">{subtitle}</span>
          {sim.creator_handle && (
            <a
              className="shrink-0 text-foreground/70 transition-colors hover:text-foreground hover:underline"
              href={`https://x.com/${sim.creator_handle}`}
              target="_blank"
              rel="noopener"
            >
              @{sim.creator_handle}
            </a>
          )}
        </p>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        aria-pressed={voted}
        aria-label={`${voted ? "Remove your vote for" : "Vote for"} ${sim.school}. ${sim.score} ${sim.score === 1 ? "vote" : "votes"}`}
        onClick={() => onVote(sim.id)}
        className={cn(
          "num h-8 min-w-14 gap-1 px-2 transition-[color,background-color,border-color,transform] active:scale-95",
          voted &&
            "border-brand bg-brand text-brand-foreground hover:bg-brand/90 hover:text-brand-foreground dark:border-brand dark:bg-brand dark:hover:bg-brand/90",
        )}
      >
        <ChevronUp className="size-4" strokeWidth={2.25} />
        {brainrot ? `${sim.score * 67}` : sim.score}
      </Button>
      <Button asChild size="sm" variant="secondary" className="h-8 px-2.5 sm:px-3">
        <a href={sim.url} target="_blank" rel="noopener" aria-label={`Play ${sim.school} (opens in a new tab)`}>
          <Play className="size-3.5 fill-current" />
          <span className="hidden sm:inline">{brainrot ? "Lock in" : "Play"}</span>
        </a>
      </Button>
    </li>
  );
});
