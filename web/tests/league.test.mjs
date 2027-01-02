import assert from "node:assert/strict";
import { test } from "node:test";
import { standings, suspended } from "../lib/league.ts";

const team = (id, name, points_deducted = 0) => ({ id, name, sponsor: null, points_deducted });
const game = (id, home_id, away_id, home_goals, away_goals) =>
  ({ id, home_id, away_id, home_goals, away_goals, kickoff_utc: `2027-04-0${id}T10:00:00Z`, walkover: false });

test("points, deductions and unplayed matches", () => {
  const lines = standings([team(1, "A", 3), team(2, "B")], [game(1, 1, 2, 2, 0), game(2, 2, 1, null, null)]);
  assert.deepEqual(lines.map((l) => [l.team.name, l.points, l.played]), [["A", 0, 1], ["B", 0, 1]]);
});

test("a red card suspends only until the team plays again", () => {
  const players = [{ id: 9, team_id: 1 }];
  const red = [{ match_id: 1, player_id: 9, kind: "red" }];
  assert.equal(suspended(players, [game(1, 1, 2, 0, 0)], red).length, 1);
  assert.equal(suspended(players, [game(1, 1, 2, 0, 0), game(2, 1, 2, 1, 0)], red).length, 0);
});
