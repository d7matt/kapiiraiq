"use client";
import { useEffect, useState } from "react";
import { db } from "@/lib/db";
import Pitch from "./Pitch";

type Item = { id: number; slug: string; name: string; sponsor: string | null; hidden: boolean };
const USES = [
  ["Players and fans", "Live table, top scorers, cards, awards and your own player card to share."],
  ["Admins and scorekeepers", "Enter scores from the touchline, check squads and run the Cup."],
  ["Sponsors", "Your logo on the league page and every shared card."],
];

export default function Leagues() {
  const [leagues, setLeagues] = useState<Item[] | null>(null);
  const [superadmin, setSuperadmin] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [search, setSearch] = useState("");
  const [name, setName] = useState("");
  const [note, setNote] = useState("");

  const load = () =>
    db.from("al_leagues").select("id,slug,name,sponsor,hidden").order("name").then(({ data, error }) => {
      if (error) setNote("Could not load leagues. Check your connection and reload.");
      setLeagues(data ?? []);
    });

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
    if (slug.length < 3) return setNote("Use a league name with at least 3 letters or numbers.");
    const { error } = await db.rpc("al_create_league", { new_slug: slug, new_name: name });
    if (error) return setNote(error.code === "23505" ? "That name is taken." : error.message);
    window.location.href = `/leagues/${slug}/admin`;
  }

  const shown = (leagues ?? []).filter((l) => l.name.toLowerCase().includes(search.toLowerCase()));
  const input = "w-full rounded-xl border border-current/20 bg-background p-3";
  const button = "w-full rounded-full bg-amber-400 py-3 font-bold text-black";
  return (
    <main className="mx-auto max-w-xl space-y-6 px-4 py-4 text-sm">
      <a href="/" className="font-semibold text-emerald-600">&larr; KapiiraIQ</a>
      <Pitch title="Run your league from the touchline">
        <p>For alumni, corporate and turf football in Uganda.</p>
        <a href="#create" className="inline-block rounded-full bg-amber-400 px-5 py-2 font-bold text-black">Create a league</a>
      </Pitch>

      <section>
        <h2 className="text-lg font-bold">Find your league</h2>
        <input aria-label="Search leagues" placeholder="Search by name" value={search} onChange={(e) => setSearch(e.target.value)} className={`mt-2 ${input}`} />
        {leagues === null && <p className="mt-3">Loading leagues...</p>}
        {leagues !== null && shown.length === 0 && <p className="mt-3">No league found. Create yours below.</p>}
        <ul className="mt-2 divide-y divide-current/10">
          {shown.map((l) => (
            <li key={l.id} className="flex items-center gap-3 py-3">
              <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-700 text-lg font-black text-white">
                {l.name[0].toUpperCase()}
              </span>
              <a href={`/leagues/${l.slug}${l.hidden ? "/admin" : ""}`} className="min-w-0 flex-1">
                <span className="block truncate text-base font-bold">{l.name}</span>
                <span className="block truncate text-xs opacity-60">{l.hidden ? "Hidden" : l.sponsor ? `Sponsored by ${l.sponsor}` : "View table and fixtures"}</span>
              </a>
              {superadmin && <button className="underline" onClick={() => hide(l.id, !l.hidden)}>{l.hidden ? "Unhide" : "Hide"}</button>}
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-3">
        {USES.map(([who, what]) => (
          <div key={who} className="border-l-4 border-emerald-600 pl-3">
            <h3 className="font-bold">{who}</h3>
            <p className="opacity-70">{what}</p>
          </div>
        ))}
      </section>

      <section id="create" className="scroll-mt-4 space-y-2">
        <h2 className="text-lg font-bold">Create a league</h2>
        {signedIn ? (
          <>
            <input aria-label="League name" placeholder="League name, for example Budo League" value={name} onChange={(e) => setName(e.target.value)} className={input} />
            <button className={button} onClick={create}>Create league</button>
          </>
        ) : (
          <button className={button} onClick={() => db.auth.signInWithOAuth({ provider: "google", options: { redirectTo: window.location.href } })}>
            Sign in with Google to create a league
          </button>
        )}
        <p role="status" className="font-semibold">{note}</p>
      </section>
    </main>
  );
}
