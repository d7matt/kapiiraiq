import { card } from "@/lib/card";
import { Game, Team, season, standings } from "@/lib/league";
import { League } from "@/lib/leagueData";
import { read } from "@/lib/preview";

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-z0-9-]{3,40}$/.test(slug)) return new Response("Not found", { status: 404 });
  const [league] = await read<League>(`al_leagues?select=*&slug=eq.${slug}`);
  if (!league) return new Response("Not found", { status: 404 });
  const [teams, games] = await Promise.all([
    read<Team>(`al_teams?select=*&league_id=eq.${league.id}`),
    read<Game>(`al_matches?select=*&league_id=eq.${league.id}`),
  ]);
  const mine = season(games, [], new URL(request.url).searchParams.get("season"));
  const lines = standings(teams, mine.games, league);

  return card({
    top: league.name,
    title: [`Standings ${mine.year ?? ""}`],
    note: league.sponsor ? `Sponsored by ${league.sponsor}` : lines.length > 12 ? "Top 12" : "",
    boxes: [],
    rows: lines.slice(0, 12).map((l, i) => [`${i + 1}. ${l.team.name}`, `${l.points} pts`]),
    bottom: `kapiiraiq.vercel.app/leagues/${league.slug}`,
    logo: league.sponsor_logo, footer: "Powered by KapiiraIQ",
  });
}
