import { card } from "@/lib/card";
import type { Event, Player, Team } from "@/lib/league";
import { League } from "@/lib/leagueData";
import { read } from "@/lib/preview";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) return new Response("Not found", { status: 404 });
  const [event] = await read<Event & { league_id: number }>(`al_events?select=*&id=eq.${id}&kind=eq.potm`);
  if (!event) return new Response("Not found", { status: 404 });
  const [[league], [player]] = await Promise.all([
    read<League>(`al_leagues?select=*&id=eq.${event.league_id}`),
    read<Player>(`al_players?select=*&id=eq.${event.player_id}`),
  ]);
  const [team] = await read<Team>(`al_teams?select=*&id=eq.${player.team_id}`);

  return card({
    top: league.name,
    title: [player.name],
    note: `Player of the Match - ${team.name}`,
    boxes: [],
    bottom: `kapiiraiq.vercel.app/leagues/${league.slug}`,
    logo: league.sponsor_logo, footer: "Powered by KapiiraIQ",
  });
}
