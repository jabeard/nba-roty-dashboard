"use client";

import { useMemo, useState } from "react";
import { fairValueRace, formatAmerican } from "@/lib/fair-value";
import type { ScheduleContext } from "@/lib/models";
import type { RankedRookie } from "@/lib/scoring";
import { PlayerAvatar } from "./icons";

const TOP = 10;
const percent = (value: number) => `${(value * 100).toFixed(value < 0.1 ? 1 : 0)}%`;

export function FairValueTable({ rookies, context, scheduledGames, onSelect }: {
  rookies: RankedRookie[]; context?: ScheduleContext; scheduledGames: number; onSelect: (id: string) => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const race = useMemo(() => fairValueRace(rookies, context, scheduledGames), [rookies, context, scheduledGames]);
  const rows = rookies.map((rookie) => ({ rookie, value: race.get(rookie.id)! }))
    .sort((a, b) => b.value.probability - a.value.probability);
  const visible = showAll ? rows : rows.slice(0, TOP);
  const top = rows[0]?.value.probability ?? 1;
  return (
    <section id="fair-value" className="panel fair-value" aria-labelledby="fair-value-heading">
      <div className="section-heading"><div><span className="section-line" /><h2 id="fair-value-heading">Fair value to win ROTY</h2></div><span className="quiet-label">PROJECTED WIN CHANCE &amp; FAIR ODDS</span></div>
      <div className="fair-table-scroll">
        <table className="fair-table">
          <thead><tr><th className="fair-rank" scope="col">#</th><th scope="col">PLAYER</th><th scope="col">WIN CHANCE</th><th className="fair-num" scope="col">FAIR ODDS</th><th className="fair-num" scope="col">DECIMAL</th><th className="fair-num" scope="col">ROTY SCORE</th>{context && <><th className="fair-num" scope="col">PROJ. GP</th><th className="fair-num" scope="col">PROJ. SCORE</th></>}</tr></thead>
          <tbody>{visible.map(({ rookie, value }, index) => <tr key={rookie.id}>
            <td className="fair-rank">{index + 1}</td>
            <th scope="row"><button className="fair-player" onClick={() => onSelect(rookie.id)} aria-controls="player-detail"><PlayerAvatar name={rookie.name} color={rookie.color} photoUrl={rookie.photoUrl} /><span><strong>{rookie.name}</strong><small>{rookie.teamCode} · {rookie.position}{rookie.injury ? ` · ${rookie.injury.status === "out" ? "OUT" : "DAY-TO-DAY"}` : ""}</small></span></button></th>
            <td><div className="fair-bar"><strong>{percent(value.probability)}</strong><div className="fair-bar-track"><span style={{ width: `${Math.round((value.probability / top) * 1000) / 10}%` }} /></div></div></td>
            <td className="fair-num">{formatAmerican(value.american)}</td>
            <td className="fair-num">{value.decimal?.toFixed(2) ?? "—"}</td>
            <td className="fair-num">{rookie.score.toFixed(1)}</td>
            {context && <><td className="fair-num">{value.projectedGames === null ? "—" : Math.round(value.projectedGames)}</td><td className="fair-num">{value.projectedScore.toFixed(1)}</td></>}
          </tr>)}</tbody>
        </table>
      </div>
      {rows.length > TOP && <button className="outline-button fair-more" onClick={() => setShowAll((value) => !value)}>{showAll ? "Show top 10" : `Show all ${rows.length}`}</button>}
    </section>
  );
}
