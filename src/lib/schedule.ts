import { apiDate, apiId, apiObject } from "./balldontlie.ts";
import type { ApiRow } from "./balldontlie.ts";
import type { DefenseTier, Rookie, ScheduleContext, TeamContext } from "./models.ts";

const teamId = (game: ApiRow, side: "home" | "visitor") =>
  apiId(game[`${side}_team_id`] ?? apiObject(game[`${side}_team`]).id);

function code(teams: Map<number, ApiRow>, id: number) {
  const value = teams.get(id)?.abbreviation;
  if (typeof value !== "string" || !value.trim()) throw new Error("BALLDONTLIE: unknown team in schedule.");
  return value.trim();
}

/**
 * Builds team scoring, defensive tiers and remaining opponents from a full-season
 * games listing. Postseason and unscored final games are rejected so ratings are not skewed.
 */
export function buildScheduleContext(
  games: ApiRow[], teams: Map<number, ApiRow>, today: string, scheduledGames = 82,
): ScheduleContext {
  const totals = new Map<string, { gamesPlayed: number; pointsFor: number; pointsAgainst: number; upcoming: [string, string][] }>();
  const seen = new Set<number>();
  const entry = (team: string) => {
    const value = totals.get(team) ?? { gamesPlayed: 0, pointsFor: 0, pointsAgainst: 0, upcoming: [] };
    totals.set(team, value);
    return value;
  };
  for (const game of games) {
    if (game.postseason !== false) continue;
    const id = apiId(game.id);
    if (seen.has(id)) throw new Error("games: duplicate game in schedule.");
    seen.add(id);
    const home = code(teams, teamId(game, "home"));
    const visitor = code(teams, teamId(game, "visitor"));
    if (home === visitor) throw new Error("games: a team cannot play itself.");
    const date = apiDate(game.date);
    if (game.status === "Final") {
      const homeScore = game.home_team_score;
      const visitorScore = game.visitor_team_score;
      if (typeof homeScore !== "number" || typeof visitorScore !== "number" || homeScore < 0 || visitorScore < 0) {
        throw new Error("games: final game is missing scores.");
      }
      const h = entry(home);
      const v = entry(visitor);
      h.gamesPlayed++; v.gamesPlayed++;
      h.pointsFor += homeScore; h.pointsAgainst += visitorScore;
      v.pointsFor += visitorScore; v.pointsAgainst += homeScore;
    } else if (date.slice(0, 10) >= today) {
      entry(home).upcoming.push([date, visitor]);
      entry(visitor).upcoming.push([date, home]);
    }
  }
  const played = [...totals.values()].filter((team) => team.gamesPlayed > 0);
  if (played.length < 2) throw new Error("games: not enough completed games to rate teams.");
  const against = played.map((team) => team.pointsAgainst / team.gamesPlayed).sort((a, b) => a - b);
  const median = (against[Math.floor((against.length - 1) / 2)] + against[Math.floor(against.length / 2)]) / 2;
  const league = against.reduce((sum, value) => sum + value, 0) / against.length;
  const result: Record<string, TeamContext> = {};
  for (const [team, value] of [...totals].sort(([a], [b]) => a.localeCompare(b))) {
    if (!value.gamesPlayed) continue;
    const pointsAgainst = value.pointsAgainst / value.gamesPlayed;
    result[team] = {
      gamesPlayed: value.gamesPlayed,
      pointsFor: value.pointsFor / value.gamesPlayed,
      pointsAgainst,
      defense: pointsAgainst <= median ? "tough" : "soft",
      ...(() => {
        const upcoming = value.upcoming.sort(([a], [b]) => a.localeCompare(b))
          .slice(0, Math.max(0, scheduledGames - value.gamesPlayed));
        return { remaining: upcoming.map(([, opponent]) => opponent), remainingDates: upcoming.map(([date]) => date.slice(0, 10)) };
      })(),
    };
  }
  return { leaguePointsAgainst: league, teams: result };
}

/** Points per game against tough and soft defenses, from a player's completed appearances. */
export function computeSplits(
  rows: ApiRow[], teams: Map<number, ApiRow>, context: ScheduleContext,
): Rookie["splits"] {
  const sums: Record<DefenseTier, { games: number; points: number }> = {
    tough: { games: 0, points: 0 }, soft: { games: 0, points: 0 },
  };
  for (const row of rows) {
    const game = apiObject(row.game);
    const own = apiId(apiObject(row.team).id);
    const home = teamId(game, "home");
    const visitor = teamId(game, "visitor");
    const opponent = context.teams[code(teams, own === home ? visitor : home)];
    if (!opponent || typeof row.pts !== "number") continue;
    sums[opponent.defense].games++;
    sums[opponent.defense].points += row.pts;
  }
  const split = (tier: DefenseTier) => ({
    games: sums[tier].games, points: sums[tier].games ? sums[tier].points / sums[tier].games : 0,
  });
  return { tough: split("tough"), soft: split("soft") };
}
