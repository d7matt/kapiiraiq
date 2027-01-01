"use client";
import { short } from "@/lib/names";
import { createClient, type Session } from "@supabase/supabase-js";
import { useCallback, useEffect, useState } from "react";

const db = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
);
type Open = { match_id: number; kickoff_utc: string; matches: { home_team: string; away_team: string } };
type Board = { nickname: string; played: number; points: number; model_points: number };

import Friends from "./Friends";
import Weekly from "./Weekly";
import Extras from "./Extras";
import { T } from "../i18n";

export default function Play() {
  const [session, setSession] = useState<Session | null>(null);
  const [nickname, setNickname] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [open, setOpen] = useState<Open[]>([]);
  const [picks, setPicks] = useState<Record<number, string>>({});
  const [board, setBoard] = useState<Board[]>([]);
  const [error, setError] = useState("");
  const user = session?.user.id;

  useEffect(() => {
    const code = new URLSearchParams(location.search).get("group");
    if (code) localStorage.setItem("invite", code);
  }, []);

  useEffect(() => {
    db.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = db.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  const load = useCallback(async () => {
    const [matches, top] = await Promise.all([
      db.from("predictions").select("match_id,kickoff_utc,matches(home_team,away_team)")
        .gt("kickoff_utc", new Date().toISOString()).order("kickoff_utc"),
      db.from("leaderboard").select("*").order("points", { ascending: false }).limit(20),
    ]);
    setOpen((matches.data ?? []) as unknown as Open[]);
    setBoard(top.data ?? []);
    if (!user) return;
    const [me, mine] = await Promise.all([
      db.from("players").select("nickname").eq("user_id", user).maybeSingle(),
      db.from("picks").select("match_id,pick"),
    ]);
    setNickname(me.data?.nickname ?? null);
    setPicks(Object.fromEntries((mine.data ?? []).map((p) => [p.match_id, p.pick])));
  }, [user]);

  useEffect(() => {
    load();
  }, [load]);

  async function join() {
    const { error } = await db.from("players").insert({ nickname: draft.trim() });
    setError(error ? "Use 3-20 letters, numbers or spaces. The name may be taken." : "");
    if (!error) load();
  }

  async function choose(match_id: number, pick: string) {
    const { error } = await db.from("picks").upsert(
      { user_id: user, match_id, pick }, { onConflict: "user_id,match_id" },
    );
    setError(error ? "That pick was not saved. The match may have started." : "");
    if (!error) setPicks((old) => ({ ...old, [match_id]: pick }));
  }

  const card = "rounded-2xl border border-current/10 bg-current/[0.03] p-4";
  const button = "rounded-xl bg-emerald-600 px-4 py-2 font-semibold text-white";

  return (
    <main className="mx-auto max-w-xl space-y-3 px-4 py-5">
      <a href="/" className="text-sm font-semibold text-emerald-600">&larr; Back</a>
      <h1 className="text-2xl font-bold"><T k="Beat the Model" /></h1>
      <a href="/fanwars" className="block text-sm font-semibold text-emerald-600">Fan Wars: whose fans predict best? &rarr;</a>
      <p className="text-sm opacity-70">Pick results before kickoff. Result 3 pts, over/under 2, both score 2, exact score 5. No money.</p>
      {error && <p className="text-sm text-red-600">{error}</p>}

      {!session ? (
        <button className={button} onClick={() => db.auth.signInWithOAuth({
          provider: "google", options: { redirectTo: `${location.origin}/play` },
        })}>
          Sign in with Google
        </button>
      ) : !nickname ? (
        <div className={card}>
          <p className="font-semibold">Choose a public nickname</p>
          <input className="mt-2 w-full rounded-lg border border-current/20 bg-transparent p-2"
            value={draft} maxLength={20} onChange={(e) => setDraft(e.target.value)} />
          <button className={`${button} mt-2`} onClick={join}>Join</button>
        </div>
      ) : (
        <>
          <p className="text-sm">
            Playing as <b>{nickname}</b> &middot;{" "}
            <button className="underline" onClick={() => db.auth.signOut().then(() => location.reload())}>Sign out</button>
          </p>
          {open.length === 0 && <p className={card}>No matches open. They appear within 2 days of kickoff.</p>}
          {open.map((m) => (
            <div key={m.match_id} className={card}>
              <p className="text-xs opacity-60">
                {new Date(m.kickoff_utc).toLocaleString("en-GB", { timeZone: "Africa/Kampala", weekday: "short", hour: "2-digit", minute: "2-digit" })}
              </p>
              <p className="font-semibold">{short(m.matches.home_team)} v {short(m.matches.away_team)}</p>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {[["H", "Home"], ["D", "Draw"], ["A", "Away"]].map(([key, label]) => (
                  <button key={key} onClick={() => choose(m.match_id, key)}
                    className={`rounded-xl py-2 text-sm font-semibold ${picks[m.match_id] === key ? "bg-emerald-600 text-white" : "bg-current/10"}`}>
                    <T k={label} />
                  </button>
                ))}
              </div>
              {picks[m.match_id] && <Extras db={db} matchId={m.match_id} home={short(m.matches.home_team)} away={short(m.matches.away_team)} />}
            </div>
          ))}
        </>
      )}

      <section className={card}>
        <h2 className="font-semibold">Leaderboard</h2>
        {board.length === 0 && <p className="text-sm opacity-60">No finished picks yet.</p>}
        {board.map((b, i) => (
          <p key={b.nickname} className="mt-1 flex justify-between text-sm">
            <span>{i + 1}. {b.nickname}</span>
            <span><b>{b.points}</b> pts &middot; model {b.model_points} ({b.played})</span>
          </p>
        ))}
      </section>
      {session && nickname && <Friends db={db} />}
      <Weekly db={db} nickname={nickname} />
      <p className="text-xs opacity-60">18+. <a className="underline" href="/privacy">Privacy</a></p>
    </main>
  );
}



