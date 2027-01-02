// League tables and awards. No imports, so it can be tested on its own.
export type Team = { id: number; name: string; sponsor: string | null; points_deducted: number };
export type Player = { id: number; team_id: number; name: string; intake: number | null; verified: boolean };
export type Game = {
  id: number; home_id: number; away_id: number; kickoff_utc: string; pitch: string | null;
  home_goals: number | null; away_goals: number | null; walkover: boolean;
};
export type Event = { id: number; match_id: number; player_id: number; kind: "goal" | "yellow" | "red" | "potm" };

const played = (games: Game[]) => games.filter((g) => g.home_goals !== null && g.away_goals !== null);

// Points, goal difference, goals scored, then head-to-head points.
export function standings(teams: Team[], games: Game[]) {
  const lines = teams.map((team) => {
    const line = { team, played: 0, points: -team.points_deducted, diff: 0, goals: 0, clean: 0 };
    for (const g of played(games)) {
      if (g.home_id !== team.id && g.away_id !== team.id) continue;
      const home = g.home_id === team.id;
      const own = (home ? g.home_goals : g.away_goals)!;
      const other = (home ? g.away_goals : g.home_goals)!;
      line.played += 1;
      line.points += own > other ? 3 : own === other ? 1 : 0;
      line.diff += own - other;
      line.goals += own;
      if (other === 0 && !g.walkover) line.clean += 1;
    }
    return line;
  });
  type Line = (typeof lines)[number];
  const level = (a: Line, b: Line) => b.points - a.points || b.diff - a.diff || b.goals - a.goals;
  const headToHead = (line: Line) => {
    const tied = lines.filter((o) => o !== line && level(o, line) === 0).map((o) => o.team.id);
    return played(games).reduce((sum, g) => {
      const home = g.home_id === line.team.id && tied.includes(g.away_id);
      const away = g.away_id === line.team.id && tied.includes(g.home_id);
      if (!home && !away) return sum;
      const own = (home ? g.home_goals : g.away_goals)!;
      const other = (home ? g.away_goals : g.home_goals)!;
      return sum + (own > other ? 3 : own === other ? 1 : 0);
    }, 0);
  };
  return lines.sort((a, b) => level(a, b) || headToHead(b) - headToHead(a) || a.team.name.localeCompare(b.team.name));
}

export function tally(players: Player[], events: Event[], kind: Event["kind"]) {
  return players
    .map((player) => ({ player, count: events.filter((e) => e.player_id === player.id && e.kind === kind).length }))
    .filter((row) => row.count > 0)
    .sort((a, b) => b.count - a.count || a.player.name.localeCompare(b.player.name));
}

// A red card in a team's latest played match suspends the player for the next one.
export function suspended(players: Player[], games: Game[], events: Event[]) {
  const newest = played(games).sort((a, b) => b.kickoff_utc.localeCompare(a.kickoff_utc));
  return players.filter((p) => {
    const last = newest.find((g) => g.home_id === p.team_id || g.away_id === p.team_id);
    return !!last && events.some((e) => e.kind === "red" && e.player_id === p.id && e.match_id === last.id);
  });
}
