import assert from "node:assert/strict";
import { test } from "node:test";
import type { ScheduleContext } from "./models.ts";
import { fairValueRace, formatAmerican } from "./fair-value.ts";

const player = (id: string, score: number, gamesPlayed: number) =>
  ({ id, score, teamCode: "NONE", stats: { gamesPlayed } as never });

test("fair value probabilities cover the whole field and rank by adjusted score", () => {
  const race = fairValueRace([player("a", 70, 30), player("b", 60, 30), player("c", 40, 30), player("d", 20, 30)]);
  const total = [...race.values()].reduce((sum, value) => sum + value.probability, 0);
  assert.ok(Math.abs(total - 1) < 1e-12);
  assert.ok(race.get("a")!.probability > race.get("b")!.probability);
  assert.ok(race.get("b")!.probability > race.get("c")!.probability);
  const leader = race.get("a")!;
  assert.ok(Math.abs(leader.decimal! - 1 / leader.probability) < 1e-9);
  assert.ok(leader.american! < 0);
  assert.ok(race.get("d")!.american! > 0);
});

test("small samples are shrunk toward the class average", () => {
  const veteranLike = fairValueRace([player("full", 60, 40), player("hot", 60, 3), player("x", 30, 40), player("y", 30, 40)]);
  assert.ok(veteranLike.get("full")!.probability > veteranLike.get("hot")!.probability);
});

test("empty fields and price formatting", () => {
  assert.equal(fairValueRace([]).size, 0);
  assert.equal(formatAmerican(250), "+250");
  assert.equal(formatAmerican(-150), "-150");
  assert.equal(formatAmerican(null), "—");
});

test("projection credits remaining games and opponent strength", () => {
  const team = (defense: "tough" | "soft", remaining: string[], pointsAgainst: number) =>
    ({ gamesPlayed: 40, pointsFor: 110, pointsAgainst, defense, remaining });
  const context: ScheduleContext = {
    leaguePointsAgainst: 110,
    teams: {
      AAA: team("soft", ["TOU", "TOU"], 114), BBB: team("soft", ["SOF", "SOF", "SOF", "SOF"], 114),
      TOU: team("tough", [], 106), SOF: team("soft", [], 114),
    },
  };
  const stats = { gamesPlayed: 40, points: 20, minutes: 30 } as never;
  const mk = (id: string, teamCode: string) => ({ id, teamCode, score: 50, stats });
  const race = fairValueRace([mk("few", "AAA"), mk("many", "BBB")] as never, context, 82);
  assert.ok(race.get("many")!.projectedGames! > race.get("few")!.projectedGames!);
  assert.ok(race.get("many")!.probability > race.get("few")!.probability);
});

test("injuries remove games from the front of the remaining schedule", () => {
  const dates = ["2026-12-20", "2026-12-22", "2026-12-24", "2026-12-26"];
  const context: ScheduleContext = {
    leaguePointsAgainst: 110,
    teams: { AAA: { gamesPlayed: 40, pointsFor: 110, pointsAgainst: 110, defense: "soft", remaining: ["AAA", "AAA", "AAA", "AAA"], remainingDates: dates } },
  };
  const base = { id: "p", teamCode: "AAA", score: 50, stats: { gamesPlayed: 40, points: 20, minutes: 30 } as never };
  const games = (injury?: { status: "out" | "day-to-day"; returnDate?: string }) =>
    fairValueRace([{ ...base, injury }] as never, context, 82).get("p")!.remainingGames!;
  const healthy = games();
  assert.ok(games({ status: "out", returnDate: "2026-12-24" }) < healthy);
  assert.ok(Math.abs(games({ status: "out", returnDate: "2026-12-24" }) - healthy / 2) < 1e-9);
  assert.equal(games({ status: "out" }), 0);
  assert.ok(games({ status: "day-to-day" }) < healthy);
  assert.equal(games({ status: "out", returnDate: "2027-01-30" }), 0);
});
