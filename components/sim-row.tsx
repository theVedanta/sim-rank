"use client";

import { memo, useState, type Ref } from "react";
import type { Sim } from "@/lib/types";
import { PlayIcon, UpIcon } from "./icons";

function host(url: string) {
  try {
    const u = new URL(url);
    return (u.hostname.replace(/^www\./, "") + u.pathname).replace(/\/$/, "");
  } catch {
    return url;
  }
}

function Thumb({ sim, eager }: { sim: Sim; eager: boolean }) {
  const [broken, setBroken] = useState(false);
  return (
    <div className="thumb" aria-hidden="true">
      {sim.og_image && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element -- arbitrary user-submitted hosts
        <img
          src={sim.og_image}
          alt=""
          width={192}
          height={108}
          loading={eager ? "eager" : "lazy"}
          fetchPriority={eager ? "high" : "auto"}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setBroken(true)}
        />
      ) : (
        <span className="thumb-name">{sim.school}</span>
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
  ref,
}: {
  sim: Sim;
  rank: number;
  voted: boolean;
  flash: boolean;
  onVote: (id: string) => void;
  ref?: Ref<HTMLLIElement>;
}) {
  const label = `${sim.school}${sim.title && sim.title !== sim.school ? `, ${sim.title}` : ""}`;
  return (
    <li ref={ref} id={`sim-${sim.id}`} className="row" data-flash={flash ? "" : undefined}>
      <span className="rank num" aria-label={`Rank ${rank}`}>
        {rank}
      </span>
      <Thumb sim={sim} eager={rank <= 3} />
      <div className="meta">
        <h2 className="school">{sim.school}</h2>
        <p className="sub">
          <span className="truncate">{sim.title && sim.title !== sim.school ? sim.title : host(sim.url)}</span>
          {sim.creator_handle && (
            <a
              className="handle"
              href={`https://x.com/${sim.creator_handle}`}
              target="_blank"
              rel="noopener"
            >
              @{sim.creator_handle}
            </a>
          )}
        </p>
      </div>
      <div className="actions">
        <button
          type="button"
          className="vote"
          aria-pressed={voted}
          aria-label={`${voted ? "Remove your vote for" : "Vote for"} ${sim.school}. ${sim.score} ${sim.score === 1 ? "vote" : "votes"}`}
          onClick={() => onVote(sim.id)}
        >
          <UpIcon />
          <span className="num">{sim.score}</span>
        </button>
        <a
          className="btn btn-secondary play"
          href={sim.url}
          target="_blank"
          rel="noopener"
          aria-label={`Play ${label} (opens in a new tab)`}
        >
          <PlayIcon />
          Play
        </a>
      </div>
    </li>
  );
});
