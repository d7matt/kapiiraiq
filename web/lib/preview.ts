import { short } from "./names";

export const SITE = "https://kapiiraiq.vercel.app";
export const LEAGUES: Record<string, string> = {
  PL: "Premier League", CL: "Champions League", PD: "La Liga", SA: "Serie A",
  BL1: "Bundesliga", FL1: "Ligue 1", AFCON: "AFCON 2027",
};

export type Match = {
  id: number; competition: string; kickoff_utc: string; status: string;
  home_team_id: number; away_team_id: number; home_team: string; away_team: string;
  home_goals: number | null; away_goals: number | null;
  matchday: number | null;
};
export type Article = {
  match_id: number; p_home: number; p_draw: number; p_away: number;
  top_scores: { score: string }[] | null; matches: Match;
};

export async function read<T>(query: string): Promise<T[]> {
  const response = await fetch(`${process.env.SUPABASE_URL}/rest/v1/${query}`, {
    headers: { apikey: process.env.SUPABASE_PUBLISHABLE_KEY ?? "" },
    next: { revalidate: 600 },
  });
  if (!response.ok) throw new Error(`Supabase request failed: HTTP ${response.status}`);
  return response.json();
}

export { short };
export const date = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", {
    timeZone: "Africa/Kampala", weekday: "long", day: "numeric", month: "long", year: "numeric",
  });
export const path = (m: Match) =>
  `/preview/${m.id}-${`${short(m.home_team)} v ${short(m.away_team)}`
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
export const ARTICLES = "predictions?select=match_id,p_home,p_draw,p_away,top_scores,matches!inner(*)";
