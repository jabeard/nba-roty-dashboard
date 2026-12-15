import assert from "node:assert/strict";
import { test } from "node:test";
import { parseInjuries, parseReturnDate } from "./injuries.ts";

test("return dates resolve into the season's calendar year", () => {
  assert.equal(parseReturnDate("Dec 20", "2026-27"), "2026-12-20");
  assert.equal(parseReturnDate("Feb 3", "2026-27"), "2027-02-03");
  assert.equal(parseReturnDate("2027-01-05T00:00:00Z", "2026-27"), "2027-01-05");
  assert.equal(parseReturnDate("indefinitely", "2026-27"), undefined);
});

test("injury rows map to out and day-to-day and ignore unusable rows", () => {
  const injuries = parseInjuries([
    { player: { id: 7 }, status: "Out", return_date: "Jan 4", type: "Knee", detail: "Sprain" },
    { player: { id: 8 }, status: "Day-To-Day" },
    { player: { id: 9 }, status: "Probable-ish" },
    { status: "Out" },
  ] as never, "2026-27");
  assert.deepEqual(injuries.get("7"), { status: "out", returnDate: "2027-01-04", detail: "Knee – Sprain" });
  assert.deepEqual(injuries.get("8"), { status: "day-to-day" });
  assert.equal(injuries.size, 2);
});
