"use client";
import type { Session } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { db } from "@/lib/db";
import { LangToggle } from "../i18n";
import Recap from "./Recap";
import ShareCard from "../ShareCard";

type Stats = { played: number; points: number; model_points: number };

export default function Profile() {
  const [session, setSession] = useState<Session | null>(null);
  const [nickname, setNickname] = useState("");
  const [saved, setSaved] = useState("");
  const [stats, setStats] = useState<Stats | null>(null);
  const [message, setMessage] = useState("");
  const [note, setNote] = useState("");
  const [sure, setSure] = useState(false);

  useEffect(() => {
    db.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      if (!data.session) return;
      const me = await db.from("players").select("nickname").eq("user_id", data.session.user.id).maybeSingle();
      if (!me.data) return;
      setNickname(me.data.nickname);
      setSaved(me.data.nickname);
      const row = await db.from("leaderboard").select("*").eq("nickname", me.data.nickname).maybeSingle();
      setStats(row.data);
    });
  }, []);

  async function saveName() {
    const name = nickname.trim();
    const id = session!.user.id;
    const existing = await db.from("players").select("user_id").eq("user_id", id).maybeSingle();
    const { error } = existing.data
      ? await db.from("players").update({ nickname: name }).eq("user_id", id)
      : await db.from("players").insert({ nickname: name });
    if (!error) setSaved(name);
    setNote(error ? "Use 3-20 letters, numbers or spaces. The name may be taken." : "Nickname saved.");
  }

  async function send() {
    const { error } = await db.from("feedback").insert({ message: message.trim() });
    setNote(error ? "Write between 5 and 1000 characters." : "Thank you. We got your feedback.");
    if (!error) setMessage("");
  }

  async function leave(remove: boolean) {
    const worker = await navigator.serviceWorker?.getRegistration();
    await (await worker?.pushManager?.getSubscription())?.unsubscribe();
    if (remove) {
      const { error } = await db.rpc("delete_me");
      if (error) return setNote("Could not delete the account.");
    }
    await db.auth.signOut();
    localStorage.removeItem("teams");
    location.href = "/";
  }

  const card = "block rounded-2xl border border-current/10 bg-current/[0.03] p-4";
  const button = "rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white";
  const field = "w-full rounded-lg border border-current/20 bg-transparent p-2 text-sm";
  const badges = stats
    ? [
        [stats.played >= 1, "First pick scored"],
        [stats.played >= 10, "10 matches"],
        [stats.played >= 5 && stats.points > stats.model_points, "Beating the model"],
        [stats.points >= 100, "100 points"],
      ] as const
    : [];

  return (
    <main className="mx-auto max-w-xl space-y-3 px-4 py-5">
      <a href="/" className="text-sm font-semibold text-emerald-600">&larr; Back</a>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Profile</h1>
        <LangToggle />
      </div>
      {note && <p className="text-sm font-semibold">{note}</p>}

      {!session ? (
        <button className={button} onClick={() => db.auth.signInWithOAuth({
          provider: "google", options: { redirectTo: `${location.origin}/profile` },
        })}>
          Sign in with Google
        </button>
      ) : (
        <>
          <section className={card}>
            <p className="text-sm opacity-60">{session.user.email}</p>
            <p className="mt-2 text-sm font-semibold">Public nickname</p>
            <input className={field} value={nickname} maxLength={20} onChange={(e) => setNickname(e.target.value)} />
            <button className={`${button} mt-2`} onClick={saveName}>Save</button>
          </section>

          <section className={card}>
            <h2 className="font-semibold">Your game</h2>
            {stats ? (
              <>
                <p className="text-sm">You {stats.points} pts - model {stats.model_points} pts - {stats.played} matches</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {badges.map(([won, label]) => (
                    <span key={label} className={`rounded-full px-3 py-1 text-xs font-semibold ${won ? "bg-emerald-600 text-white" : "bg-current/10 opacity-50"}`}>
                      {label}
                    </span>
                  ))}
                </div>
                <a className="mt-2 inline-block text-sm font-semibold text-emerald-600"
                  href={`https://wa.me/?text=${encodeURIComponent(`I have ${stats.points} points against the KapiiraIQ model. Can you beat me? https://kapiiraiq.vercel.app/play`)}`}>
                  Challenge a friend on WhatsApp &rarr;
                </a>
                <ShareCard src={`/card/player/${encodeURIComponent(saved)}`}
                  text="Can you beat me against the KapiiraIQ model? https://kapiiraiq.vercel.app/play" />
              </>
            ) : (
              <p className="text-sm opacity-60">Your points appear after your first picked match finishes.</p>
            )}
          </section>
        </>
      )}

      {session && <Recap />}
      <a href="/my" className={card}>My Teams and match alerts &rarr;</a>
      <a href="/play" className={card}>Beat the Model and friend leagues &rarr;</a>

      {session && (
        <section className={card}>
          <h2 className="font-semibold">Send feedback</h2>
          <textarea className={field} rows={3} maxLength={1000} value={message}
            placeholder="What should we fix or add?" onChange={(e) => setMessage(e.target.value)} />
          <button className={`${button} mt-2`} onClick={send}>Send</button>
        </section>
      )}

      <a href="/terms" className={card}>Terms of use &rarr;</a>
      <a href="/privacy" className={card}>Privacy policy &rarr;</a>

      {session && (
        <div className="flex justify-between text-sm">
          <button className="underline" onClick={() => leave(false)}>Sign out</button>
          <button className="text-red-600 underline" onClick={() => (sure ? leave(true) : setSure(true))}>
            {sure ? "Tap again to delete everything" : "Delete my account"}
          </button>
        </div>
      )}
    </main>
  );
}

