"use client";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { db } from "@/lib/db";
import { Game, Player, Team } from "@/lib/league";
import { when } from "@/lib/leagueData";
import Spinner from "../../../Spinner";

type Saved = { id: number; teams: Team[]; players: Player[]; games: Game[] };
type Entry =
  | { key: string; label: string; match: number; home: number; away: number }
  | { key: string; label: string; match: number; player: number; kind: string };

const read = <T,>(key: string, empty: T): T => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "") as T;
  } catch {
    return empty;
  }
};
const input = "w-full rounded-lg border border-current/20 bg-background p-3";
const button = "w-full rounded-xl bg-emerald-600 py-3 font-semibold text-white";

export default function Score() {
  const { slug } = useParams<{ slug: string }>();
  const [data, setData] = useState<Saved | null>(null);
  const [queue, setQueue] = useState<Entry[]>([]);
  const [match, setMatch] = useState("");
  const [note, setNote] = useState("");
  const sending = useRef(false);
  const queueKey = `kq-queue-${slug}`;

  const keep = useCallback((entries: Entry[]) => {
    setQueue(entries);
    try {
      localStorage.setItem(queueKey, JSON.stringify(entries));
    } catch {
      setNote("This phone cannot store entries. Keep this page open.");
    }
  }, [queueKey]);

  // Sends waiting entries in order, and stops at the first one that fails.
  const send = useCallback(async () => {
    if (sending.current || !data) return;
    sending.current = true;
    let waiting = read<Entry[]>(queueKey, []);
    while (waiting.length) {
      const e = waiting[0];
      const result = "kind" in e
        ? await db.from("al_events").upsert(
            { league_id: data.id, match_id: e.match, player_id: e.player, kind: e.kind, client_id: e.key },
            { onConflict: "client_id", ignoreDuplicates: true })
        : await db.from("al_matches").update({ home_goals: e.home, away_goals: e.away, walkover: false }).eq("id", e.match).select();
      if (result.error || (!("kind" in e) && !result.data?.length)) {
        setNote(`Not sent yet: ${result.error?.message ?? "sign in as a scorekeeper for this league"}`);
        break;
      }
      waiting = read<Entry[]>(queueKey, []).filter((x) => x.key !== e.key);
      keep(waiting);
      setNote("Sent.");
    }
    sending.current = false;
  }, [data, keep, queueKey]);

  useEffect(() => {
    const dataKey = `kq-league-${slug}`;
    setQueue(read<Entry[]>(queueKey, []));
    setData(read<Saved | null>(dataKey, null));
    (async () => {
      const league = (await db.from("al_leagues").select("id").eq("slug", slug).maybeSingle()).data;
      if (!league) return;
      const rows = (table: string) => db.from(table).select("*").eq("league_id", league.id).order("id");
      const [teams, players, games] = await Promise.all(["al_teams", "al_players", "al_matches"].map(rows));
      if (teams.error || players.error || games.error) return;
      const fresh: Saved = { id: league.id, teams: teams.data, players: players.data, games: games.data };
      setData(fresh);
      try {
        localStorage.setItem(dataKey, JSON.stringify(fresh));
      } catch {}
    })();
  }, [slug, queueKey]);

  useEffect(() => {
    send();
    const timer = setInterval(send, 20000);
    window.addEventListener("online", send);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", send);
    };
  }, [send]);

  if (!data) return <Spinner text="Loading matches..." />;
  const team = (id: number) => data.teams.find((t) => t.id === id)?.name ?? "";
  const game = data.games.find((g) => g.id === Number(match));
  const add = (entry: Entry) => {
    keep([...read<Entry[]>(queueKey, queue), entry]);
    setNote("Saved on this phone.");
    send();
  };

  return (
    <main className="mx-auto max-w-xl space-y-3 px-4 py-5 text-sm">
      <a href={`/leagues/${slug}`} className="font-semibold text-emerald-600">&larr; League</a>
      <h1 className="text-xl font-bold">Score entry</h1>
      <button className="underline" onClick={() => db.auth.signInWithOAuth({ provider: "google", options: { redirectTo: window.location.href } })}>
        Sign in with Google
      </button>
      <p className="font-semibold">{note} {queue.length > 0 && `${queue.length} waiting to send. Do not close this page.`}</p>
      <select aria-label="Match" className={input} value={match} onChange={(e) => setMatch(e.target.value)}>
        <option value="">Choose your match</option>
        {data.games.map((g) => (
          <option key={g.id} value={g.id}>{team(g.home_id)} v {team(g.away_id)}, {when(g.kickoff_utc)}{g.pitch ? `, ${g.pitch}` : ""}</option>
        ))}
      </select>
      {game && (
        <>
          <form key={`r${game.id}`} className="space-y-2" onSubmit={(e) => {
            e.preventDefault();
            const v = new FormData(e.currentTarget);
            const home = Number(v.get("home"));
            const away = Number(v.get("away"));
            add({ key: crypto.randomUUID(), label: `${team(game.home_id)} ${home} - ${away} ${team(game.away_id)}`, match: game.id, home, away });
          }}>
            <div className="grid grid-cols-2 gap-2">
              {(["home", "away"] as const).map((side) => (
                <label key={side} className="text-xs">
                  {team(side === "home" ? game.home_id : game.away_id)}
                  <input name={side} type="number" min="0" required className={input} />
                </label>
              ))}
            </div>
            <button className={button}>Save full-time score</button>
          </form>
          <form key={`e${game.id}`} className="space-y-2" onSubmit={(e) => {
            e.preventDefault();
            const v = new FormData(e.currentTarget);
            const player = data.players.find((p) => p.id === Number(v.get("player")));
            const kind = String(v.get("kind"));
            if (player) add({ key: crypto.randomUUID(), label: `${kind}: ${player.name}`, match: game.id, player: player.id, kind });
          }}>
            <select name="player" aria-label="Player" className={input}>
              {data.players.filter((p) => p.team_id === game.home_id || p.team_id === game.away_id).map((p) => (
                <option key={p.id} value={p.id}>{p.name} ({team(p.team_id)})</option>
              ))}
            </select>
            <select name="kind" aria-label="What happened" className={input}>
              <option value="goal">Goal</option>
              <option value="yellow">Yellow card</option>
              <option value="red">Red card</option>
              <option value="potm">Player of the Match</option>
            </select>
            <button className={button}>Add</button>
          </form>
        </>
      )}
      {queue.map((e) => (
        <p key={e.key} className="flex justify-between gap-2">
          <span>Waiting: {e.label}</span>
          <button className="underline" onClick={() => keep(queue.filter((x) => x.key !== e.key))}>Discard</button>
        </p>
      ))}
    </main>
  );
}
