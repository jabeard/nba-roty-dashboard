import type { Rookie, RookieSnapshot } from "./models.ts";

const ESPN_API = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba";
const HEADSHOT_PATTERN = /^https:\/\/a\.espncdn\.com\/i\/headshots\/nba\/players\/full\/\d+\.png$/;

export interface RosterEntry { id: string; name: string; team: string }
export type JsonGetter = (url: string) => Promise<unknown>;

export const headshotUrl = (espnId: string) =>
  `https://a.espncdn.com/i/headshots/nba/players/full/${espnId}.png`;
export const isHeadshotUrl = (value: unknown): value is string =>
  typeof value === "string" && HEADSHOT_PATTERN.test(value);

export function normalizeName(name: string): string {
  return name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[.'’-]/g, " ").replace(/\b(jr|sr|ii|iii|iv)\b/g, " ")
    .replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
}

const object = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};

export function parseRoster(payload: unknown, team: string): RosterEntry[] {
  const athletes = object(payload).athletes;
  if (!Array.isArray(athletes)) return [];
  // Some ESPN rosters group athletes under { items: [...] }.
  return athletes.flatMap((entry) => Array.isArray(object(entry).items) ? object(entry).items as unknown[] : [entry])
    .flatMap((value) => {
      const athlete = object(value);
      const id = String(athlete.id ?? "");
      const name = athlete.fullName ?? athlete.displayName;
      return /^\d+$/.test(id) && typeof name === "string" && name ? [{ id, name, team }] : [];
    });
}

export async function fetchRosters(get: JsonGetter): Promise<RosterEntry[]> {
  const listing = object(await get(`${ESPN_API}/teams`));
  const first = object(Array.isArray(listing.sports) ? listing.sports[0] : undefined);
  const league = object(Array.isArray(first.leagues) ? first.leagues[0] : undefined);
  const teams = (Array.isArray(league.teams) ? league.teams : [])
    .map((value) => object(object(value).team))
    .filter((team) => /^\d+$/.test(String(team.id ?? "")) && typeof team.displayName === "string");
  if (!teams.length) throw new Error("No NBA teams returned.");
  const results = await Promise.allSettled(teams.map(async (team) =>
    parseRoster(await get(`${ESPN_API}/teams/${team.id}/roster`), String(team.displayName))));
  return results.flatMap((result) => result.status === "fulfilled" ? result.value : []);
}

export function matchHeadshots(rookies: Rookie[], roster: RosterEntry[]): Map<string, string> {
  const byName = new Map<string, RosterEntry[]>();
  for (const entry of roster) {
    const key = normalizeName(entry.name);
    byName.set(key, [...byName.get(key) ?? [], entry]);
  }
  const matches = new Map<string, string>();
  for (const rookie of rookies) {
    const candidates = byName.get(normalizeName(rookie.name)) ?? [];
    // A wrong face is worse than initials, so ambiguous names are skipped.
    const sameTeam = candidates.filter((entry) => entry.team === rookie.team);
    const pick = candidates.length === 1 ? candidates[0] : sameTeam.length === 1 ? sameTeam[0] : undefined;
    if (pick) matches.set(rookie.id, headshotUrl(pick.id));
  }
  return matches;
}

export async function attachHeadshots(snapshot: RookieSnapshot, get: JsonGetter) {
  const matches = matchHeadshots(snapshot.rookies, await fetchRosters(get));
  const rookies: Rookie[] = snapshot.rookies.map((rookie) => {
    const next = { ...rookie };
    const photoUrl = matches.get(rookie.id);
    if (photoUrl) next.photoUrl = photoUrl;
    else delete next.photoUrl;
    return next;
  });
  return {
    snapshot: { ...snapshot, rookies },
    matched: matches.size,
    missing: rookies.filter((rookie) => !matches.has(rookie.id)).map((rookie) => rookie.name),
  };
}
