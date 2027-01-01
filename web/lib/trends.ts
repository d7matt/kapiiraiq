// Plain sentences about a team's recent league games. Games are oldest first.
export type Game = { own: number; other: number };

function run(games: Game[], keep: (g: Game) => boolean) {
  let count = 0;
  while (count < games.length && keep(games[games.length - 1 - count])) count += 1;
  return count;
}

export function trends(name: string, games: Game[]): string[] {
  const lines: string[] = [];
  const won = run(games, (g) => g.own > g.other);
  const unbeaten = run(games, (g) => g.own >= g.other);
  const winless = run(games, (g) => g.own <= g.other);
  const scoring = run(games, (g) => g.own > 0);
  if (won >= 3) lines.push(`${name} have won their last ${won}.`);
  else if (unbeaten >= 3) lines.push(`${name} are unbeaten in their last ${unbeaten}.`);
  else if (winless >= 3) lines.push(`${name} have not won in their last ${winless}.`);
  if (scoring >= 5) lines.push(`${name} have scored in each of their last ${scoring}.`);
  const last = games.slice(-5);
  if (last.length === 5) {
    const clean = last.filter((g) => g.other === 0).length;
    const high = last.filter((g) => g.own + g.other > 2).length;
    if (clean >= 2) lines.push(`${name} kept ${clean} clean sheets in their last 5.`);
    if (high >= 3) lines.push(`${high} of ${name}'s last 5 games had 3 or more goals.`);
  }
  return lines;
}
