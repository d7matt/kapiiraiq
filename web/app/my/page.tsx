"use client";
import { short } from "@/lib/names";
import type { Session } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { db } from "@/lib/db";
import Alerts from "./Alerts";
import { T } from "../i18n";

const LEAGUES: Record<string, string> = {
  PL: "Premier League", PD: "La Liga", SA: "Serie A", BL1: "Bundesliga", FL1: "Ligue 1",
};
type Team = { id: number; name: string };
type Prediction = { p_home: number; p_draw: number; p_away: number };
type Match = {
  id: number; kickoff_utc: string; status: string; home_team: string; away_team: string;
  home_goals: number | null; away_goals: number | null;
  predictions: Prediction | Prediction[] | null;
};

const percent = (v: number) => `${Math.round(v * 100)}%`;
const local = (): Record<string, Team> => JSON.parse(localStorage.getItem("teams") ?? "{}");

export default function MyTeams() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [options, setOptions] = useState<Record<string, Team[]>>({});
  const [mine, setMine] = useState<Record<string, Team>>({});
  const [matches, setMatches] = useState<Match[]>([]);
  const [error, setError] = useState("");
  const user = session?.user.id;

  useEffect(() => {
    db.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = db.auth.onAuthStateChange((_e, next) => setSession(next));
    Object.keys(LEAGUES).forEach(async (code) => {
      const { data: rows } = await db.from("matches")
        .select("home_team_id,home_team,away_team_id,away_team")
        .eq("competition", code).eq("matchday", 1);
      const teams = (rows ?? []).flatMap((m) => [
        { id: m.home_team_id, name: m.home_team },
        { id: m.away_team_id, name: m.away_team },
      ]);
      setOptions((old) => ({ ...old, [code]: teams.sort((a, b) => a.name.localeCompare(b.name)) }));
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!ready) return;
    (async () => {
      const saved = local();
      if (!user) return setMine(saved);
      // Keep what is already on the profile; add choices made before signing in.
      const { data, error } = await db.from("favourites").select("league,team_id,team");
      if (error) return setError("Could not load your teams.");
      const merged = { ...saved };
      data.forEach((f) => (merged[f.league] = { id: f.team_id, name: f.team }));
      const missing = Object.entries(saved)
        .filter(([league]) => !data.some((f) => f.league === league))
        .map(([league, t]) => ({ league, team_id: t.id, team: t.name }));
      if (missing.length) await db.from("favourites").upsert(missing, { onConflict: "user_id,league" });
      localStorage.setItem("teams", JSON.stringify(merged));
      setMine(merged);
    })();
  }, [ready, user]);

  useEffect(() => {
    const ids = Object.values(mine).map((t) => t.id).join(",");
    if (!ids) return setMatches([]);
    db.from("matches").select("*,predictions(p_home,p_draw,p_away)")
      .or(`home_team_id.in.(${ids}),away_team_id.in.(${ids})`)
      .order("kickoff_utc").limit(1000)
      .then(({ data }) => setMatches((data ?? []) as Match[]));
  }, [mine]);

  async function choose(league: string, id: number) {
    const team = options[league]?.find((t) => t.id === id);
    const next = { ...mine };
    if (team) next[league] = team;
    else delete next[league];
    setMine(next);
    localStorage.setItem("teams", JSON.stringify(next));
    if (!user) return;
    const result = team
      ? await db.from("favourites").upsert(
          { user_id: user, league, team_id: team.id, team: team.name }, { onConflict: "user_id,league" })
      : await db.from("favourites").delete().eq("league", league);
    setError(result.error ? "That change was not saved to your profile." : "");
  }

  async function signOut() {
    const worker = await navigator.serviceWorker?.getRegistration();
    await (await worker?.pushManager?.getSubscription())?.unsubscribe();
    await db.auth.signOut();
    localStorage.removeItem("teams");
    location.reload();
  }

  const card = "block rounded-2xl border border-current/10 bg-current/[0.03] p-4";
  const next = matches.filter((m) => ["SCHEDULED", "TIMED"].includes(m.status)).slice(0, 6);
  const past = matches.filter((m) => m.status === "FINISHED").slice(-6).reverse();

  return (
    <main className="mx-auto max-w-xl space-y-3 px-4 py-5">
      <a href="/" className="text-sm font-semibold text-emerald-600">&larr; Back</a>
      <h1 className="text-2xl font-bold"><T k="My Teams" /></h1>
      {session ? (
        <p className="text-sm opacity-70">
          {session.user.email} &middot; <button className="underline" onClick={signOut}>Sign out</button>
        </p>
      ) : (
        <button className={`${card} w-full text-left text-sm`} onClick={() => db.auth.signInWithOAuth({
          provider: "google", options: { redirectTo: `${location.origin}/my` },
        })}>
          <b className="text-emerald-600">Sign in with Google</b> to keep your teams on any phone.
        </button>
      )}
      {session && <Alerts />}
      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className={`${card} space-y-2`}>
        {Object.entries(LEAGUES).map(([code, name]) => (
          <label key={code} className="grid grid-cols-2 items-center gap-2 text-sm">
            <span>{name}</span>
            <select className="rounded-lg border border-current/20 bg-background p-2"
              value={mine[code]?.id ?? ""} onChange={(e) => choose(code, Number(e.target.value))}>
              <option value="">No team</option>
              {(options[code] ?? []).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </label>
        ))}
      </div>

      {next.length > 0 && <h2 className="font-semibold">Next matches</h2>}
      {next.map((m) => {
        const p = Array.isArray(m.predictions) ? m.predictions[0] : m.predictions;
        return (
          <a key={m.id} href={`/match/${m.id}`} className={card}>
            <p className="text-xs opacity-60">
              {new Date(m.kickoff_utc).toLocaleString("en-GB", {
                timeZone: "Africa/Kampala", weekday: "short", day: "numeric", month: "short",
                hour: "2-digit", minute: "2-digit",
              })}
            </p>
            <p className="font-semibold">{short(m.home_team)} v {short(m.away_team)}</p>
            <p className="text-sm">
              {p ? (
                <>
                  <T k="Home" /> {percent(p.p_home)} / <T k="Draw" /> {percent(p.p_draw)} / <T k="Away" /> {percent(p.p_away)}
                </>
              ) : "Prediction within 2 days of kickoff"}
            </p>
          </a>
        );
      })}

      {past.length > 0 && <h2 className="font-semibold">Recent results</h2>}
      {past.map((m) => (
        <a key={m.id} href={`/match/${m.id}`} className={`${card} text-sm`}>
          {short(m.home_team)} {m.home_goals} - {m.away_goals} {short(m.away_team)}
        </a>
      ))}
    </main>
  );
}

