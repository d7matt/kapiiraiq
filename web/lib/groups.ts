// AFCON group tables. No imports, so it can be tested on its own.
// Order: points, then between the tied teams (points, goal difference, goals),
// then all group matches (goal difference, goals). Lots are shown in name order.
export type Game = { home: string; away: string; homeGoals: number | null; awayGoals: number | null };
export type Line = { team: string; played: number; points: number; diff: number; goals: number };

export function totals(teams: string[], games: Game[]): Line[] {
  const lines = new Map(teams.map((team) => [team, { team, played: 0, points: 0, diff: 0, goals: 0 }]));
  for (const g of games) {
    const home = lines.get(g.home);
    const away = lines.get(g.away);
    if (!home || !away || g.homeGoals === null || g.awayGoals === null) continue;
    for (const [line, own, other] of [[home, g.homeGoals, g.awayGoals], [away, g.awayGoals, g.homeGoals]] as const) {
      line.played += 1;
      line.points += own > other ? 3 : own === other ? 1 : 0;
      line.diff += own - other;
      line.goals += own;
    }
  }
  return [...lines.values()];
}

const overall = (a: Line, b: Line) => b.diff - a.diff || b.goals - a.goals || a.team.localeCompare(b.team);

// Order teams level on points. If the head-to-head games split off only some of them,
// the rule starts again for those still level.
function separate(tied: Line[], games: Game[]): Line[] {
  if (tied.length < 2) return tied;
  const names = tied.map((l) => l.team);
  const between = totals(names, games.filter((g) => names.includes(g.home) && names.includes(g.away)));
  const head = new Map(between.map((l) => [l.team, l]));
  const compare = (a: Line, b: Line) => {
    const x = head.get(a.team)!;
    const y = head.get(b.team)!;
    return y.points - x.points || y.diff - x.diff || y.goals - x.goals;
  };
  const groups: Line[][] = [];
  for (const line of [...tied].sort(compare)) {
    const last = groups[groups.length - 1];
    if (last && compare(last[0], line) === 0) last.push(line);
    else groups.push([line]);
  }
  if (groups.length === 1) return [...tied].sort(overall);
  return groups.flatMap((g) => separate(g, games));
}

export function table(games: Game[]): Line[] {
  const all = totals([...new Set(games.flatMap((g) => [g.home, g.away]))], games);
  const points = [...new Set(all.map((l) => l.points))].sort((a, b) => b - a);
  return points.flatMap((p) => separate(all.filter((l) => l.points === p), games));
}

// The third-placed teams of all groups, best first. The top four advance.
export const thirds = (tables: Line[][]) =>
  tables.flatMap((t) => (t[2] ? [t[2]] : [])).sort((a, b) => b.points - a.points || overall(a, b));
