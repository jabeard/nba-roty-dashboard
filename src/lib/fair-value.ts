import { fairOdds } from "./odds.ts";
import type { DefenseTier, ScheduleContext } from "./models.ts";
import { computeRotyScore } from "./scoring.ts";
import type { RankedRookie } from "./scoring.ts";

/**
 * Judgement-based tuning, not fitted to historical races:
 * - priorGames: games at which a player's score is trusted half-way
 *   (smaller samples are pulled toward the class average).
 * - availabilityPrior / availabilityPriorGames: expected share of team games a
 *   rookie plays, blended with what he has actually played so far.
 * - tierPriorGames: games at which a player's own results against tough or soft
 *   defenses are trusted half-way versus the league-wide expectation.
 * - injury: games expected to be missed when a player is out with no usable return
 *   date, and for a day-to-day designation. Dated returns use the schedule instead.
 * - temperature: ROTY Score spread of the softmax; wide early in the season and
 *   narrower as fewer games remain.
 */
export const FAIR_VALUE_MODEL = {
  priorGames: 15,
  availabilityPrior: 0.9,
  availabilityPriorGames: 10,
  tierPriorGames: 8,
  undatedOutGames: 15,
  dayToDayGames: 1,
  baseTemperature: 1.5,
  remainingTemperature: 5,
  fallbackTemperature: 3,
} as const;

export interface FairValue {
  id: string;
  probability: number;
  decimal: number | null;
  american: number | null;
  adjustedScore: number;
  projectedScore: number;
  projectedGames: number | null;
  remainingGames: number | null;
}

type Candidate = Pick<RankedRookie, "id" | "score" | "stats" | "teamCode" | "splits"> & Partial<Pick<RankedRookie, "injury">>;

function tierFactors(context: ScheduleContext): Record<DefenseTier, number> {
  const mean = (tier: DefenseTier) => {
    const teams = Object.values(context.teams).filter((team) => team.defense === tier);
    return teams.length ? teams.reduce((sum, team) => sum + team.pointsAgainst, 0) / teams.length : context.leaguePointsAgainst;
  };
  return { tough: mean("tough") / context.leaguePointsAgainst, soft: mean("soft") / context.leaguePointsAgainst };
}

export function projectRookie(
  rookie: Candidate, context: ScheduleContext | undefined, scheduledGames: number, model = FAIR_VALUE_MODEL,
) {
  const team = context?.teams[rookie.teamCode];
  if (!context || !team) return { score: rookie.score, games: null, remaining: null, remainingShare: null };
  const { stats } = rookie;
  const scheduled = team.remaining.slice(0, Math.max(0, scheduledGames - team.gamesPlayed));
  const { injury } = rookie;
  let missed = 0;
  if (injury?.status === "day-to-day") missed = model.dayToDayGames;
  else if (injury?.status === "out") {
    const dates = team.remainingDates?.slice(0, scheduled.length);
    const back = injury.returnDate;
    missed = back && dates ? dates.filter((date) => date < back).length : model.undatedOutGames;
  }
  missed = Math.min(missed, scheduled.length);
  // Games lost to injury come off the front of the schedule; the rest are played at the normal rate.
  const remaining = scheduled.slice(missed);
  const rate = Math.min(1, (stats.gamesPlayed + model.availabilityPrior * model.availabilityPriorGames) /
    (team.gamesPlayed + model.availabilityPriorGames));
  const remainingGames = remaining.length * rate;
  const factors = tierFactors(context);
  const blended = (tier: DefenseTier) => {
    const split = rookie.splits?.[tier];
    const prior = stats.points * factors[tier];
    return split ? (split.games * split.points + model.tierPriorGames * prior) / (split.games + model.tierPriorGames) : prior;
  };
  const tiers = remaining.map((opponent) => context.teams[opponent]?.defense).filter((tier): tier is DefenseTier => Boolean(tier));
  const remainingPoints = tiers.length
    ? tiers.reduce((sum, tier) => sum + blended(tier), 0) / tiers.length : stats.points;
  const games = stats.gamesPlayed + remainingGames;
  const projected = {
    ...stats, gamesPlayed: games,
    points: games > 0 ? (stats.gamesPlayed * stats.points + remainingGames * remainingPoints) / games : stats.points,
  };
  return {
    score: computeRotyScore(projected, scheduledGames), games, remaining: remainingGames,
    remainingShare: scheduled.length / scheduledGames,
  };
}

export function fairValueRace(
  rookies: Candidate[], context?: ScheduleContext, scheduledGames = 82, model = FAIR_VALUE_MODEL,
): Map<string, FairValue> {
  if (!rookies.length) return new Map();
  const projections = rookies.map((rookie) => ({ rookie, ...projectRookie(rookie, context, scheduledGames, model) }));
  const mean = projections.reduce((sum, item) => sum + item.score, 0) / projections.length;
  const adjusted = projections.map((item) => {
    const games = item.rookie.stats.gamesPlayed;
    return { ...item, adjustedScore: mean + (item.score - mean) * (games / (games + model.priorGames)) };
  });
  const shares = projections.flatMap((item) => item.remainingShare === null ? [] : [item.remainingShare]);
  const temperature = shares.length
    ? model.baseTemperature + model.remainingTemperature * (shares.reduce((sum, value) => sum + value, 0) / shares.length)
    : model.fallbackTemperature;
  const best = Math.max(...adjusted.map((player) => player.adjustedScore));
  const weights = adjusted.map((player) => Math.exp((player.adjustedScore - best) / temperature));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  return new Map(adjusted.map((player, index) => {
    const probability = weights[index] / total;
    return [player.rookie.id, {
      id: player.rookie.id, probability, ...fairOdds(probability), adjustedScore: player.adjustedScore,
      projectedScore: player.score, projectedGames: player.games, remainingGames: player.remaining,
    }];
  }));
}

export const formatAmerican = (value: number | null) =>
  value === null ? "—" : `${value > 0 ? "+" : ""}${value}`;
