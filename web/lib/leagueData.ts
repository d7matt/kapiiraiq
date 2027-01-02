import type { Event, Game, Player, Rules, Team } from "./league";

export type League = Rules & { id: number; slug: string; name: string; sponsor: string | null; rules_text: string | null; sponsor_logo?: string | null };

export const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    timeZone: "Africa/Kampala", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
  });

export type LeagueData = { teams: Team[]; players: Player[]; games: Game[]; events: Event[] };
