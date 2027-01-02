"use client";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { db } from "@/lib/db";
import { LeagueData, League, when } from "@/lib/leagueData";

type Field = [name: string, label: string, options?: [string | number, string][], type?: string];

export default function Admin() {
  const { slug } = useParams<{ slug: string }>();
  const [league, setLeague] = useState<League | null>(null);
  const [data, setData] = useState<LeagueData>({ teams: [], players: [], games: [], events: [] });
  const [signedIn, setSignedIn] = useState(false);
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    setSignedIn(!!(await db.auth.getSession()).data.session);
    const found = (await db.from("al_leagues").select("*").eq("slug", slug).maybeSingle()).data as League | null;
    setLeague(found);
    if (!found) return;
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
      {fields.map(([name, label, options, type]) => (
        <label key={name} className="block text-xs">
          {label}
          {options ? (
            <select name={name} className="mt-1 w-full rounded-lg border border-current/20 bg-background p-2 text-sm">
              {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
            </select>
          ) : (
            <input name={name} type={type ?? "text"} className="mt-1 w-full rounded-lg border border-current/20 bg-background p-2 text-sm" />
          )}
        </label>
      ))}
      <button className="w-full rounded-xl bg-emerald-600 py-2 font-semibold text-white">Save</button>
    </form>
  );

  if (!league) return <main className="p-4">Loading league...</main>;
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

      {form("Enter a result", [["match", "Match", games], ["home", "Home goals", undefined, "number"], ["away", "Away goals", undefined, "number"],
        ["walkover", "Walkover?", [["no", "No"], ["yes", "Yes"]]]], (v) =>
        v.home && v.away && run(db.from("al_matches")
          .update({ home_goals: Number(v.home), away_goals: Number(v.away), walkover: v.walkover === "yes" })
          .eq("id", v.match).select()))}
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
    </main>
  );
}
