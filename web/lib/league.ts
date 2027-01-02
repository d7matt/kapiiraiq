// League tables and awards. No imports, so it can be tested on its own.
export type Team = { id: number; name: string; sponsor: string | null; points_deducted: number };
export type Player = { id: number; team_id: number; name: string; intake: number | null; verified: boolean };
export type Game = {
  id: number; home_id: number; away_id: number; kickoff_utc: string; pitch: string | null;
  home_goals: number | null; away_goals: number | null; walkover: boolean;
  stage?: "league" | "cup" | "plate"; round?: number | null; pen_winner?: number | null;
};
export type Event = { id: number; match_id: number; player_id: number; kind: "goal" | "yellow" | "red" | "potm" };

export type Rules = {
  win_points: number; draw_points: number; tiebreak: "goals" | "head";
  yellow_limit: number; yellow_ban: number; red_ban: number; walkover_goals: number;
};
export const PREMIER: Rules = {
  win_points: 3, draw_points: 1, tiebreak: "goals", yellow_limit: 5, yellow_ban: 1, red_ban: 1, walkover_goals: 3,
};

const played = (games: Game[]) => games.filter((g) => g.home_goals !== null && g.away_goals !== null);

// "goals": points, goal difference, goals scored, head-to-head (Premier League style).
// "head": points, head-to-head, goal difference, goals scored.
export function standings(teams: Team[], games: Game[], rules: Rules = PREMIER) {
  games = games.filter((g) => !g.stage || g.stage === "league");
  const result = (own: number, other: number) =>
    own > other ? rules.win_points : own === other ? rules.draw_points : 0;
  const lines = teams.map((team) => {
    const line = { team, played: 0, points: -team.points_deducted, diff: 0, goals: 0, clean: 0 };
    for (const g of played(games)) {
      if (g.home_id !== team.id && g.away_id !== team.id) continue;
      const home = g.home_id === team.id;
      const own = (home ? g.home_goals : g.away_goals)!;
      const other = (home ? g.away_goals : g.home_goals)!;
      line.played += 1;
      line.points += result(own, other);
      line.diff += own - other;
      line.goals += own;
      if (other === 0 && !g.walkover) line.clean += 1;
    }
    return line;
  });
  type Line = (typeof lines)[number];
  const goals = (a: Line, b: Line) => b.diff - a.diff || b.goals - a.goals;
  const level = (a: Line, b: Line) => b.points - a.points || (rules.tiebreak === "goals" ? goals(a, b) : 0);
  const headToHead = (line: Line) => {
    const tied = lines.filter((o) => o !== line && level(o, line) === 0).map((o) => o.team.id);
    return played(games).reduce((sum, g) => {
      const home = g.home_id === line.team.id && tied.includes(g.away_id);
      const away = g.away_id === line.team.id && tied.includes(g.home_id);
      if (!home && !away) return sum;
      const own = (home ? g.home_goals : g.away_goals)!;
      const other = (home ? g.away_goals : g.home_goals)!;
      return sum + result(own, other);
    }, 0);
  };
  return lines.sort(
    (a, b) => level(a, b) || headToHead(b) - headToHead(a) || goals(a, b) || a.team.name.localeCompare(b.team.name),
  );
}

export function tally(players: Player[], events: Event[], kind: Event["kind"]) {
  return players
    .map((player) => ({ player, count: events.filter((e) => e.player_id === player.id && e.kind === kind).length }))
    .filter((row) => row.count > 0)
    .sort((a, b) => b.count - a.count || a.player.name.localeCompare(b.player.name));
}

// Bans are served in the team's next played matches. Returns who still has matches to miss.
export function suspended(players: Player[], games: Game[], events: Event[], rules: Rules = PREMIER) {
  const order = played(games).sort((a, b) => a.kickoff_utc.localeCompare(b.kickoff_utc));
  return players.flatMap((player) => {
    let left = 0;
    let yellows = 0;
    for (const g of order) {
      if (g.home_id !== player.team_id && g.away_id !== player.team_id) continue;
      if (left > 0) left -= 1;
      for (const e of events) {
        if (e.match_id !== g.id || e.player_id !== player.id) continue;
        if (e.kind === "red") left += rules.red_ban;
        if (e.kind === "yellow") {
          yellows += 1;
          if (rules.yellow_limit > 0 && yellows % rules.yellow_limit === 0) left += rules.yellow_ban;
        }
      }
    }
    return left > 0 ? [{ ...player, left }] : [];
  });
}

// A season is a calendar year. Returns one season's matches and events.
export function season(games: Game[], events: Event[], asked?: string | null) {
  const years = [...new Set(games.map((g) => g.kickoff_utc.slice(0, 4)))].sort().reverse();
  const year = asked && years.includes(asked) ? asked : years[0];
  const mine = games.filter((g) => g.kickoff_utc.slice(0, 4) === year);
  const ids = new Set(mine.map((g) => g.id));
  return { year, years, games: mine, events: events.filter((e) => ids.has(e.match_id)) };
}

// Seeds in bracket order, so that the top two can only meet in the final.
export function firstRound(seeds: number[]): [number, number][] {
  const size = seeds.length >= 8 ? 8 : seeds.length >= 4 ? 4 : 0;
  const order = size === 8 ? [[0, 7], [3, 4], [1, 6], [2, 5]] : size === 4 ? [[0, 3], [1, 2]] : [];
  return order.map(([a, b]) => [seeds[a], seeds[b]]);
}

export function winner(g: Game): number | null {
  if (g.home_goals === null || g.away_goals === null) return null;
  if (g.home_goals === g.away_goals) return g.pen_winner ?? null;
  return g.home_goals > g.away_goals ? g.home_id : g.away_id;
}

// Ties of the following round, or null while any tie is undecided.
export function nextRound(ties: Game[]): [number, number][] | null {
  const through = [...ties].sort((a, b) => a.id - b.id).map(winner);
  if (through.length < 2 || through.some((t) => t === null)) return null;
  return Array.from({ length: through.length / 2 }, (_, i) => [through[i * 2]!, through[i * 2 + 1]!]);
}
