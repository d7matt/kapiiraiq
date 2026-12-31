"use client";
import { createClient } from "@supabase/supabase-js";
import { useEffect, useState } from "react";

const db = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
);
const LEAGUES: Record<string, string> = {
  PL: "Premier League", PD: "La Liga", SA: "Serie A", BL1: "Bundesliga", FL1: "Ligue 1",
};
type Prediction = { p_home: number; p_draw: number; p_away: number };
type Match = {
  id: number; kickoff_utc: string; status: string; home_team: string; away_team: string;
  home_goals: number | null; away_goals: number | null;
  predictions: Prediction | Prediction[] | null;
};
type Team = { id: number; name: string };

const percent = (v: number) => `${Math.round(v * 100)}%`;
const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    timeZone: "Africa/Kampala", weekday: "short", day: "numeric", month: "short",
    hour: "2-digit", minute: "2-digit",
  });

export default function MyTeam() {
  const [league, setLeague] = useState("PL");
  const [teams, setTeams] = useState<Team[]>([]);
  const [team, setTeam] = useState<Team | null>(null);
  const [matches, setMatches] = useState<Match[]>([]);

  useEffect(() => {
    const saved = localStorage.getItem("team");
    if (saved) setTeam(JSON.parse(saved));
  }, []);

  useEffect(() => {
    db.from("matches").select("home_team_id,home_team,away_team_id,away_team")
      .eq("competition", league).eq("matchday", 1)
      .then(({ data }) => {
        const all = (data ?? []).flatMap((m) => [
          { id: m.home_team_id, name: m.home_team },
          { id: m.away_team_id, name: m.away_team },
        ]);
        setTeams(all.sort((a, b) => a.name.localeCompare(b.name)));
      });
  }, [league]);

  useEffect(() => {
    if (!team) return;
    db.from("matches").select("*,predictions(p_home,p_draw,p_away)")
      .or(`home_team_id.eq.${team.id},away_team_id.eq.${team.id}`)
      .order("kickoff_utc")
      .then(({ data }) => setMatches((data ?? []) as Match[]));
  }, [team]);

  function choose(id: number) {
    const next = teams.find((t) => t.id === id);
    if (!next) return;
    localStorage.setItem("team", JSON.stringify(next));
    setTeam(next);
  }

  const card = "block rounded-2xl border border-current/10 bg-current/[0.03] p-4";
  const field = "w-full rounded-lg border border-current/20 bg-background p-2 text-sm";
  const next = matches.filter((m) => ["SCHEDULED", "TIMED"].includes(m.status)).slice(0, 3);
  const past = matches.filter((m) => m.status === "FINISHED").slice(-5).reverse();

  return (
    <main className="mx-auto max-w-xl space-y-3 px-4 py-5">
      <a href="/" className="text-sm font-semibold text-emerald-600">&larr; Back</a>
      <h1 className="text-2xl font-bold">{team ? team.name : "My Team"}</h1>
      <div className="grid grid-cols-2 gap-2">
        <select className={field} value={league} onChange={(e) => setLeague(e.target.value)}>
          {Object.entries(LEAGUES).map(([c, n]) => <option key={c} value={c}>{n}</option>)}
        </select>
        <select className={field} value="" onChange={(e) => choose(Number(e.target.value))}>
          <option value="">{team ? "Change team" : "Choose team"}</option>
          {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </div>

      {team && <h2 className="font-semibold">Next matches</h2>}
      {next.map((m) => {
        const p = Array.isArray(m.predictions) ? m.predictions[0] : m.predictions;
        return (
          <a key={m.id} href={`/match/${m.id}`} className={card}>
            <p className="text-xs opacity-60">{when(m.kickoff_utc)}</p>
            <p className="font-semibold">{m.home_team} v {m.away_team}</p>
            <p className="text-sm">
              {p ? `Home ${percent(p.p_home)} / Draw ${percent(p.p_draw)} / Away ${percent(p.p_away)}`
                : "Prediction within 2 days of kickoff"}
            </p>
          </a>
        );
      })}

      {past.length > 0 && <h2 className="font-semibold">Recent results</h2>}
      {past.map((m) => (
        <a key={m.id} href={`/match/${m.id}`} className={card}>
          <p className="text-sm">{m.home_team} {m.home_goals} - {m.away_goals} {m.away_team}</p>
        </a>
      ))}
    </main>
  );
}
