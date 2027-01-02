import assert from "node:assert/strict";
import { test } from "node:test";
import { table, thirds } from "../lib/groups.ts";

const g = (home, homeGoals, awayGoals, away) => ({ home, away, homeGoals, awayGoals });
const order = (games) => table(games).map((l) => l.team).join("");

test("head-to-head beats a better goal difference", () => {
  assert.equal(order([g("A", 1, 0, "B"), g("B", 5, 0, "C"), g("C", 0, 0, "A")]).slice(0, 2), "AB");
});

test("three-way tie restarts for the teams still level", () => {
  // A, B and C each have 6 points. A has the best head-to-head difference; B beat C.
  const games = [g("A", 3, 0, "B"), g("B", 1, 0, "C"), g("C", 1, 0, "A"),
    g("A", 1, 0, "D"), g("B", 1, 0, "D"), g("C", 3, 0, "D")];
  assert.equal(order(games), "ACBD");
});

test("unplayed games count nothing, and thirds are ranked", () => {
  assert.equal(table([g("A", null, null, "B")])[0].played, 0);
  const line = (team, points) => ({ team, points, diff: 0, goals: 0, played: 3 });
  assert.equal(thirds([[line("a", 9), line("b", 6), line("c", 2)], [line("d", 9), line("e", 6), line("f", 4)]])[0].team, "f");
});
