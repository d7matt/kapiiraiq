import { card } from "@/lib/card";
import { League, when } from "@/lib/leagueData";
import { read } from "@/lib/preview";
import type { Game, Team } from "@/lib/league";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) return new Response("Not found", { status: 404 });
  const [game] = await read<Game & { league_id: number }>(`al_matches?select=*&id=eq.${id}`);
  if (!game || game.home_goals === null) return new Response("Not found", { status: 404 });
  const [[league], teams] = await Promise.all([
    read<League>(`al_leagues?select=*&id=eq.${game.league_id}`),
    read<Team>(`al_teams?select=*&league_id=eq.${game.league_id}`),
  ]);
  const name = (team: number) => teams.find((t) => t.id === team)?.name ?? "";
  const home = game.home_goals!;
  const away = game.away_goals!;

  return card({
    top: `${league.name} - ${when(game.kickoff_utc)}`,
    title: [name(game.home_id), `v ${name(game.away_id)}`],
    note: league.sponsor ? `Sponsored by ${league.sponsor}` : "Full time",
    boxes: [
      { label: "Home", value: String(home), strong: home > away },
      { label: "Away", value: String(away), strong: away > home },
    ],
    bottom: `kapiiraiq.vercel.app/leagues/${league.slug}`,
    logo: league.sponsor_logo, footer: "Powered by KapiiraIQ",
  });
}
