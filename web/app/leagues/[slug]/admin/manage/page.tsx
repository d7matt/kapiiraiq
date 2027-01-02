"use client";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { db } from "@/lib/db";
import Spinner from "../../../../Spinner";
import { suspended } from "@/lib/league";
import { LeagueData, League, when } from "@/lib/leagueData";

type Column = [name: string, label: string, type?: string];
type Row = Record<string, unknown> & { id: number };
const input = "w-full rounded-lg border border-current/20 bg-background p-2 text-sm";

// A timestamp as Kampala time, in the shape a date and time box needs.
const local = (iso: string) => new Date(Date.parse(iso) + 3 * 3600 * 1000).toISOString().slice(0, 16);

function Editor({ table, row, title, columns, done }: {
  table: string; row: Row; title: string; columns: Column[]; done: (message: string) => void;
}) {
  const [asked, setAsked] = useState(false);

  async function finish(query: PromiseLike<{ error: { code?: string } | null; data: unknown[] | null }>, ok: string) {
    const { error, data } = await query;
    if (error?.code === "23503") return done("This team still has fixtures. Delete or change those first.");
    done(error || !data?.length ? "Not saved. Check the entries and that you are this league's admin." : ok);
  }

  return (
    <details className="rounded-xl border border-current/10 p-3">
      <summary>{title}</summary>
      <form className="mt-2 space-y-2" onSubmit={(e) => {
        e.preventDefault();
        const values = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
        const changes: Record<string, unknown> = {};
        for (const [name, , type] of columns) {
          const value = values[name].trim();
          if (type === "datetime-local") changes[name] = value && `${value}:00+03:00`;
          else if (type === "checkbox") changes[name] = value === "yes";
          else changes[name] = value === "" ? null : value;
        }
        finish(db.from(table).update(changes).eq("id", row.id).select(), "Saved.");
      }}>
        {columns.map(([name, label, type]) => (
          <label key={name} className="block text-xs">
            {label}
            {type === "checkbox" ? (
              <select name={name} defaultValue={row[name] ? "yes" : "no"} className={input}>
                <option value="no">No</option>
                <option value="yes">Yes</option>
              </select>
            ) : (
              <input name={name} type={type ?? "text"} className={input}
                defaultValue={type === "datetime-local" ? local(String(row[name])) : String(row[name] ?? "")} />
            )}
          </label>
        ))}
        <button className="w-full rounded-xl bg-emerald-600 py-2 font-semibold text-white">Save changes</button>
      </form>
      <button className="mt-2 text-red-600 underline" onClick={() => {
        if (!asked) return setAsked(true);
        finish(db.from(table).delete().eq("id", row.id).select(), "Deleted.");
      }}>
        {asked ? "Tap again to delete for good, with its goals and cards" : "Delete"}
      </button>
    </details>
  );
}

export default function Manage() {
  const { slug } = useParams<{ slug: string }>();
  const [league, setLeague] = useState<League | null>(null);
  const [data, setData] = useState<LeagueData>({ teams: [], players: [], games: [], events: [] });
  const [note, setNote] = useState("Loading...");
  const [match, setMatch] = useState("");
  const [present, setPresent] = useState<number[]>([]);

  const load = useCallback(async () => {
    const found = (await db.from("al_leagues").select("*").eq("slug", slug).maybeSingle()).data as League | null;
    if (!found) return setNote("League not found.");
    if ((await db.rpc("al_is_admin", { league: found.id })).data !== true) return setNote("Sign in as this league's admin first.");
    const rows = (table: string) => db.from(table).select("*").eq("league_id", found.id).order("id");
    const [teams, players, games, events] = await Promise.all(["al_teams", "al_players", "al_matches", "al_events"].map(rows));
    setData({ teams: teams.data ?? [], players: players.data ?? [], games: games.data ?? [], events: events.data ?? [] });
    setLeague(found);
    setNote("");
  }, [slug]);
  useEffect(() => {
    load();
  }, [load]);

  if (!league) return <main className="p-4">{note === "Loading..." ? <Spinner /> : note}</main>;

  const team = (id: number) => data.teams.find((t) => t.id === id)?.name ?? "";
  const done = (message: string) => {
    setNote(message);
    load();
  };
  const chosen = data.games.find((g) => g.id === Number(match));
  // Bans as they stood before the chosen match.
  const banned = chosen
    ? suspended(data.players, data.games.filter((g) => g.kickoff_utc < chosen.kickoff_utc), data.events, league).map((p) => p.id)
    : [];

  return (
    <main className="mx-auto max-w-xl space-y-2 px-4 py-5 text-sm">
      <a href={`/leagues/${slug}/admin`} className="font-semibold text-emerald-600">&larr; Admin</a>
      <p className="sticky top-0 bg-background py-1 font-semibold">{note}</p>

      <h2 className="text-lg font-bold">Matchday check-in</h2>
      <select aria-label="Match" value={match} className={input} onChange={(e) => { setMatch(e.target.value); setPresent([]); }}>
        <option value="">Choose a match</option>
        {data.games.map((g) => <option key={g.id} value={g.id}>{team(g.home_id)} v {team(g.away_id)}, {when(g.kickoff_utc)}</option>)}
      </select>
      {chosen && [chosen.home_id, chosen.away_id].map((id) => {
        const squad = data.players.filter((p) => p.team_id === id);
        return (
          <section key={id} className="rounded-xl border border-current/10 p-3">
            <h3 className="font-semibold">{team(id)}: {squad.filter((p) => present.includes(p.id)).length} checked in</h3>
            {squad.map((p) => (
              <label key={p.id} className="mt-2 flex items-center gap-2">
                <input type="checkbox" checked={present.includes(p.id)}
                  onChange={(e) => setPresent(e.target.checked ? [...present, p.id] : present.filter((x) => x !== p.id))} />
                <span>{p.name}{p.intake && ` (${p.intake})`}</span>
                {banned.includes(p.id) && <b className="text-red-600">SUSPENDED</b>}
                {!p.verified && <b className="text-amber-600">NOT VERIFIED</b>}
              </label>
            ))}
          </section>
        );
      })}
      {chosen && <p className="text-xs opacity-60">A player who is not in this list is not registered. Ticks are not saved.</p>}

      <h2 className="pt-3 text-lg font-bold">Fix fixtures</h2>
      {data.games.map((g) => (
        <Editor key={g.id} table="al_matches" row={g} done={done}
          title={`${team(g.home_id)} v ${team(g.away_id)}, ${when(g.kickoff_utc)}`}
          columns={[["kickoff_utc", "Date and time (Kampala)", "datetime-local"], ["pitch", "Pitch"],
            ["home_goals", "Home goals (empty both to clear)", "number"], ["away_goals", "Away goals", "number"],
            ["walkover", "Walkover", "checkbox"]]} />
      ))}
      <h2 className="pt-3 text-lg font-bold">Fix players</h2>
      {data.players.map((p) => (
        <Editor key={p.id} table="al_players" row={p} done={done} title={`${p.name} (${team(p.team_id)})`}
          columns={[["name", "Name"], ["intake", "Intake year", "number"], ["verified", "Admission number checked", "checkbox"]]} />
      ))}
      <h2 className="pt-3 text-lg font-bold">Fix teams</h2>
      {data.teams.map((t) => (
        <Editor key={t.id} table="al_teams" row={t} done={done} title={t.name}
          columns={[["name", "Team name"], ["sponsor", "Team sponsor"], ["points_deducted", "Points deducted", "number"]]} />
      ))}
    </main>
  );
}
