import assert from "node:assert/strict";
import { test } from "node:test";
import { buildScheduleContext, computeSplits } from "./schedule.ts";

const teams = new Map<number, Record<string, unknown>>([
  [1, { abbreviation: "AAA" }], [2, { abbreviation: "BBB" }], [3, { abbreviation: "CCC" }],
]);
const game = (id: number, home: number, visitor: number, date: string, scores?: [number, number]) => ({
  id, postseason: false, date, status: scores ? "Final" : "7:00 PM ET",
  home_team_id: home, visitor_team_id: visitor,
  home_team_score: scores?.[0] ?? 0, visitor_team_score: scores?.[1] ?? 0,
});

const games = [
  game(1, 1, 2, "2026-11-01", [100, 90]), game(2, 3, 1, "2026-11-03", [110, 120]),
  game(3, 2, 3, "2026-11-05", [95, 105]), game(4, 1, 3, "2026-12-01"), game(5, 2, 1, "2026-11-20"),
];

test("schedule context rates defenses and lists remaining opponents in date order", () => {
  const context = buildScheduleContext(games, teams as never, "2026-11-10");
  assert.equal(context.teams.AAA.gamesPlayed, 2);
  assert.equal(context.teams.AAA.pointsAgainst, 100);
  assert.deepEqual(context.teams.AAA.remaining, ["BBB", "CCC"]);
  assert.equal(context.teams.BBB.defense, "tough");
  assert.equal(context.teams.CCC.defense, "soft");
});

test("schedule context caps remaining games and rejects bad feeds", () => {
  assert.equal(buildScheduleContext(games, teams as never, "2026-11-10", 3).teams.AAA.remaining.length, 1);
  assert.throws(() => buildScheduleContext([...games, games[0]], teams as never, "2026-11-10"), /duplicate/);
  assert.throws(() => buildScheduleContext([{ ...games[0], home_team_score: undefined }], teams as never, "2026-11-10"), /scores/);
});

test("splits average a rookie's points by opponent defense tier", () => {
  const context = buildScheduleContext(games, teams as never, "2026-11-10");
  const row = (gameRow: ReturnType<typeof game>, pts: number) => ({ game: gameRow, team: { id: 1 }, pts });
  const splits = computeSplits([row(games[0], 20), row(games[1], 10)] as never, teams as never, context)!;
  assert.equal(splits[context.teams.BBB.defense].points, 20);
  assert.equal(splits[context.teams.CCC.defense].points, 10);
});
