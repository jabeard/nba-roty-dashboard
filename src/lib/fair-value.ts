import { fairOdds } from "./odds.ts";
import type { RankedRookie } from "./scoring.ts";

/**
 * Judgement-based tuning, not fitted to historical races:
 * - priorGames: games of evidence at which a player's score is trusted half-way
 *   (smaller samples are pulled toward the class average).
 * - temperature: ROTY Score points that make a player e times less likely to win.
 */
export const FAIR_VALUE_MODEL = { priorGames: 15, temperature: 3 } as const;

export interface FairValue {
  id: string;
  probability: number;
  decimal: number | null;
  american: number | null;
  adjustedScore: number;
}

export function fairValueRace(
  rookies: Pick<RankedRookie, "id" | "score" | "stats">[],
  { priorGames, temperature } = FAIR_VALUE_MODEL,
): Map<string, FairValue> {
  if (!rookies.length) return new Map();
  const mean = rookies.reduce((sum, rookie) => sum + rookie.score, 0) / rookies.length;
  const adjusted = rookies.map((rookie) => {
    const games = rookie.stats.gamesPlayed;
    return { id: rookie.id, adjustedScore: mean + (rookie.score - mean) * (games / (games + priorGames)) };
  });
  const best = Math.max(...adjusted.map((player) => player.adjustedScore));
  const weights = adjusted.map((player) => Math.exp((player.adjustedScore - best) / temperature));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  return new Map(adjusted.map((player, index) => {
    const probability = weights[index] / total;
    return [player.id, { ...player, probability, ...fairOdds(probability) }];
  }));
}

export const formatAmerican = (value: number | null) =>
  value === null ? "—" : `${value > 0 ? "+" : ""}${value}`;
