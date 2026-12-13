import assert from "node:assert/strict";
import { test } from "node:test";
import { attachHeadshots, headshotUrl, isHeadshotUrl, matchHeadshots, normalizeName } from "./headshots.ts";
import type { Rookie, RookieSnapshot } from "./models.ts";
import { validateSnapshot } from "./snapshot.ts";

const rookie = (id: string, name: string, team = "San Antonio Spurs") => ({ id, name, team } as Rookie);

test("name matching ignores accents, punctuation and suffixes", () => {
  assert.equal(normalizeName("Nikola Jokić Jr."), "nikola jokic");
  assert.equal(normalizeName("Ron Holland II"), normalizeName("Ron Holland"));
  assert.equal(normalizeName("Ja'Kobe Walter"), normalizeName("Ja-Kobe Walter"));
});

test("headshots match by name, use team to break ties, and skip ambiguity", () => {
  const roster = [
    { id: "1", name: "Ron Holland", team: "Detroit Pistons" },
    { id: "2", name: "Jalen Williams", team: "Oklahoma City Thunder" },
    { id: "3", name: "Jalen Williams", team: "Phoenix Suns" },
  ];
  const matches = matchHeadshots([
    rookie("10", "Ron Holland II", "Detroit Pistons"),
    rookie("11", "Jalen Williams", "Phoenix Suns"),
    rookie("12", "Jalen Williams", "Utah Jazz"),
    rookie("13", "Unknown Player"),
  ], roster);
  assert.deepEqual([...matches], [["10", headshotUrl("1")], ["11", headshotUrl("3")]]);
});

test("attachHeadshots reads ESPN teams and rosters, tolerates failed rosters, and keeps the snapshot valid", async () => {
  const base = {
    season: "2026-27", updatedAt: "2026-12-13T20:49:59.890Z", source: "snapshot", scheduledGames: 82,
    sourceMetadata: { provider: "BALLDONTLIE", seasonType: "Regular Season", endpoints: ["/nba/v1/stats"], warnings: [] },
    rookies: [{
      id: "5", name: "Test Rookie", team: "Test Team", teamCode: "TST", position: "Guard", number: 1, age: null,
      draftPick: null, color: "#a5b4c6",
      stats: { gamesPlayed: 1, points: 10, rebounds: 1, assists: 1, steals: 0, blocks: 0, fieldGoalPct: .5, threePointPct: .3, freeThrowPct: .8 },
      games: [{ date: "2026-11-01T00:00:00.000Z", opponent: "vs. ABC", points: 10, rebounds: 1, assists: 1 }],
    }],
  } as unknown as RookieSnapshot;
  const get = async (url: string) => {
    if (url.endsWith("/teams")) {
      return { sports: [{ leagues: [{ teams: [
        { team: { id: "1", displayName: "Test Team" } }, { team: { id: "2", displayName: "Broken Team" } },
      ] }] }] };
    }
    if (url.endsWith("/teams/1/roster")) return { athletes: [{ items: [{ id: 99, fullName: "Test Rookie" }] }] };
    throw new Error("boom");
  };
  const result = await attachHeadshots(base, get);
  assert.equal(result.matched, 1);
  assert.equal(result.snapshot.rookies[0].photoUrl, headshotUrl("99"));
  validateSnapshot(result.snapshot);
  await assert.rejects(attachHeadshots(base, async () => ({})), /No NBA teams/);
  assert.equal(isHeadshotUrl("https://evil.example/i/headshots/nba/players/full/1.png"), false);
  assert.throws(() => validateSnapshot({
    ...result.snapshot, rookies: [{ ...result.snapshot.rookies[0], photoUrl: "https://evil.example/x.png" }],
  }), /photoUrl/);
});
