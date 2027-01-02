"use client";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { db } from "@/lib/db";
import { when } from "@/lib/leagueData";

type Log = { id: number; at: string; who: string; what: string; before: object | null; after: object | null };

export default function Officials() {
  const { slug } = useParams<{ slug: string }>();
  const [league, setLeague] = useState<{ id: number; squads_locked: boolean } | null>(null);
  const [scorers, setScorers] = useState<string[]>([]);
  const [log, setLog] = useState<Log[]>([]);
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    const found = (await db.from("al_leagues").select("id,squads_locked").eq("slug", slug).maybeSingle()).data;
    if (!found || (await db.rpc("al_is_admin", { league: found.id })).data !== true) {
      return setNote("Sign in as this league's admin first.");
    }
    setLeague(found);
    const people = await db.from("al_scorers").select("email").eq("league_id", found.id);
    setScorers((people.data ?? []).map((p) => p.email));
    const changes = await db.from("al_log").select("*").eq("league_id", found.id).order("id", { ascending: false }).limit(50);
    setLog(changes.data ?? []);
  }, [slug]);
  useEffect(() => {
    load();
  }, [load]);

  async function run(query: PromiseLike<{ error: { message: string } | null }>) {
    const { error } = await query;
    setNote(error ? error.message : "Saved.");
    load();
  }

  if (!league) return <main className="p-4">{note || "Loading..."}</main>;
  return (
    <main className="mx-auto max-w-xl space-y-3 px-4 py-5 text-sm">
      <a href={`/leagues/${slug}/admin`} className="font-semibold text-emerald-600">&larr; Admin</a>
      <p className="font-semibold">{note}</p>
      <h2 className="font-bold">Scorekeepers</h2>
      <p className="opacity-70">They sign in at /leagues/{slug}/score with this Google email and can enter results, goals and cards.</p>
      <input aria-label="Scorekeeper email" type="email" placeholder="name@gmail.com" value={email} onChange={(e) => setEmail(e.target.value)}
        className="w-full rounded-lg border border-current/20 bg-background p-2" />
      <button className="w-full rounded-xl bg-emerald-600 py-2 font-semibold text-white" onClick={() => {
        if (!email.includes("@")) return setNote("Enter an email address.");
        run(db.from("al_scorers").insert({ league_id: league.id, email: email.trim().toLowerCase() }));
        setEmail("");
      }}>Add scorekeeper</button>
      {scorers.map((s) => (
        <p key={s} className="flex justify-between">
          <span>{s}</span>
          <button className="underline" onClick={() => run(db.from("al_scorers").delete().eq("league_id", league.id).eq("email", s))}>Remove</button>
        </p>
      ))}
      <h2 className="pt-2 font-bold">Squads: {league.squads_locked ? "locked" : "open"}</h2>
      <button className="underline" onClick={() => run(db.from("al_leagues").update({ squads_locked: !league.squads_locked }).eq("id", league.id))}>
        {league.squads_locked ? "Unlock squads" : "Lock squads"}
      </button>
      <h2 className="pt-2 font-bold">Last 50 changes</h2>
      {log.map((l) => (
        <details key={l.id} className="rounded-lg border border-current/10 p-2">
          <summary>{when(l.at)}: {l.what} by {l.who}</summary>
          <pre className="mt-1 overflow-x-auto text-xs">Before: {JSON.stringify(l.before, null, 1)}{"\n"}After: {JSON.stringify(l.after, null, 1)}</pre>
        </details>
      ))}
    </main>
  );
}
