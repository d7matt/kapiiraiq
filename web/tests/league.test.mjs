import assert from "node:assert/strict";
import { test } from "node:test";
import { PREMIER, firstRound, nextRound, season, standings, suspended } from "../lib/league.ts";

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

test("admins can change the rules", () => {
  const players = [{ id: 9, team_id: 1 }];
  const yellows = [1, 2].map((match_id) => ({ match_id, player_id: 9, kind: "yellow" }));
  const games = [game(1, 1, 2, 1, 0), game(2, 1, 2, 0, 0)];
  assert.equal(suspended(players, games, yellows).length, 0);
  assert.equal(suspended(players, games, yellows, { ...PREMIER, yellow_limit: 2, yellow_ban: 2 })[0].left, 2);
  assert.equal(standings([team(1, "A"), team(2, "B")], games, { ...PREMIER, win_points: 2 })[0].points, 3);
});

test("knockouts are seeded, need a winner, and do not change the table", () => {
  assert.deepEqual(firstRound([1, 2, 3, 4, 5]), [[1, 4], [2, 3]]);
  const ties = [{ ...game(1, 1, 4, 1, 1), stage: "cup" }, { ...game(2, 2, 3, 2, 0), stage: "cup" }];
  assert.equal(nextRound(ties), null);
  assert.deepEqual(nextRound([{ ...ties[0], pen_winner: 4 }, ties[1]]), [[4, 2]]);
  assert.equal(standings([team(1, "A"), team(2, "B")], ties)[0].played, 0);
});

test("each year has its own matches and events", () => {
  const old = { ...game(1, 1, 2, 1, 0), kickoff_utc: "2026-05-01T10:00:00Z" };
  const events = [{ match_id: 1 }, { match_id: 2 }];
  const now = season([old, game(2, 1, 2, 0, 0)], events);
  assert.equal(now.year, "2027");
  assert.deepEqual(now.events, [{ match_id: 2 }]);
  assert.equal(season([old, game(2, 1, 2, 0, 0)], events, "2026").games[0].id, 1);
});
