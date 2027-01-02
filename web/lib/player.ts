import type { Event, Game, Player, Team } from "./league";
import type { League } from "./leagueData";
import { read } from "./preview";

// One player's records, grouped by calendar year (a season runs within one year).
export async function playerRecord(id: string) {
  if (!/^\d+$/.test(id)) return null;
  const [player] = await read<Player & { league_id: number }>(`al_players?select=*&id=eq.${id}`);
  if (!player) return null;
  const [[league], [team], events, games, photos] = await Promise.all([
    read<League>(`al_leagues?select=*&id=eq.${player.league_id}`),
    read<Team>(`al_teams?select=*&id=eq.${player.team_id}`),
    read<Event>(`al_events?select=*&player_id=eq.${id}`),
    read<Game>(`al_matches?select=*&league_id=eq.${player.league_id}`),
    read<{ photo: string }>(`al_photos?select=photo&player_id=eq.${id}`).catch(() => []),
  ]);
  const year = (match: number) => games.find((g) => g.id === match)?.kickoff_utc.slice(0, 4) ?? "";
  const seasons = [...new Set(events.map((e) => year(e.match_id)))].sort().reverse().map((season) => {
    const count = (kind: Event["kind"]) => events.filter((e) => year(e.match_id) === season && e.kind === kind).length;
    return { season, goals: count("goal"), potm: count("potm"), yellow: count("yellow"), red: count("red") };
  });
  return { player, league, team, seasons, photo: photos[0]?.photo ?? null };
}
