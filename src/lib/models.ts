export interface SeasonStats {
  gamesPlayed: number;
  points: number;
  rebounds: number;
  assists: number;
  steals: number;
  blocks: number;
  fieldGoalPct: number;
  threePointPct: number;
  freeThrowPct: number;
}

export interface GameLog {
  date: string;
  opponent: string;
  points: number;
  rebounds: number;
  assists: number;
}

export type DefenseTier = "tough" | "soft";

export interface TierSplit { games: number; points: number }

export interface TeamContext {
  gamesPlayed: number;
  pointsFor: number;
  pointsAgainst: number;
  defense: DefenseTier;
  remaining: string[];
  remainingDates?: string[];
}

export interface ScheduleContext {
  leaguePointsAgainst: number;
  teams: Record<string, TeamContext>;
}

export interface Injury {
  status: "out" | "day-to-day";
  returnDate?: string;
  detail?: string;
}

export interface Rookie {
  id: string;
  name: string;
  team: string;
  teamCode: string;
  position: string;
  number: number | null;
  age: number | null;
  draftPick: number | null;
  color: string;
  photoUrl?: string;
  splits?: Record<DefenseTier, TierSplit>;
  injury?: Injury;
  stats: SeasonStats;
  games: GameLog[];
}

export interface RookieSnapshot {
  season: string;
  updatedAt: string;
  source: "demo" | "live" | "snapshot";
  scheduledGames: number;
  rookies: Rookie[];
  context?: ScheduleContext;
  notice?: string;
  sourceMetadata?: {
    provider: "NBA Stats" | "BALLDONTLIE";
    seasonType: "Regular Season";
    endpoints: string[];
    warnings: string[];
  };
}

export interface RookieDataProvider {
  getSnapshot(): Promise<RookieSnapshot>;
}
