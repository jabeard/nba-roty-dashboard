"use client";

import { Fragment, useMemo, useState } from "react";
import { fairValueRace } from "@/lib/fair-value";
import { formatStat } from "@/lib/format";
import type { ScheduleContext, SeasonStats } from "@/lib/models";
import type { RankedRookie } from "@/lib/scoring";
import { PlayerAvatar } from "./icons";
import { PlayerDetail } from "./player-detail";

type SortKey = "name" | "teamCode" | "score" | "win" | keyof SeasonStats;
const TOP = 10;
const percent = (value: number) => `${(value * 100).toFixed(value < 0.1 ? 1 : 0)}%`;
const columns: { key: SortKey; label: string; title: string }[] = [
  { key: "name", label: "PLAYER", title: "Player name" },
  { key: "teamCode", label: "TEAM", title: "Team" },
  { key: "gamesPlayed", label: "GP", title: "Games played" },
  { key: "points", label: "PPG", title: "Points per game" },
  { key: "rebounds", label: "RPG", title: "Rebounds per game" },
  { key: "assists", label: "APG", title: "Assists per game" },
  { key: "score", label: "SCORE", title: "ROTY Score" },
  { key: "win", label: "WIN %", title: "Projected chance to win ROTY" },
];

const sortValue = (rookie: RankedRookie, key: SortKey, win: Map<string, number>) =>
  key === "win" ? win.get(rookie.id) ?? 0
    : key === "name" || key === "teamCode" || key === "score" ? rookie[key] : rookie.stats[key];

export function Leaderboard({
  rookies, context, scheduledGames, expandedId, onToggle,
}: {
  rookies: RankedRookie[]; context?: ScheduleContext; scheduledGames: number;
  expandedId: string | undefined; onToggle: (id: string) => void;
}) {
  const race = useMemo(() => fairValueRace(rookies, context, scheduledGames), [rookies, context, scheduledGames]);
  const win = useMemo(() => new Map([...race].map(([id, value]) => [id, value.probability])), [race]);
  const topWin = Math.max(...win.values(), 0) || 1;
  const [query, setQuery] = useState("");
  const [position, setPosition] = useState("All positions");
  const [sort, setSort] = useState<{ key: SortKey; ascending: boolean }>({ key: "score", ascending: false });
  const searching = Boolean(query.trim()) || position !== "All positions";
  const matches = rookies.filter((rookie) =>
    `${rookie.name} ${rookie.team}`.toLowerCase().includes(query.trim().toLowerCase()) &&
    (position === "All positions" || rookie.position === position),
  ).sort((a, b) => {
    const left = sortValue(a, sort.key, win);
    const right = sortValue(b, sort.key, win);
    const result = typeof left === "string" && typeof right === "string" ? left.localeCompare(right) : Number(left) - Number(right);
    return (sort.ascending ? result : -result) || a.rank - b.rank;
  });
  // Top 10 by default; searching or filtering reveals everyone who matches.
  const filtered = searching ? matches : matches.slice(0, TOP);

  function sortBy(key: SortKey) {
    setSort({ key, ascending: sort.key === key ? !sort.ascending : key === "name" || key === "teamCode" });
  }

  return (
    <div className="panel leaderboard">
      <div className="leaderboard-toolbar">
        <label className="search-field"><svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5" stroke="currentColor" strokeWidth="1.5" /><path d="m13 13 4 4" stroke="currentColor" strokeWidth="1.5" /></svg><span className="sr-only">Search rookies or teams</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search player or team…" /></label>
        <label><span className="sr-only">Filter by position</span><select value={position} onChange={(event) => setPosition(event.target.value)}>{["All positions", "Guard", "Forward", "Center"].map((value) => <option key={value}>{value}</option>)}</select></label>
      </div>
      <div className="table-scroll" role="region" aria-label="Sortable rookie leaderboard" tabIndex={0}>
        <table className="rookie-table">
          <caption className="sr-only">Rookie leaderboard. Select a player to expand stats and recent form. Column buttons change sorting.</caption>
          <thead><tr><th scope="col" className="rank-cell">#</th>{columns.map((column) => <th scope="col" key={column.key} aria-sort={sort.key === column.key ? sort.ascending ? "ascending" : "descending" : "none"}><button onClick={() => sortBy(column.key)} title={column.title} aria-label={`Sort by ${column.title}`}>{column.label}<span className={sort.key === column.key ? "sort-active" : "sort-icon"} aria-hidden="true">{sort.key === column.key ? sort.ascending ? " ↑" : " ↓" : " ↕"}</span></button></th>)}</tr></thead>
          <tbody>{filtered.map((rookie) => {
            const open = expandedId === rookie.id;
            const value = race.get(rookie.id)!;
            return <Fragment key={rookie.id}>
              <tr id={`player-${rookie.id}`} className={open ? "selected-row" : ""}>
                <td className="rank-cell"><span className={rookie.rank <= 3 ? `rank-medal rank-${rookie.rank}` : "rank-number"}>{String(rookie.rank).padStart(2, "0")}</span></td>
                <th scope="row"><button className="player-button" onClick={() => onToggle(rookie.id)} aria-expanded={open} aria-controls={`detail-${rookie.id}`}><PlayerAvatar name={rookie.name} color={rookie.color} photoUrl={rookie.photoUrl} /><span>{rookie.name}<small>{rookie.position}{rookie.injury ? ` · ${rookie.injury.status === "out" ? "OUT" : "DAY-TO-DAY"}` : ""}</small></span><span className="row-chevron" aria-hidden="true">{open ? "−" : "+"}</span></button></th>
                <td className="team-cell">{rookie.teamCode}</td>
                <td>{rookie.stats.gamesPlayed}</td>
                <td className="points-cell">{formatStat(rookie.stats.points)}</td>
                <td>{formatStat(rookie.stats.rebounds)}</td><td>{formatStat(rookie.stats.assists)}</td>
                <td><span className="score-pill">{formatStat(rookie.score)}</span></td>
                <td><div className="fair-bar"><strong>{percent(value.probability)}</strong><div className="fair-bar-track"><span style={{ width: `${Math.round((value.probability / topWin) * 1000) / 10}%` }} /></div></div></td>
              </tr>
              {open && <tr className="detail-row"><td colSpan={columns.length + 1} id={`detail-${rookie.id}`}><PlayerDetail rookie={rookie} fairValue={value} /></td></tr>}
            </Fragment>;
          })}</tbody>
        </table>
      </div>
      {!filtered.length && <div className="empty-state"><strong>{rookies.length ? "No rookies match your search" : "The rookie race hasn’t started yet"}</strong><p>{rookies.length ? "Try another name, team, or position." : "Check back when the first snapshot is available."}</p>{rookies.length > 0 && <button className="text-button" onClick={() => { setQuery(""); setPosition("All positions"); }}>Clear filters</button>}</div>}
      <div className="table-footer"><span aria-live="polite">Showing {filtered.length} of {rookies.length} rookies</span><span>{searching || rookies.length <= TOP ? "Click a player for stats and recent form" : "Top 10 shown — search or filter to see more"}</span></div>
    </div>
  );
}
