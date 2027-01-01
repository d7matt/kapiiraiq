import assert from "node:assert/strict";
import { test } from "node:test";
import { average, brier, calibration, hit, markets, summary } from "../lib/record.ts";

const game = (day, homeGoals, awayGoals, competition = "PL") => ({
  kickoff: `2026-12-${day}T15:00:00Z`, competition, homeGoals, awayGoals,
});
const published = (match, pHome, pDraw, pAway) => ({
  ...match, pHome, pDraw, pAway, pOver15: null, pOver25: 0.6, pOver35: 0.3, pBtts: 0.5,
});
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

test("average uses only earlier matches of the same competition", () => {
  const all = [game("01", 2, 0), game("02", 0, 1, "SA"), game("10", 0, 3), game("20", 0, 3)];
  assert.deepEqual(average(all, game("10", 0, 3)), [2 / 4, 1 / 4, 1 / 4]);
  assert.deepEqual(average([], game("10", 0, 0)), [1 / 3, 1 / 3, 1 / 3]);
});

test("brier and hit", () => {
  near(brier([0.5, 0.3, 0.2], 0), 0.38);
  assert.equal(hit(published(game("01", 2, 0), 0.5, 0.3, 0.2)), true);
  assert.equal(hit(published(game("01", 1, 1), 0.5, 0.3, 0.2)), false);
});

test("summary, markets and calibration", () => {
  const rows = [published(game("10", 2, 2), 0.5, 0.3, 0.2)];
  const s = summary(rows, rows);
  assert.equal(s.hits, 0);
  near(s.expectedHits, 0.5);
  near(s.baseBrier, brier([1 / 3, 1 / 3, 1 / 3], 1));
  const found = markets(rows, rows);
  assert.equal(found.find((m) => m.label === "Over 1.5 goals").count, 0);
  near(found.find((m) => m.label === "Over 2.5 goals").brier, 0.16);
  assert.deepEqual(calibration(rows).map((b) => b.count), [0, 2, 1, 0, 0]);
});
