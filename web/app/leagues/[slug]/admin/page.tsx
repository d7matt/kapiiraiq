"use client";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { db } from "@/lib/db";
import LogoUpload from "./LogoUpload";
import Spinner from "../../../Spinner";
import { LeagueData, League, when } from "@/lib/leagueData";

type Field = [name: string, label: string, options?: [string | number, string][], type?: string, value?: string | number];

export default function Admin() {
  const { slug } = useParams<{ slug: string }>();
  const [league, setLeague] = useState<League | null>(null);
  const [data, setData] = useState<LeagueData>({ teams: [], players: [], games: [], events: [] });
  const [signedIn, setSignedIn] = useState(false);
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState("Loading league...");
  const [admin, setAdmin] = useState(false);

  const load = useCallback(async () => {
    setSignedIn(!!(await db.auth.getSession()).data.session);
    const { data: row, error } = await db.from("al_leagues").select("*").eq("slug", slug).maybeSingle();
    const found = row as League | null;
    setLeague(found);
    if (!found) return setProblem(error ? `Could not load: ${error.message}` : `There is no league called "${slug}". Create it at /leagues.`);
    setAdmin((await db.rpc("al_is_admin", { league: found.id })).data === true);
    const rows = (table: string) => db.from(table).select("*").eq("league_id", found.id).order("id");
    const [teams, players, games, events] = await Promise.all(["al_teams", "al_players", "al_matches", "al_events"].map(rows));
    setData({ teams: teams.data ?? [], players: players.data ?? [], games: games.data ?? [], events: events.data ?? [] });
  }, [slug]);
  useEffect(() => {
    load();
  }, [load]);

  const teamName = (id: number) => data.teams.find((t) => t.id === id)?.name ?? "";
  const teams = data.teams.map((t): [number, string] => [t.id, t.name]);
  const games = data.games.map((g): [number, string] => [g.id, `${teamName(g.home_id)} v ${teamName(g.away_id)}, ${when(g.kickoff_utc)}`]);
  const players = data.players.map((p): [number, string] => [p.id, `${p.name} (${teamName(p.team_id)})`]);

  // The database refuses anyone who is not an admin of this league.
  async function run(query: PromiseLike<{ error: unknown; data: unknown[] | null }>) {
    const { error, data: changed } = await query;
    setNote(error || !changed?.length ? "Not saved. Check the entries and that you are this league's admin." : "Saved.");
    load();
  }

  const form = (title: string, fields: Field[], save: (v: Record<string, string>) => void) => (
    <form className="space-y-2 rounded-2xl border border-current/10 p-4" onSubmit={(e) => {
      e.preventDefault();
      save(Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>);
    }}>
      <h2 className="font-semibold">{title}</h2>
      {fields.map(([name, label, options, type, value]) => (
        <label key={name} className="block text-xs">
          {label}
          {options ? (
            <select name={name} defaultValue={value} className="mt-1 w-full rounded-lg border border-current/20 bg-background p-2 text-sm">
              {options.map(([option, text]) => <option key={option} value={option}>{text}</option>)}
            </select>
          ) : (
            <input name={name} defaultValue={value} type={type ?? "text"} className="mt-1 w-full rounded-lg border border-current/20 bg-background p-2 text-sm" />
          )}
        </label>
      ))}
      <button className="w-full rounded-xl bg-emerald-600 py-2 font-semibold text-white">Save</button>
    </form>
  );

  if (!league) return <main className="p-4">{problem === "Loading league..." ? <Spinner text={problem} /> : problem}</main>;
  const id = { league_id: league.id };
  return (
    <main className="mx-auto max-w-xl space-y-3 px-4 py-5 text-sm">
      <a href={`/leagues/${slug}`} className="font-semibold text-emerald-600">&larr; {league.name}</a>
      {!signedIn && (
        <button className="block underline" onClick={() => db.auth.signInWithOAuth({ provider: "google", options: { redirectTo: window.location.href } })}>
          Sign in with Google
        </button>
      )}
      <p className="sticky top-0 bg-background py-1 font-semibold">{note}</p>
      {signedIn && !admin && <p>This Google account is not an admin of this league.</p>}
      {admin && (<>
        <a href={`/leagues/${slug}/admin/manage`} className="block rounded-xl border border-emerald-600 py-2 text-center font-semibold text-emerald-600">
          Matchday check-in, edit and delete
        </a>
        <a href={`/leagues/${slug}/admin/officials`} className="block rounded-xl border border-emerald-600 py-2 text-center font-semibold text-emerald-600">
          Scorekeepers, squad lock and change log
        </a>
        <a href={`/leagues/${slug}/admin/knockouts`} className="block rounded-xl border border-emerald-600 py-2 text-center font-semibold text-emerald-600">
          Cup and Plate knockouts
        </a>
        <a href={`/leagues/${slug}/admin/photos`} className="block rounded-xl border border-emerald-600 py-2 text-center font-semibold text-emerald-600">
          Player photos
        </a>
        <a href={`/leagues/${slug}/admin/report`} className="block rounded-xl border border-emerald-600 py-2 text-center font-semibold text-emerald-600">
          Sponsor report
        </a>
        {(league as League & { hidden?: boolean }).hidden && (
          <p className="text-amber-600">This league is hidden from the public. Contact KapiiraIQ through the feedback form.</p>
        )}

      {form("Enter a result", [["match", "Match", games], ["home", "Home goals", undefined, "number"], ["away", "Away goals", undefined, "number"],
        ["walkover", "Walkover?", [["no", "No"], ["home", "Home team wins"], ["away", "Away team wins"]]]], (v) => {
        const walkover = v.walkover !== "no";
        if (!walkover && !(v.home && v.away)) return setNote("Enter both scores.");
        const goals = (side: "home" | "away") => (walkover ? (v.walkover === side ? league.walkover_goals : 0) : Number(v[side]));
        run(db.from("al_matches").update({ home_goals: goals("home"), away_goals: goals("away"), walkover }).eq("id", v.match).select());
      })}
      {form("Goal, card or Player of the Match", [["match", "Match", games], ["player", "Player", players],
        ["kind", "What", [["goal", "Goal"], ["yellow", "Yellow card"], ["red", "Red card"], ["potm", "Player of the Match"]]]], (v) =>
        run(db.from("al_events").insert({ ...id, match_id: v.match, player_id: v.player, kind: v.kind }).select()))}
      {data.events.slice(-5).reverse().map((e) => (
        <p key={e.id} className="flex justify-between">
          <span>{e.kind}: {data.players.find((p) => p.id === e.player_id)?.name}</span>
          <button className="underline" onClick={() => run(db.from("al_events").delete().eq("id", e.id).select())}>Remove</button>
        </p>
      ))}
      {form("Add a fixture", [["home", "Home", teams], ["away", "Away", teams], ["time", "Date and time (Kampala)", undefined, "datetime-local"], ["pitch", "Pitch"]], (v) =>
        v.time && run(db.from("al_matches")
          .insert({ ...id, home_id: v.home, away_id: v.away, kickoff_utc: `${v.time}:00+03:00`, pitch: v.pitch || null }).select()))}
      {form("Add a player (with their consent)", [["team", "Team", teams], ["name", "Name"], ["intake", "Intake year", undefined, "number"],
        ["verified", "Admission number checked?", [["no", "Not yet"], ["yes", "Yes"]]]], (v) =>
        v.name.trim() && run(db.from("al_players")
          .insert({ ...id, team_id: v.team, name: v.name.trim(), intake: v.intake || null, verified: v.verified === "yes" }).select()))}
      {form("Add a team", [["name", "Team name"], ["sponsor", "Team sponsor"]], (v) =>
        v.name.trim() && run(db.from("al_teams").insert({ ...id, name: v.name.trim(), sponsor: v.sponsor || null }).select()))}
      {form("Deduct points (total)", [["team", "Team", teams], ["points", "Points", undefined, "number"]], (v) =>
        v.points && run(db.from("al_teams").update({ points_deducted: Number(v.points) }).eq("id", v.team).select()))}
      {form("League rules (starts as Premier League style)", [
        ["name", "League name", undefined, "text", league.name], ["sponsor", "Title sponsor", undefined, "text", league.sponsor ?? ""],
        ["win_points", "Points for a win", undefined, "number", league.win_points],
        ["draw_points", "Points for a draw", undefined, "number", league.draw_points],
        ["tiebreak", "Level on points", [["goals", "Goal difference first"], ["head", "Head-to-head first"]], undefined, league.tiebreak],
        ["yellow_limit", "Yellow cards before a ban (0 = never)", undefined, "number", league.yellow_limit],
        ["yellow_ban", "Matches banned for yellows", undefined, "number", league.yellow_ban],
        ["red_ban", "Matches banned for a red", undefined, "number", league.red_ban],
        ["walkover_goals", "Walkover score (goals to nil)", undefined, "number", league.walkover_goals],
        ["rules_text", "Other rules (transfers, quotas, eligibility)", undefined, "text", league.rules_text ?? ""]], (v) =>
        run(db.from("al_leagues").update({ ...v, sponsor: v.sponsor || null }).eq("id", league.id).select()))}
        <LogoUpload save={(logo) => run(db.from("al_leagues").update({ sponsor_logo: logo }).eq("id", league.id).select())} />
      </>)}
    </main>
  );
}
