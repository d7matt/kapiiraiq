"use client";
import { useEffect, useState } from "react";
import { db } from "@/lib/db";

export default function Leagues() {
  const [leagues, setLeagues] = useState<{ id: number; slug: string; name: string; hidden: boolean }[]>([]);
  const [superadmin, setSuperadmin] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [name, setName] = useState("");
  const [note, setNote] = useState("");

  const load = () =>
    db.from("al_leagues").select("id,slug,name,hidden").order("name").then(({ data }) => setLeagues(data ?? []));

  useEffect(() => {
    db.auth.getSession().then(({ data }) => setSignedIn(!!data.session));
    load();
    db.rpc("al_is_super").then(({ data }) => setSuperadmin(data === true));
  }, []);

  async function hide(id: number, value: boolean) {
    const { error } = await db.rpc("al_set_hidden", { league: id, hide: value });
    setNote(error ? error.message : value ? "Hidden. Public pages update within 10 minutes." : "Visible again.");
    load();
  }

  async function create() {
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
    const { error } = await db.rpc("al_create_league", { new_slug: slug, new_name: name });
    if (error) return setNote(error.code === "23505" ? "That name is taken." : error.message);
    window.location.href = `/leagues/${slug}/admin`;
  }

  const button = "w-full rounded-xl bg-emerald-600 py-2 font-semibold text-white";
  return (
    <main className="mx-auto max-w-xl space-y-3 px-4 py-5 text-sm">
      <a href="/" className="font-semibold text-emerald-600">&larr; Back</a>
      <h1 className="text-2xl font-bold">Alumni and corporate leagues</h1>
      {leagues.map((l) => (
        <div key={l.id} className="flex items-center justify-between gap-3 rounded-2xl border border-current/10 p-4">
          <a href={`/leagues/${l.slug}${l.hidden ? "/admin" : ""}`} className="font-semibold">
            {l.name}{l.hidden && <span className="text-amber-600"> (hidden)</span>}
          </a>
          {superadmin && (
            <button className="shrink-0 underline" onClick={() => hide(l.id, !l.hidden)}>{l.hidden ? "Unhide" : "Hide"}</button>
          )}
        </div>
      ))}
      <h2 className="pt-2 font-semibold">Create your league</h2>
      {signedIn ? (
        <>
          <input aria-label="League name" placeholder="League name" value={name} onChange={(e) => setName(e.target.value)}
            className="w-full rounded-lg border border-current/20 bg-background p-2" />
          <button className={button} onClick={create}>Create</button>
        </>
      ) : (
        <button className={button} onClick={() => db.auth.signInWithOAuth({ provider: "google", options: { redirectTo: window.location.href } })}>
          Sign in with Google to create a league
        </button>
      )}
      <p>{note}</p>
    </main>
  );
}
