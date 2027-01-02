"use client";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { db } from "@/lib/db";
import { Game, Team, firstRound, nextRound, season, standings } from "@/lib/league";
import { League } from "@/lib/leagueData";

const NAMES: Record<number, string> = { 8: "Quarter-finals", 4: "Semi-finals", 2: "Final" };

export default function Knockouts() {
  const { slug } = useParams<{ slug: string }>();
  const [league, setLeague] = useState<League | null>(null);
  const [teams, setTeams] = useState<Team[]>([]);
  const [games, setGames] = useState<Game[]>([]);
  const [time, setTime] = useState("");
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    const found = (await db.from("al_leagues").select("*").eq("slug", slug).maybeSingle()).data as League | null;
    if (!found || (await db.rpc("al_is_admin", { league: found.id })).data !== true) {
      return setNote("Sign in as this league's admin first.");
    }
    setLeague(found);
    setTeams((await db.from("al_teams").select("*").eq("league_id", found.id)).data ?? []);
    setGames(season((await db.from("al_matches").select("*").eq("league_id", found.id).order("id")).data ?? [], []).games);
  }, [slug]);
  useEffect(() => {
    load();
  }, [load]);

  if (!league) return <main className="p-4">{note || "Loading..."}</main>;
  const team = (id: number) => teams.find((t) => t.id === id)?.name ?? "";

  async function create(stage: "cup" | "plate", round: number, ties: [number, number][]) {
    if (!time) return setNote("Choose the date and time first.");
    const { error } = await db.from("al_matches").insert(ties.map(([home_id, away_id]) => (
      { league_id: league!.id, home_id, away_id, stage, round, kickoff_utc: `${time}:00+03:00` })));
    setNote(error ? error.message : "Created. Change times and pitches under Edit.");
    load();
  }

  const unplayed = games.some((g) => g.stage === "league" && g.home_goals === null);
  const table = standings(teams, games, league).map((l) => l.team.id);
  const button = "w-full rounded-xl bg-emerald-600 py-2 font-semibold text-white";

  return (
    <main className="mx-auto max-w-xl space-y-3 px-4 py-5 text-sm">
      <a href={`/leagues/${slug}/admin`} className="font-semibold text-emerald-600">&larr; Admin</a>
      <p className="font-semibold">{note}</p>
      <label className="block text-xs">
        Date and time for the next round (Kampala)
        <input type="datetime-local" value={time} onChange={(e) => setTime(e.target.value)}
          className="mt-1 w-full rounded-lg border border-current/20 bg-background p-2 text-sm" />
      </label>
      {(["cup", "plate"] as const).map((stage) => {
        const ties = games.filter((g) => g.stage === stage);
        const round = ties.length ? Math.min(...ties.map((g) => g.round!)) : 0;
        const latest = ties.filter((g) => g.round === round);
        const next = nextRound(latest);
        const first = firstRound(table.slice(stage === "cup" ? 0 : 8, stage === "cup" ? 8 : 16));
        return (
          <section key={stage} className="space-y-2 rounded-2xl border border-current/10 p-4">
            <h2 className="font-bold">{stage === "cup" ? "Cup (1st to 8th)" : "Plate (9th to 16th)"}</h2>
            {latest.map((g) => (
              <div key={g.id}>
                <p>{NAMES[round]}: {team(g.home_id)} {g.home_goals ?? ""} v {g.away_goals ?? ""} {team(g.away_id)}</p>
                {g.home_goals !== null && g.home_goals === g.away_goals && (
                  <select aria-label="Penalty winner" value={g.pen_winner ?? ""} className="rounded-lg border border-current/20 bg-background p-1"
                    onChange={async (e) => {
                      const { error } = await db.from("al_matches").update({ pen_winner: Number(e.target.value) }).eq("id", g.id);
                      setNote(error ? error.message : "Saved.");
                      load();
                    }}>
                    <option value="" disabled>Who won on penalties?</option>
                    <option value={g.home_id}>{team(g.home_id)}</option>
                    <option value={g.away_id}>{team(g.away_id)}</option>
                  </select>
                )}
              </div>
            ))}
            {!ties.length && (unplayed ? <p>Finish or delete the unplayed league matches first.</p>
              : first.length ? <button className={button} onClick={() => create(stage, first.length * 2, first)}>Create from the table</button>
              : <p>Needs at least {stage === "cup" ? 4 : 12} teams.</p>)}
            {round > 2 && next && <button className={button} onClick={() => create(stage, round / 2, next)}>Create {NAMES[round / 2]}</button>}
          </section>
        );
      })}
    </main>
  );
}
